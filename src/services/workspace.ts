import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  reconnectWorkspace,
} from '../firebase';
import type {
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceEmailSummary,
} from '../types/chat';

export class WorkspaceAuthError extends Error {
  constructor(message = 'Reconnect Google Workspace to continue.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function requireToken(): Promise<string> {
  const token = getWorkspaceAccessToken();
  if (token) return token;
  throw new WorkspaceAuthError('Connect Google Workspace access for this session.');
}

export async function ensureWorkspaceTokenInteractive(): Promise<string> {
  const existing = getWorkspaceAccessToken();
  if (existing) return existing;
  return reconnectWorkspace();
}

async function workspaceFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await requireToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearWorkspaceAccessToken();
      throw new WorkspaceAuthError('Your Google Workspace session expired. Reconnect to continue.');
    }
  }

  return res;
}

/* ---------- Google Drive ---------- */

export async function listDriveFiles(searchQuery = ''): Promise<WorkspaceDriveFile[]> {
  const params = new URLSearchParams({
    pageSize: '20',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
  });
  const qParts = ['trashed = false'];
  const cleaned = searchQuery.trim().replace(/'/g, "\\'");
  if (cleaned) {
    qParts.push(`name contains '${cleaned}'`);
  }
  params.set('q', qParts.join(' and '));

  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Could not load Google Drive files.');
  }
  const data = (await res.json()) as { files?: WorkspaceDriveFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function readDriveFileText(file: WorkspaceDriveFile): Promise<string> {
  let res: Response;
  if (file.mimeType === 'application/vnd.google-apps.document') {
    res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
    );
  } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`
    );
  } else if (file.mimeType === 'application/vnd.google-apps.presentation') {
    res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
    );
  } else {
    res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`
    );
  }

  if (!res.ok) {
    throw new Error(`Could not read "${file.name}" from Google Drive.`);
  }
  const text = await res.text();
  return text.slice(0, 60_000);
}

/* ---------- Google Docs ---------- */

export async function createGoogleDoc(
  title: string,
  content: string
): Promise<{ documentId: string; url: string }> {
  const createRes = await workspaceFetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: (title.trim() || 'ONENU Notes').slice(0, 120),
    }),
  });

  if (!createRes.ok) {
    throw new Error('Could not create Google Doc.');
  }

  const created = (await createRes.json()) as { documentId: string };
  const cleanBody = content.trim();
  if (cleanBody) {
    const updateRes = await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: cleanBody,
              },
            },
          ],
        }),
      }
    );
    if (!updateRes.ok) {
      throw new Error('Created the document, but could not insert text.');
    }
  }

  return {
    documentId: created.documentId,
    url: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

/* ---------- Gmail ---------- */

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function buildMimeMessage(to: string, subject: string, body: string): string {
  const lines = [
    to.trim() ? `To: ${to.trim()}` : '',
    `Subject: ${subject.trim() || 'Draft from ONENU'}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    body,
  ].filter((line, idx) => idx > 0 || line !== '');
  return encodeBase64Url(lines.join('\r\n'));
}

export async function listRecentEmails(): Promise<WorkspaceEmailSummary[]> {
  const listRes = await workspaceFetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8'
  );
  if (!listRes.ok) {
    throw new Error('Could not read Gmail messages.');
  }
  const listJson = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listJson.messages ?? []).slice(0, 8);
  const results: WorkspaceEmailSummary[] = [];

  for (const item of ids) {
    const msgRes = await workspaceFetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`
    );
    if (!msgRes.ok) continue;
    const msgJson = (await msgRes.json()) as {
      id: string;
      snippet?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const headers = msgJson.payload?.headers ?? [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    results.push({
      id: msgJson.id,
      subject: getHeader('Subject') || '(No subject)',
      from: getHeader('From') || 'Unknown sender',
      date: getHeader('Date') || '',
      snippet: msgJson.snippet || '',
    });
  }

  return results;
}

export async function createGmailDraft(
  to: string,
  subject: string,
  body: string
): Promise<{ id: string }> {
  const raw = buildMimeMessage(to, subject, body);
  const res = await workspaceFetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw } }),
  });
  if (!res.ok) {
    throw new Error('Could not create Gmail draft.');
  }
  return (await res.json()) as { id: string };
}

export async function sendGmailEmail(
  to: string,
  subject: string,
  body: string
): Promise<{ id: string }> {
  if (!to.trim()) {
    throw new Error('Please enter a recipient email address.');
  }
  const raw = buildMimeMessage(to, subject, body);
  const res = await workspaceFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    throw new Error('Could not send email.');
  }
  return (await res.json()) as { id: string };
}

/* ---------- Google Calendar ---------- */

export async function listUpcomingEvents(): Promise<WorkspaceCalendarEvent[]> {
  const nowIso = new Date().toISOString();
  const params = new URLSearchParams({
    timeMin: nowIso,
    maxResults: '10',
    singleEvents: 'true',
    orderBy: 'startTime',
  });
  const res = await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`
  );
  if (!res.ok) {
    throw new Error('Could not load Calendar events.');
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };
  return (data.items ?? []).map((item) => ({
    id: item.id,
    summary: item.summary || '(Untitled event)',
    start: item.start?.dateTime || item.start?.date || '',
    end: item.end?.dateTime || item.end?.date || '',
    location: item.location,
    htmlLink: item.htmlLink,
  }));
}

export async function createCalendarEvent(params: {
  summary: string;
  startIso: string;
  endIso: string;
  location?: string;
  description?: string;
}): Promise<{ id: string; htmlLink?: string }> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const res = await workspaceFetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: params.summary.trim() || 'ONENU Event',
        location: params.location?.trim() || undefined,
        description: params.description?.trim() || undefined,
        start: { dateTime: new Date(params.startIso).toISOString(), timeZone },
        end: { dateTime: new Date(params.endIso).toISOString(), timeZone },
      }),
    }
  );
  if (!res.ok) {
    throw new Error('Could not create Google Calendar event.');
  }
  return (await res.json()) as { id: string; htmlLink?: string };
}

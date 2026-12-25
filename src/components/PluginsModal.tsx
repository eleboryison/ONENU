import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  NotebookPen,
  Palette,
  Search,
  Unlink,
  X,
} from 'lucide-react';

type PluginCategory = 'all' | 'connected' | 'productivity' | 'communication' | 'design';

interface ExternalIntegration {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<PluginCategory, 'all' | 'connected'>;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
}

const THIRD_PARTY_INTEGRATIONS: ExternalIntegration[] = [
  {
    id: 'notion',
    name: 'Notion',
    subtitle: 'Notes, wikis & databases',
    category: 'productivity',
    icon: NotebookPen,
    iconBg: 'bg-slate-900/8 dark:bg-slate-100/10',
    iconColor: 'text-slate-900 dark:text-slate-100',
  },
  {
    id: 'microsoft-365',
    name: 'Microsoft 365',
    subtitle: 'Word, Excel, OneDrive, Outlook',
    category: 'productivity',
    icon: Layers,
    iconBg: 'bg-[#0078D4]/10 dark:bg-[#3B9EFF]/15',
    iconColor: 'text-[#0078D4] dark:text-[#60B0FF]',
  },
  {
    id: 'slack-whatsapp',
    name: 'Slack / WhatsApp Business',
    subtitle: 'Quick sharing & notifications',
    category: 'communication',
    icon: MessageSquare,
    iconBg: 'bg-emerald-500/10 dark:bg-emerald-400/15',
    iconColor: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    id: 'canva-figma',
    name: 'Canva / Figma',
    subtitle: 'Design & visual imports',
    category: 'design',
    icon: Palette,
    iconBg: 'bg-violet-500/10 dark:bg-violet-400/15',
    iconColor: 'text-violet-700 dark:text-violet-300',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    subtitle: 'Cloud file sync',
    category: 'design',
    icon: HardDrive,
    iconBg: 'bg-[#0061FF]/10 dark:bg-[#4D94FF]/15',
    iconColor: 'text-[#0061FF] dark:text-[#66A3FF]',
  },
];

interface PluginsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  workspaceConnected: boolean;
  workspaceConnecting: boolean;
  onConnectWorkspace: () => void;
  onDisconnectWorkspace: () => void;
  onOpenWorkspaceHub: (tab?: 'drive' | 'gmail' | 'calendar') => void;
  onNewGoogleDoc: () => void;
}

export function PluginsModal({
  isOpen,
  onClose,
  onBack,
  workspaceConnected,
  workspaceConnecting,
  onConnectWorkspace,
  onDisconnectWorkspace,
  onOpenWorkspaceHub,
  onNewGoogleDoc,
}: PluginsModalProps) {
  const [category, setCategory] = useState<PluginCategory>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const matches = (text: string) => !q || text.toLowerCase().includes(q);

  const showWorkspace =
    (category === 'all' ||
      category === 'productivity' ||
      (category === 'connected' && workspaceConnected)) &&
    matches('google workspace docs sheets drive gmail calendar connect');

  const visibleThirdParty =
    category === 'connected'
      ? []
      : THIRD_PARTY_INTEGRATIONS.filter(
          (item) =>
            (category === 'all' || item.category === category) &&
            matches(`${item.name} ${item.subtitle}`)
        );

  const hasAnyResults = showWorkspace || visibleThirdParty.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px] onenu-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plugins-modal-title"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141B] shadow-2xl overflow-hidden onenu-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack ?? onClose}
              aria-label="Back"
              className="min-h-[34px] -ml-1.5 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h2
              id="plugins-modal-title"
              className="font-display text-[16px] font-semibold text-slate-950 dark:text-slate-100 truncate"
            >
              Plugins &amp; external integrations
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plugins"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/90 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter external integrations..."
              aria-label="Filter plugins"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F52BA]/60"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto scroll-thin p-1 rounded-xl bg-slate-100 dark:bg-[#131922] border border-slate-200/70 dark:border-slate-800">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'connected', label: 'Connected' },
                { id: 'productivity', label: 'Productivity' },
                { id: 'communication', label: 'Messaging' },
                { id: 'design', label: 'Design & Storage' },
              ] as Array<{ id: PluginCategory; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scroll-thin p-5 space-y-5 pb-safe">
          <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
            Connect external third-party apps to bring files, notes, and messages into your chats. Built-in ONENU Studio tools stay accessible from the main header.
          </p>

          {/* Google Workspace (Live Integration) */}
          {showWorkspace && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Google Workspace
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {workspaceConnected ? 'Connected for this session' : 'Not connected'}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0F52BA]/10 dark:bg-[#60A5FA]/15 text-[#0F52BA] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Google Workspace
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Docs, Sheets, Drive, Gmail, Calendar
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {workspaceConnected ? (
                      <>
                        <button
                          type="button"
                          onClick={onDisconnectWorkspace}
                          className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 hover:border-red-200 dark:hover:text-red-400 whitespace-nowrap"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          <span>Disconnect</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWorkspaceHub('drive')}
                          className="min-h-[36px] px-3.5 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium whitespace-nowrap"
                        >
                          Open Hub
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenWorkspaceHub('drive')}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Browse
                        </button>
                        <button
                          type="button"
                          disabled={workspaceConnecting}
                          onClick={onConnectWorkspace}
                          className="min-h-[36px] px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#0F52BA] text-white hover:bg-[#0D46A0] text-xs font-medium whitespace-nowrap disabled:opacity-60"
                        >
                          {workspaceConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{workspaceConnecting ? 'Connecting…' : 'Connect'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-[#0F141B]/60">
                  <button
                    type="button"
                    onClick={onNewGoogleDoc}
                    className="px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">Docs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceHub('drive')}
                    className="px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">Sheets</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceHub('drive')}
                    className="px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">Drive</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceHub('gmail')}
                    className="px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">Gmail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceHub('calendar')}
                    className="px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">Calendar</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Third-Party Integrations Directory */}
          {visibleThirdParty.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Third-party services
              </h3>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {visibleThirdParty.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.iconBg} ${item.iconColor}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        Coming soon
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {!hasAnyResults && (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">
              {category === 'connected'
                ? 'No external integrations are connected yet.'
                : 'No integrations match your filter.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  Camera,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  RefreshCw,
  Square,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import type { ChatImage, ChatMessage, SavedFile } from '../types/chat';
import { hasAnySavedApiKey } from '../utils/byok';
import {
  GEMINI_VOICES,
  getSavedGeminiVoice,
  getVoicePersonaForGeminiVoice,
  playGeminiSpeech,
  saveGeminiVoice,
  stopGeminiSpeech,
  stripMarkdownForSpeech,
  transcribeAudioBlob,
  unlockGeminiAudio,
  type GeminiVoiceName,
} from '../utils/geminiVoice';
import { captureVideoFrame } from '../utils/media';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
  resultIndex?: number;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev?: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function supportsMediaRecorderCapture(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function formatMicError(err: unknown): string {
  const name = (err as { name?: string })?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone permission was denied. Allow microphone access in your browser settings, then tap Retry.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device. Connect a mic and tap Retry.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is busy in another app or tab. Close the other app and tap Retry.';
  }
  return 'Could not access your microphone right now. Tap the orb to try again.';
}

type VoicePhase =
  | 'idle'
  | 'requesting_mic'
  | 'listening'
  | 'processing'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'unsupported';

interface VoiceModeOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  providerId: string;
  userApiKeys?: Record<string, string>;
  webSearch: boolean;
  customInstructions: string;
  workspaceName?: string;
  workspaceInstructions?: string;
  pinnedMemories?: string[];
  screenStream?: MediaStream | null;
  enabledFiles: SavedFile[];
  historyMessages: ChatMessage[];
  onRecordTurn: (userText: string, assistantText: string, capturedImage?: ChatImage) => void;
}

export function VoiceModeOverlay({
  isOpen,
  onClose,
  providerId,
  userApiKeys = {},
  webSearch,
  customInstructions,
  workspaceName,
  workspaceInstructions,
  pinnedMemories,
  screenStream = null,
  enabledFiles,
  historyMessages,
  onRecordTurn,
}: VoiceModeOverlayProps) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [replyText, setReplyText] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [usingRecorderCapture, setUsingRecorderCapture] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>(() =>
    getSavedGeminiVoice()
  );

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [useLiveScreen, setUseLiveScreen] = useState(true);

  const isOpenRef = useRef(isOpen);
  const mutedRef = useRef(false);
  const voiceOutputRef = useRef(true);
  const selectedVoiceRef = useRef<GeminiVoiceName>(selectedVoice);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);
  const sessionTurnsRef = useRef<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const finalBufferRef = useRef('');
  const restartTimerRef = useRef<number | null>(null);
  const consecutiveEmptyRef = useRef(0);
  const preferRecorderRef = useRef(false);

  // Recorder & VAD fallback state
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const maxRecTimerRef = useRef<number | null>(null);

  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraActiveRef = useRef(false);
  const useLiveScreenRef = useRef(true);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    cameraActiveRef.current = cameraActive;
  }, [cameraActive]);

  useEffect(() => {
    useLiveScreenRef.current = useLiveScreen;
  }, [useLiveScreen]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    voiceOutputRef.current = voiceOutputEnabled;
    if (!voiceOutputEnabled) {
      stopGeminiSpeech();
    }
  }, [voiceOutputEnabled]);

  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (isOpen && screenStream) {
      vid.srcObject = screenStream;
      vid.play().catch(() => {
        // ignore autoplay timing
      });
    } else {
      vid.srcObject = null;
    }
  }, [isOpen, screenStream]);

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async (targetMode: 'environment' | 'user') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorText('Live camera is not supported in this browser.');
      return;
    }
    setErrorText(null);
    try {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (cameraVideoRef.current && cameraStreamRef.current === stream) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {
            // ignore autoplay timing
          });
        }
      }, 20);
    } catch {
      setCameraActive(false);
      setErrorText('Camera permission was blocked or unavailable.');
    }
  }, []);

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopCamera();
    } else {
      void startCamera(facingMode);
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const cleanupRecorder = useCallback((discardAudio = true) => {
    if (silenceTimerRef.current !== null) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxRecTimerRef.current !== null) {
      window.clearTimeout(maxRecTimerRef.current);
      maxRecTimerRef.current = null;
    }
    if (analyserCtxRef.current) {
      try {
        void analyserCtxRef.current.close();
      } catch {
        // ignore close error
      }
      analyserCtxRef.current = null;
    }
    if (mediaRecorderRef.current) {
      discardRecordingRef.current = discardAudio;
      const rec = mediaRecorderRef.current;
      if (rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      if (discardAudio) {
        mediaRecorderRef.current = null;
        recordedChunksRef.current = [];
      }
    }
    if (discardAudio && micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setUsingRecorderCapture(false);
  }, []);

  const stopAllAudio = useCallback(() => {
    clearRestartTimer();
    cleanupRecorder(true);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    stopGeminiSpeech();
  }, [cleanupRecorder, clearRestartTimer]);

  const startListeningRef = useRef<() => void>(() => {});

  const scheduleListen = useCallback(
    (delayMs = 300) => {
      clearRestartTimer();
      if (!isOpenRef.current || mutedRef.current || isSubmittingRef.current) return;
      restartTimerRef.current = window.setTimeout(() => {
        if (isOpenRef.current && !mutedRef.current && !isSubmittingRef.current) {
          startListeningRef.current();
        }
      }, delayMs);
    },
    [clearRestartTimer]
  );

  const speakText = useCallback(
    (text: string) => {
      const cleaned = stripMarkdownForSpeech(text);
      if (!cleaned || !voiceOutputRef.current) {
        if (!mutedRef.current && isOpenRef.current) {
          setPhase('idle');
          scheduleListen(350);
        }
        return;
      }

      const persona = getVoicePersonaForGeminiVoice(selectedVoiceRef.current);
      setPhase('thinking');
      void playGeminiSpeech({
        text: cleaned,
        personaId: persona.id,
        voice: selectedVoiceRef.current,
        style:
          'Warm, empathetic, natural conversational companion speaking directly to one person with calm presence and genuine care.',
        onStart: () => {
          if (isOpenRef.current) setPhase('speaking');
        },
        onEnd: () => {
          if (!isOpenRef.current) return;
          if (mutedRef.current) {
            setPhase('muted');
          } else {
            setPhase('idle');
            scheduleListen(300);
          }
        },
        onError: (msg) => {
          if (!isOpenRef.current) return;
          setErrorText(msg || 'Voice playback was unavailable for that reply.');
          if (mutedRef.current) {
            setPhase('muted');
          } else {
            setPhase('idle');
          }
        },
      });
    },
    [scheduleListen]
  );

  const sendSpokenTurn = useCallback(
    async (spokenText: string) => {
      const cleaned = spokenText.trim();
      if (!cleaned || !isOpenRef.current) {
        scheduleListen(250);
        return;
      }

      if (!hasAnySavedApiKey(userApiKeys)) {
        isSubmittingRef.current = false;
        mutedRef.current = true;
        setErrorText('Add an API key in Settings to use ONENU Voice.');
        setPhase('muted');
        return;
      }

      isSubmittingRef.current = true;
      consecutiveEmptyRef.current = 0;
      setErrorText(null);
      setTranscript(cleaned);
      setReplyText('');
      setPhase('thinking');

      let capturedFrame: ChatImage | null = null;
      if (cameraActiveRef.current && cameraVideoRef.current) {
        const frame = captureVideoFrame(cameraVideoRef.current);
        if (frame) {
          capturedFrame = { ...frame, source: 'camera', label: 'Live camera frame' };
        }
      } else if (screenStream && useLiveScreenRef.current && screenVideoRef.current) {
        const frame = captureVideoFrame(screenVideoRef.current);
        if (frame) {
          capturedFrame = { ...frame, source: 'screen', label: 'Live screen frame' };
        }
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const latestUserMessage: {
        role: 'user';
        text: string;
        images?: Array<{ mimeType: string; data: string; label: string }>;
      } = {
        role: 'user',
        text: cleaned,
      };
      if (capturedFrame) {
        latestUserMessage.images = [
          {
            mimeType: capturedFrame.mimeType,
            data: capturedFrame.data,
            label: capturedFrame.label,
          },
        ];
      }

      const messagesPayload = [
        ...historyMessages.slice(-8).map((m) => ({
          role: m.role,
          text: m.text,
        })),
        ...sessionTurnsRef.current.slice(-10),
        latestUserMessage,
      ];

      let fullReply = '';

      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            messages: messagesPayload,
            webSearch,
            providerId,
            userApiKeys,
            customInstructions,
            workspaceName,
            workspaceInstructions,
            pinnedMemories,
            voiceMode: true,
            files: enabledFiles.map((f) => ({
              name: f.name,
              mimeType: f.mimeType,
              kind: f.kind,
              textContent: f.textContent,
              data: f.data,
            })),
            userTime: new Date().toLocaleString(undefined, {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          let errMsg = 'Could not reach ONENU right now.';
          try {
            const json = await res.json();
            if (typeof json?.error === 'string') errMsg = json.error;
          } catch {
            // ignore parse error
          }
          throw new Error(errMsg);
        }

        const reader = res.body?.getReader();
        if (!reader) throw new Error('Voice streaming is not supported in this browser.');

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const part of parts) {
            const line = part.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            let evt: { type?: string; text?: string; message?: string };
            try {
              evt = JSON.parse(raw);
            } catch {
              continue;
            }
            if (evt.type === 'token' && evt.text) {
              fullReply += evt.text;
              if (isOpenRef.current) setReplyText(fullReply);
            } else if (evt.type === 'error' && evt.message) {
              throw new Error(evt.message);
            }
          }
        }

        if (!isOpenRef.current) return;

        if (fullReply.trim()) {
          sessionTurnsRef.current = [
            ...sessionTurnsRef.current,
            { role: 'user', text: cleaned },
            { role: 'assistant', text: fullReply.trim() },
          ];
          onRecordTurn(cleaned, fullReply.trim(), capturedFrame ?? undefined);
          isSubmittingRef.current = false;
          speakText(fullReply.trim());
        } else {
          isSubmittingRef.current = false;
          scheduleListen(350);
        }
      } catch (err) {
        isSubmittingRef.current = false;
        if ((err as { name?: string })?.name === 'AbortError' || !isOpenRef.current) {
          return;
        }
        mutedRef.current = true;
        setErrorText(err instanceof Error ? err.message : 'Something went wrong during voice chat.');
        setPhase('muted');
      } finally {
        abortRef.current = null;
      }
    },
    [
      customInstructions,
      enabledFiles,
      historyMessages,
      onRecordTurn,
      pinnedMemories,
      providerId,
      scheduleListen,
      screenStream,
      speakText,
      userApiKeys,
      webSearch,
      workspaceInstructions,
      workspaceName,
    ]
  );

  const finishRecorderCapture = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxRecTimerRef.current !== null) {
      window.clearTimeout(maxRecTimerRef.current);
      maxRecTimerRef.current = null;
    }
    if (analyserCtxRef.current) {
      try {
        void analyserCtxRef.current.close();
      } catch {
        // ignore
      }
      analyserCtxRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      discardRecordingRef.current = false;
      setPhase('processing');
      try {
        rec.stop();
      } catch {
        cleanupRecorder(true);
        setPhase('muted');
      }
    }
  }, [cleanupRecorder]);

  const startRecorderListening = useCallback(async () => {
    if (!isOpenRef.current || mutedRef.current || isSubmittingRef.current) return;
    if (!supportsMediaRecorderCapture()) {
      setPhase('unsupported');
      return;
    }

    cleanupRecorder(true);
    setErrorText(null);
    setPhase('requesting_mic');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isOpenRef.current || mutedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      discardRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current;
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        recordedChunksRef.current = [];
        mediaRecorderRef.current = null;
        setUsingRecorderCapture(false);

        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((t) => t.stop());
          micStreamRef.current = null;
        }

        if (shouldDiscard || !isOpenRef.current || mutedRef.current) {
          return;
        }

        if (blob.size < 600) {
          consecutiveEmptyRef.current += 1;
          if (consecutiveEmptyRef.current >= 2) {
            mutedRef.current = true;
            setPhase('muted');
            setErrorText('No speech detected. Tap the microphone orb when you are ready to speak.');
          } else {
            scheduleListen(300);
          }
          return;
        }

        setPhase('processing');
        isSubmittingRef.current = true;
        try {
          const text = await transcribeAudioBlob(blob);
          if (!isOpenRef.current || mutedRef.current) {
            isSubmittingRef.current = false;
            return;
          }
          if (!text.trim()) {
            isSubmittingRef.current = false;
            consecutiveEmptyRef.current += 1;
            if (consecutiveEmptyRef.current >= 2) {
              mutedRef.current = true;
              setPhase('muted');
              setErrorText("Didn't catch any words. Tap the orb to speak again.");
            } else {
              setPhase('idle');
              scheduleListen(300);
            }
            return;
          }
          isSubmittingRef.current = false;
          void sendSpokenTurn(text.trim());
        } catch (err) {
          isSubmittingRef.current = false;
          if (!isOpenRef.current) return;
          mutedRef.current = true;
          setErrorText(
            err instanceof Error ? err.message : 'Voice transcription failed. Tap Retry to try again.'
          );
          setPhase('muted');
        }
      };

      mediaRecorderRef.current = recorder;
      setUsingRecorderCapture(true);
      setPhase('listening');
      recorder.start();

      // Lightweight energy detector: auto-sends after 1.4s of silence following detected speech
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          analyserCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const data = new Uint8Array(analyser.fftSize);
          let heardSpeech = false;
          let quietTicks = 0;

          silenceTimerRef.current = window.setInterval(() => {
            if (!isOpenRef.current || mutedRef.current) return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            if (rms > 0.025) {
              heardSpeech = true;
              quietTicks = 0;
            } else if (heardSpeech) {
              quietTicks += 1;
              if (quietTicks >= 7) {
                finishRecorderCapture();
              }
            }
          }, 200);
        }
      } catch {
        // User can tap orb manually to send if WebAudio analyser isn't available
      }

      maxRecTimerRef.current = window.setTimeout(() => {
        finishRecorderCapture();
      }, 45_000);
    } catch (err) {
      cleanupRecorder(true);
      mutedRef.current = true;
      setErrorText(formatMicError(err));
      setPhase('muted');
    }
  }, [cleanupRecorder, finishRecorderCapture, scheduleListen, sendSpokenTurn]);

  const startListening = useCallback(async () => {
    if (!isOpenRef.current || mutedRef.current || isSubmittingRef.current) return;

    if (!hasAnySavedApiKey(userApiKeys)) {
      mutedRef.current = true;
      setErrorText('Add an API key in Settings before starting Voice Mode.');
      setPhase('muted');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor && !supportsMediaRecorderCapture()) {
      setPhase('unsupported');
      return;
    }

    if (preferRecorderRef.current || !Ctor) {
      await startRecorderListening();
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    // Request / verify mic permission explicitly before starting SpeechRecognition
    if (navigator.mediaDevices?.getUserMedia) {
      setPhase('requesting_mic');
      try {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
        probe.getTracks().forEach((t) => t.stop());
      } catch (err) {
        if (!isOpenRef.current) return;
        mutedRef.current = true;
        setErrorText(formatMicError(err));
        setPhase('muted');
        return;
      }
      if (!isOpenRef.current || mutedRef.current || isSubmittingRef.current) return;
    }

    try {
      const rec = new Ctor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      finalBufferRef.current = '';
      let hadErrorFallback = false;

      rec.onresult = (event) => {
        consecutiveEmptyRef.current = 0;
        let interim = '';
        let finalText = '';
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            finalText += item[0].transcript;
          } else {
            interim += item[0].transcript;
          }
        }
        const combined = (finalText + interim).trim();
        finalBufferRef.current = combined;
        if (isOpenRef.current && combined) {
          setTranscript(combined);
        }
      };

      rec.onerror = (ev) => {
        if (!isOpenRef.current) return;
        const code = ev?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          if (supportsMediaRecorderCapture() && code === 'service-not-allowed') {
            preferRecorderRef.current = true;
            hadErrorFallback = true;
            void startRecorderListening();
            return;
          }
          setErrorText(
            'Microphone access was blocked. Allow microphone permission in your browser settings and tap Retry.'
          );
          mutedRef.current = true;
          setPhase('muted');
          return;
        }
        if (code === 'no-speech') {
          consecutiveEmptyRef.current += 1;
          return;
        }
        if (
          (code === 'network' || code === 'audio-capture' || code === 'aborted') &&
          !finalBufferRef.current.trim() &&
          supportsMediaRecorderCapture()
        ) {
          preferRecorderRef.current = true;
          hadErrorFallback = true;
          void startRecorderListening();
          return;
        }
        mutedRef.current = true;
        setErrorText('Could not capture voice input cleanly. Tap the orb to try again.');
        setPhase('muted');
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (!isOpenRef.current || mutedRef.current || hadErrorFallback) return;
        const spoken = finalBufferRef.current.trim();
        finalBufferRef.current = '';
        if (spoken) {
          consecutiveEmptyRef.current = 0;
          void sendSpokenTurn(spoken);
        } else if (!isSubmittingRef.current) {
          consecutiveEmptyRef.current += 1;
          if (consecutiveEmptyRef.current >= 3) {
            mutedRef.current = true;
            setPhase('muted');
            setErrorText('Paused listening — tap the microphone orb when you are ready to speak.');
          } else {
            scheduleListen(350);
          }
        }
      };

      recognitionRef.current = rec;
      setUsingRecorderCapture(false);
      setPhase('listening');
      rec.start();
    } catch {
      if (supportsMediaRecorderCapture()) {
        preferRecorderRef.current = true;
        await startRecorderListening();
      } else {
        mutedRef.current = true;
        setErrorText('Could not start your microphone. Tap the mic button to try again.');
        setPhase('muted');
      }
    }
  }, [scheduleListen, sendSpokenTurn, startRecorderListening, userApiKeys]);

  useEffect(() => {
    startListeningRef.current = () => {
      void startListening();
    };
  }, [startListening]);

  // Initialize / tear down on open/close and unmount
  useEffect(() => {
    if (!isOpen) {
      stopAllAudio();
      stopCamera();
      sessionTurnsRef.current = [];
      finalBufferRef.current = '';
      isSubmittingRef.current = false;
      mutedRef.current = false;
      consecutiveEmptyRef.current = 0;
      setTranscript('');
      setReplyText('');
      setErrorText(null);
      setPhase('idle');
      return;
    }

    mutedRef.current = false;
    consecutiveEmptyRef.current = 0;
    setErrorText(null);
    setTranscript('');
    setReplyText('');

    if (!getSpeechRecognitionCtor() && !supportsMediaRecorderCapture()) {
      setPhase('unsupported');
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopAllAudio();
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    scheduleListen(150);

    return () => {
      window.removeEventListener('keydown', handleKey);
      stopAllAudio();
      stopCamera();
    };
  }, [isOpen, onClose, scheduleListen, stopAllAudio, stopCamera]);

  if (!isOpen) return null;

  const handleToggleMute = () => {
    unlockGeminiAudio();
    if (phase === 'unsupported') return;

    if (phase === 'listening' && usingRecorderCapture && mediaRecorderRef.current?.state === 'recording') {
      finishRecorderCapture();
      return;
    }

    if (mutedRef.current || phase === 'muted' || phase === 'idle' || errorText) {
      mutedRef.current = false;
      consecutiveEmptyRef.current = 0;
      setErrorText(null);
      preferRecorderRef.current = true;
      void startListening();
    } else {
      mutedRef.current = true;
      stopAllAudio();
      isSubmittingRef.current = false;
      setPhase('muted');
    }
  };

  const handleInterruptAndSpeak = () => {
    unlockGeminiAudio();
    if (phase === 'unsupported') return;
    stopAllAudio();
    isSubmittingRef.current = false;
    mutedRef.current = false;
    consecutiveEmptyRef.current = 0;
    setErrorText(null);
    void startListening();
  };

  const handleClose = () => {
    stopAllAudio();
    stopCamera();
    onClose();
  };

  const showingVisualFeed = cameraActive || Boolean(screenStream && useLiveScreen);

  const statusLabel =
    phase === 'requesting_mic'
      ? 'Requesting microphone access…'
      : phase === 'listening'
        ? usingRecorderCapture
          ? 'Listening… tap orb when finished'
          : showingVisualFeed
            ? 'Listening with visual view…'
            : 'Listening…'
        : phase === 'processing'
          ? 'Processing your voice…'
          : phase === 'thinking'
            ? showingVisualFeed
              ? 'Looking & thinking…'
              : 'Thinking…'
            : phase === 'speaking'
              ? 'Speaking — tap orb to interrupt'
              : phase === 'muted'
                ? 'Microphone paused — tap orb to speak'
                : phase === 'unsupported'
                  ? 'Live voice not supported here'
                  : 'Ready to listen';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="ONENU voice conversation"
    >
      {/* Top Bar */}
      <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Back to chat"
            className="min-h-[36px] -ml-1.5 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <AudioLines className="w-5 h-5 text-[#0F52BA] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold truncate">
              ONENU Voice
            </h2>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
              {cameraActive
                ? 'Live camera + voice walk-through'
                : screenStream && useLiveScreen
                  ? 'Live screen + voice walk-through'
                  : 'Live voice conversation'}
              {webSearch ? ' · Live web' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedVoice}
            onChange={(e) => {
              unlockGeminiAudio();
              const next = e.target.value as GeminiVoiceName;
              setSelectedVoice(next);
              saveGeminiVoice(next);
            }}
            aria-label="Choose ONENU voice"
            className="h-9 max-w-[140px] sm:max-w-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
          >
            {GEMINI_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} · {v.vibe}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close voice mode"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center Stage: Live Camera/Screen View (when active) + Orb + Live Transcript */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-6 overflow-y-auto">
        <div className="flex flex-col items-center max-w-lg w-full text-center gap-6">
          {/* Always-mounted video preview containers */}
          <div
            className={`w-full max-w-sm rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black relative shadow-lg ${
              showingVisualFeed ? 'block aspect-video' : 'hidden'
            }`}
          >
            <video
              ref={cameraVideoRef}
              muted
              playsInline
              autoPlay
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            <video
              ref={screenVideoRef}
              muted
              playsInline
              autoPlay
              className={`w-full h-full object-contain ${
                !cameraActive && screenStream && useLiveScreen ? 'block' : 'hidden'
              }`}
            />

            <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-medium backdrop-blur-sm">
              {cameraActive ? 'Live camera' : 'Live screen'}
            </div>

            {cameraActive && (
              <button
                type="button"
                onClick={handleFlipCamera}
                aria-label="Switch camera"
                title="Switch front or rear camera"
                className="absolute top-2 right-2 min-h-[34px] min-w-[34px] rounded-lg bg-black/65 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={
              phase === 'speaking' || phase === 'thinking'
                ? handleInterruptAndSpeak
                : handleToggleMute
            }
            disabled={phase === 'unsupported' || phase === 'requesting_mic' || phase === 'processing'}
            aria-label={
              phase === 'speaking'
                ? 'Interrupt and speak'
                : phase === 'muted'
                  ? 'Resume microphone'
                  : usingRecorderCapture && phase === 'listening'
                    ? 'Stop recording and send'
                    : 'Pause voice conversation'
            }
            className={`relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0F52BA]/30 disabled:opacity-60 ${
              showingVisualFeed ? 'w-32 h-32' : 'w-44 h-44'
            }`}
          >
            {(phase === 'listening' || phase === 'speaking') && (
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full ${
                  phase === 'speaking'
                    ? 'bg-[#0F52BA]/15 dark:bg-[#60A5FA]/20 animate-pulse'
                    : 'bg-[#0F52BA]/12 dark:bg-[#60A5FA]/15 animate-pulse'
                }`}
              />
            )}
            <span
              className={`relative rounded-full flex items-center justify-center shadow-xl transition-all duration-300 ${
                showingVisualFeed ? 'w-24 h-24' : 'w-32 h-32'
              } ${
                phase === 'listening'
                  ? 'bg-[#0F52BA] dark:bg-[#2563EB] text-white scale-105'
                  : phase === 'speaking'
                    ? 'bg-[#0D46A0] dark:bg-[#3B82F6] text-white scale-100'
                    : phase === 'thinking' || phase === 'processing' || phase === 'requesting_mic'
                      ? 'bg-slate-800 dark:bg-slate-700 text-white scale-95'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 scale-95'
              }`}
            >
              {phase === 'muted' || phase === 'unsupported' ? (
                <MicOff className={showingVisualFeed ? 'w-8 h-8' : 'w-11 h-11'} />
              ) : phase === 'processing' || phase === 'requesting_mic' ? (
                <Loader2 className={`${showingVisualFeed ? 'w-8 h-8' : 'w-11 h-11'} animate-spin`} />
              ) : phase === 'speaking' ? (
                <Volume2 className={showingVisualFeed ? 'w-8 h-8' : 'w-11 h-11'} />
              ) : phase === 'thinking' ? (
                <Square className={showingVisualFeed ? 'w-6 h-6 fill-current' : 'w-8 h-8 fill-current'} />
              ) : (
                <Mic className={showingVisualFeed ? 'w-8 h-8' : 'w-11 h-11'} />
              )}
            </span>
          </button>

          <div className="space-y-3 min-h-[100px] flex flex-col items-center justify-start">
            <p className="text-[14px] font-medium text-[#0F52BA] dark:text-[#93C5FD]">
              {statusLabel}
            </p>

            {phase === 'unsupported' && (
              <p className="text-[14px] text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                This browser does not support microphone capture. Open ONENU in Chrome, Edge, or Safari to use live voice chat.
              </p>
            )}

            {errorText && (
              <div className="space-y-2 flex flex-col items-center">
                <p className="text-[13.5px] text-red-600 dark:text-red-400 max-w-sm leading-relaxed">
                  {errorText}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    unlockGeminiAudio();
                    mutedRef.current = false;
                    consecutiveEmptyRef.current = 0;
                    setErrorText(null);
                    preferRecorderRef.current = true;
                    void startListening();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0F52BA] hover:bg-[#0D46A0] text-white text-xs font-medium"
                >
                  Retry microphone
                </button>
              </div>
            )}

            {transcript && !errorText && (
              <p className="text-[15px] text-slate-600 dark:text-slate-400 italic max-w-md leading-relaxed">
                “{transcript}”
              </p>
            )}

            {replyText && !errorText && (
              <p className="text-[16px] text-slate-900 dark:text-slate-100 max-w-md leading-relaxed">
                {replyText}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="px-4 sm:px-6 py-5 pb-safe border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            unlockGeminiAudio();
            setVoiceOutputEnabled((prev) => !prev);
          }}
          aria-pressed={!voiceOutputEnabled}
          aria-label={voiceOutputEnabled ? 'Mute spoken replies' : 'Unmute spoken replies'}
          title={voiceOutputEnabled ? 'Mute ONENU voice' : 'Unmute ONENU voice'}
          className="h-12 w-12 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors"
        >
          {voiceOutputEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleToggleCamera}
          aria-pressed={cameraActive}
          aria-label={cameraActive ? 'Turn off live camera' : 'Turn on live camera'}
          title={cameraActive ? 'Stop live camera' : 'Show camera while talking'}
          className={`h-12 w-12 rounded-full border flex items-center justify-center transition-colors ${
            cameraActive
              ? 'border-[#0F52BA] bg-[#0F52BA]/10 text-[#0F52BA] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          {cameraActive ? <VideoOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
        </button>

        {screenStream && !cameraActive && (
          <button
            type="button"
            onClick={() => setUseLiveScreen((prev) => !prev)}
            aria-pressed={useLiveScreen}
            aria-label={useLiveScreen ? 'Pause screen view in voice mode' : 'Include shared screen in voice mode'}
            title={useLiveScreen ? 'Screen view included' : 'Include shared screen'}
            className={`h-12 w-12 rounded-full border flex items-center justify-center transition-colors ${
              useLiveScreen
                ? 'border-[#0F52BA] bg-[#0F52BA]/10 text-[#0F52BA] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#93C5FD]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131922] text-slate-500'
            }`}
          >
            <Monitor className="w-5 h-5" />
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleMute}
          disabled={phase === 'unsupported' || phase === 'requesting_mic' || phase === 'processing'}
          aria-label={phase === 'muted' ? 'Resume microphone' : 'Pause microphone'}
          className={`h-13 px-6 rounded-full font-medium text-[14px] inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${
            phase === 'muted'
              ? 'bg-[#0F52BA] text-white hover:bg-[#0D46A0] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]'
              : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
          }`}
        >
          {phase === 'muted' ? (
            <>
              <Mic className="w-4 h-4" />
              <span>Resume</span>
            </>
          ) : usingRecorderCapture && phase === 'listening' ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>Send</span>
            </>
          ) : (
            <>
              <MicOff className="w-4 h-4" />
              <span>Pause</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label="End voice conversation"
          className="h-12 px-5 rounded-full bg-red-600 hover:bg-red-700 text-white text-[14px] font-medium inline-flex items-center gap-2 transition-colors"
        >
          <X className="w-4 h-4" />
          <span>End</span>
        </button>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  FlipHorizontal2,
  PictureInPicture2,
  ArrowLeft,
  Minus,
  Plus,
  Maximize2,
  Camera,
  Monitor,
  ExternalLink,
  Square,
  Eye,
} from 'lucide-react';
import {
  LocalMediaAsset,
  PrompterSettings,
  RecordingStatus,
  ScriptCue,
} from '../types/prompter';
import { formatClock, getScrollPxPerSecond } from '../utils/prompterMath';
import { parseScriptCues, splitLineIntoSegments } from '../utils/cueParser';
import { getAssetObjectUrl } from '../utils/mediaVault';
import { GreenArrowsGuide } from './GreenArrowsGuide';
import { ActiveStudioSource } from '../hooks/useStudioRecorder';
import { CameraConnectionStatus } from '../hooks/useVirtualBackgroundCamera';

interface PrompterStageProps {
  scriptTitle: string;
  scriptContent: string;
  settings: PrompterSettings;
  localAssets: LocalMediaAsset[];
  cameraCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  cameraStatus: CameraConnectionStatus;
  screenStream: MediaStream | null;
  onConnectScreen: () => Promise<void>;
  activeSource: ActiveStudioSource;
  onChangeActiveSource: (src: ActiveStudioSource) => void;
  mediaVideoRef: React.RefObject<HTMLVideoElement | null>;
  mediaImageRef: React.RefObject<HTMLImageElement | null>;
  screenVideoRef: React.RefObject<HTMLVideoElement | null>;
  recordingStatus: RecordingStatus;
  onStartRecording: () => void;
  onStopRecording: () => void;
  compact?: boolean;
  isPiPWindow?: boolean;
  pipNotice?: string | null;
  targetWindow?: Window;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onExit: () => void;
  onToggleCameraDock: () => void;
}

export const PrompterStage: React.FC<PrompterStageProps> = ({
  scriptTitle,
  scriptContent,
  settings,
  localAssets,
  cameraCanvasRef,
  cameraStatus,
  screenStream,
  onConnectScreen,
  activeSource,
  onChangeActiveSource,
  mediaVideoRef,
  mediaImageRef,
  screenVideoRef,
  recordingStatus,
  onStartRecording,
  onStopRecording,
  compact = false,
  isPiPWindow = false,
  pipNotice = null,
  targetWindow,
  onUpdateSettings,
  onExit,
  onToggleCameraDock,
}) => {
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stageCamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipCamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cueElRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  const scrollPosRef = useRef<number>(0);
  const lastWrittenScrollRef = useRef<number>(0);
  const lastFrameRef = useRef<number | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const speedToastTimerRef = useRef<number | null>(null);
  const lastTriggeredCueIdRef = useRef<string | null>(null);
  const manualCameraOverrideCueIdRef = useRef<string | null>(null);
  const recordingStartedRef = useRef<boolean>(false);

  const [countdown, setCountdown] = useState<number>(settings.countdownSeconds);
  const [isPlaying, setIsPlaying] = useState<boolean>(settings.countdownSeconds === 0);
  const [hasFinished, setHasFinished] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [viewportHeight, setViewportHeight] = useState<number>(compact ? 210 : 720);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [speedToast, setSpeedToast] = useState<number | null>(null);
  const [cueToast, setCueToast] = useState<string | null>(null);
  const [dockHeight, setDockHeight] = useState<number>(220);

  const localKindMap = useMemo(() => {
    const map: Record<string, 'image' | 'video' | 'pdf'> = {};
    localAssets.forEach((a) => {
      map[a.id] = a.kind;
    });
    return map;
  }, [localAssets]);

  const parsedCues = useMemo(
    () => parseScriptCues(scriptContent, localKindMap),
    [scriptContent, localKindMap]
  );

  const effectiveFontSize = compact
    ? Math.max(20, Math.min(40, Math.round(settings.fontSize * 0.58)))
    : settings.fontSize;
  const effectiveEyeLine = compact ? 36 : settings.eyeLinePercent;

  // Bind screenStream into screenVideoRef whenever active
  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      vid.play().catch(() => undefined);
    } else {
      vid.srcObject = null;
    }
  }, [screenStream, screenVideoRef, activeSource.type]);

  // Mirror processed camera canvas into stage background & PiP overlay canvases
  useEffect(() => {
    if (compact || isPiPWindow || !settings.studioViewEnabled) return;
    if (cameraStatus !== 'active') return;
    let rafId = 0;
    const sync = () => {
      const src = cameraCanvasRef.current;
      if (src && src.width > 0 && src.height > 0) {
        [stageCamCanvasRef.current, pipCamCanvasRef.current].forEach((dst) => {
          if (!dst) return;
          if (dst.width !== src.width || dst.height !== src.height) {
            dst.width = src.width;
            dst.height = src.height;
          }
          const ctx = dst.getContext('2d');
          ctx?.drawImage(src, 0, 0, dst.width, dst.height);
        });
      }
      rafId = requestAnimationFrame(sync);
    };
    rafId = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafId);
  }, [
    compact,
    isPiPWindow,
    settings.studioViewEnabled,
    cameraStatus,
    cameraCanvasRef,
    activeSource,
  ]);

  // Activate a cue cleanly (resolving local:// IndexedDB URLs if needed)
  const activateCue = useCallback(
    async (cue: ScriptCue | null) => {
      if (!cue || cue.type === 'camera') {
        onChangeActiveSource({ type: 'camera', cue: null, resolvedUrl: null });
        setCueToast(cue ? 'Back to Camera' : null);
        return;
      }

      if (cue.type === 'screen') {
        onChangeActiveSource({
          type: 'screen',
          cue,
          resolvedUrl: 'screen://active',
        });
        setCueToast(`Switched: ${cue.label}`);
        return;
      }

      let resolved = cue.source;
      if (cue.source.startsWith('local://')) {
        const assetId = cue.source.replace('local://', '');
        const objUrl = await getAssetObjectUrl(assetId);
        resolved = objUrl || '';
      }

      onChangeActiveSource({
        type: 'media',
        cue,
        resolvedUrl: resolved,
      });
      setCueToast(`Switched: ${cue.label}`);
    },
    [onChangeActiveSource]
  );

  // Brief toast clear
  useEffect(() => {
    if (!cueToast) return;
    const t = window.setTimeout(() => setCueToast(null), 1600);
    return () => window.clearTimeout(t);
  }, [cueToast]);

  // Evaluate which cue has crossed the green reading-line arrows
  const evaluateCueIntersection = useCallback(() => {
    if (parsedCues.length === 0 || !scrollRef.current) return;
    const containerRect = scrollRef.current.getBoundingClientRect();
    const readingLineY =
      containerRect.top + containerRect.height * (effectiveEyeLine / 100) + 22;

    let latestCrossedCue: ScriptCue | null = null;
    for (const cue of parsedCues) {
      const el = cueElRefs.current.get(cue.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= readingLineY) {
        latestCrossedCue = cue;
      } else {
        break;
      }
    }

    const nextId = latestCrossedCue?.id || null;
    if (nextId === lastTriggeredCueIdRef.current) return;
    lastTriggeredCueIdRef.current = nextId;

    // If the user hit C manually on a cue, respect it until the next cue crosses
    if (
      manualCameraOverrideCueIdRef.current &&
      nextId === manualCameraOverrideCueIdRef.current
    ) {
      return;
    }
    manualCameraOverrideCueIdRef.current = null;
    activateCue(latestCrossedCue);
  }, [parsedCues, effectiveEyeLine, activateCue]);

  const handleManualReturnToCamera = useCallback(() => {
    manualCameraOverrideCueIdRef.current = lastTriggeredCueIdRef.current;
    onChangeActiveSource({ type: 'camera', cue: null, resolvedUrl: null });
    setCueToast('Camera');
  }, [onChangeActiveSource]);

  const handleJumpCue = useCallback(
    (direction: 1 | -1) => {
      if (parsedCues.length === 0 || !scrollRef.current) return;
      const currentIdx = parsedCues.findIndex(
        (c) => c.id === lastTriggeredCueIdRef.current
      );
      const targetIdx =
        direction === 1
          ? Math.min(parsedCues.length - 1, currentIdx + 1)
          : Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1);
      const targetCue = parsedCues[targetIdx];
      const el = cueElRefs.current.get(targetCue.id);
      if (el && scrollRef.current) {
        const container = scrollRef.current;
        const containerRect = container.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const offsetInContainer = elRect.top - containerRect.top;
        const desiredY = container.clientHeight * (effectiveEyeLine / 100);
        const nextTop = Math.max(
          0,
          container.scrollTop + offsetInContainer - desiredY + 8
        );
        container.scrollTop = nextTop;
        scrollPosRef.current = nextTop;
        lastWrittenScrollRef.current = nextTop;
        lastTriggeredCueIdRef.current = targetCue.id;
        manualCameraOverrideCueIdRef.current = null;
        activateCue(targetCue);
      }
    },
    [parsedCues, effectiveEyeLine, activateCue]
  );

  // Track container height accurately with ResizeObserver
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateSize = () => {
      if (el.clientHeight > 0) {
        setViewportHeight(el.clientHeight);
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compact, dockHeight]);

  // Countdown sequence (3, 2, 1 -> start scrolling & recording)
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setIsPlaying(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  // Auto-start recording when countdown completes if recordingMode is enabled
  useEffect(() => {
    if (
      countdown === 0 &&
      isPlaying &&
      !compact &&
      !isPiPWindow &&
      settings.recordingMode !== 'off' &&
      !recordingStartedRef.current
    ) {
      recordingStartedRef.current = true;
      onStartRecording();
    }
  }, [
    countdown,
    isPlaying,
    compact,
    isPiPWindow,
    settings.recordingMode,
    onStartRecording,
  ]);

  // Elapsed speaking timer
  useEffect(() => {
    if (!isPlaying || countdown > 0) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, countdown]);

  // Auto-fade controls when actively scrolling
  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) {
      window.clearTimeout(controlsTimerRef.current);
    }
    if (isPlaying && !compact) {
      controlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2600);
    }
  }, [isPlaying, compact]);

  useEffect(() => {
    if (!isPlaying || compact) {
      setControlsVisible(true);
      if (controlsTimerRef.current) {
        window.clearTimeout(controlsTimerRef.current);
      }
      return;
    }
    controlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2600);
    return () => {
      if (controlsTimerRef.current) {
        window.clearTimeout(controlsTimerRef.current);
      }
    };
  }, [isPlaying, compact]);

  const showSpeedReadout = useCallback((nextSpeed: number) => {
    setSpeedToast(nextSpeed);
    if (speedToastTimerRef.current) {
      window.clearTimeout(speedToastTimerRef.current);
    }
    speedToastTimerRef.current = window.setTimeout(() => {
      setSpeedToast(null);
    }, 1100);
  }, []);

  const handleRestart = useCallback(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    scrollPosRef.current = 0;
    lastWrittenScrollRef.current = 0;
    lastFrameRef.current = null;
    lastTriggeredCueIdRef.current = null;
    manualCameraOverrideCueIdRef.current = null;
    onChangeActiveSource({ type: 'camera', cue: null, resolvedUrl: null });
    setProgress(0);
    setElapsedSeconds(0);
    setHasFinished(false);
    if (settings.countdownSeconds > 0) {
      setIsPlaying(false);
      setCountdown(settings.countdownSeconds);
    } else {
      setCountdown(0);
      setIsPlaying(true);
    }
  }, [settings.countdownSeconds, onChangeActiveSource]);

  const handleExitStage = useCallback(() => {
    if (recordingStatus.state === 'recording') {
      onStopRecording();
    }
    onChangeActiveSource({ type: 'camera', cue: null, resolvedUrl: null });
    onExit();
  }, [recordingStatus.state, onStopRecording, onChangeActiveSource, onExit]);

  const togglePlayPause = useCallback(() => {
    if (countdown > 0) {
      setCountdown(0);
      setIsPlaying(true);
      return;
    }
    if (hasFinished) {
      handleRestart();
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [countdown, hasFinished, handleRestart]);

  const nudgeScroll = useCallback(
    (deltaPx: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const next = Math.max(0, Math.min(maxScroll, el.scrollTop + deltaPx));
      el.scrollTop = next;
      scrollPosRef.current = next;
      lastWrittenScrollRef.current = next;
      setHasFinished(next >= maxScroll - 1 && maxScroll > 0);
      setProgress(maxScroll > 0 ? next / maxScroll : 0);
      evaluateCueIntersection();
    },
    [evaluateCueIntersection]
  );

  // Main 60fps requestAnimationFrame scroll loop
  useEffect(() => {
    if (!isPlaying || countdown > 0) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;

    const tick = (now: number) => {
      const el = scrollRef.current;
      if (!el) return;

      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
        scrollPosRef.current = el.scrollTop;
        lastWrittenScrollRef.current = el.scrollTop;
      }

      const dt = Math.min(0.1, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      if (Math.abs(el.scrollTop - lastWrittenScrollRef.current) > 3) {
        scrollPosRef.current = el.scrollTop;
      }

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (maxScroll <= 0) {
        setIsPlaying(false);
        return;
      }

      const pxPerSec = getScrollPxPerSecond(settings.speed, effectiveFontSize);
      const nextPos = Math.min(maxScroll, scrollPosRef.current + pxPerSec * dt);
      scrollPosRef.current = nextPos;
      el.scrollTop = nextPos;
      lastWrittenScrollRef.current = el.scrollTop;

      setProgress(nextPos / maxScroll);
      evaluateCueIntersection();

      if (nextPos >= maxScroll - 0.5) {
        setIsPlaying(false);
        setHasFinished(true);
        return;
      }

      rafId = (targetWindow || window).requestAnimationFrame(tick);
    };

    rafId = (targetWindow || window).requestAnimationFrame(tick);

    return () => {
      (targetWindow || window).cancelAnimationFrame(rafId);
    };
  }, [
    isPlaying,
    countdown,
    settings.speed,
    effectiveFontSize,
    targetWindow,
    evaluateCueIntersection,
  ]);

  const handleManualScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!isPlaying || Math.abs(el.scrollTop - lastWrittenScrollRef.current) > 3) {
      scrollPosRef.current = el.scrollTop;
      lastWrittenScrollRef.current = el.scrollTop;
    }
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    setProgress(maxScroll > 0 ? Math.min(1, el.scrollTop / maxScroll) : 0);
    if (el.scrollTop < maxScroll - 4) {
      setHasFinished(false);
    }
    evaluateCueIntersection();
  }, [isPlaying, evaluateCueIntersection]);

  // Global keyboard shortcuts (Space, Arrows, C, N, B, M, R, Escape)
  useEffect(() => {
    const win = targetWindow || window;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
        wakeControls();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = Math.min(20, settings.speed + 1);
        onUpdateSettings({ speed: next });
        showSpeedReadout(next);
        wakeControls();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = Math.max(1, settings.speed - 1);
        onUpdateSettings({ speed: next });
        showSpeedReadout(next);
        wakeControls();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        nudgeScroll(-effectiveFontSize * settings.lineHeight * 2);
        wakeControls();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        nudgeScroll(effectiveFontSize * settings.lineHeight * 2);
        wakeControls();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleManualReturnToCamera();
        wakeControls();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleJumpCue(1);
        wakeControls();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleJumpCue(-1);
        wakeControls();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        onUpdateSettings({ mirrorX: !settings.mirrorX });
        wakeControls();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
        wakeControls();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleExitStage();
      }
    };

    win.addEventListener('keydown', onKeyDown);
    if (win !== window) {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => {
      win.removeEventListener('keydown', onKeyDown);
      if (win !== window) {
        window.removeEventListener('keydown', onKeyDown);
      }
    };
  }, [
    targetWindow,
    togglePlayPause,
    wakeControls,
    settings.speed,
    settings.mirrorX,
    settings.lineHeight,
    effectiveFontSize,
    onUpdateSettings,
    showSpeedReadout,
    nudgeScroll,
    handleManualReturnToCamera,
    handleJumpCue,
    handleRestart,
    handleExitStage,
  ]);

  const topSpacerPx = Math.max(
    12,
    viewportHeight * (effectiveEyeLine / 100) - effectiveFontSize * settings.lineHeight * 0.5
  );
  const bottomSpacerPx = Math.max(120, viewportHeight * (1 - effectiveEyeLine / 100));
  const lines = scriptContent.split(/\n/);

  const showStudioBackdrop = settings.studioViewEnabled && !compact && !isPiPWindow;

  const stageCore = (
    <div
      ref={stageRootRef}
      className={`relative flex flex-col overflow-hidden bg-[#050507] text-zinc-100 select-none ${
        isPiPWindow
          ? 'h-screen w-screen'
          : compact
            ? 'w-full rounded-b-2xl border-x border-b border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.85)]'
            : 'fixed inset-0 z-50'
      }`}
      style={compact && !isPiPWindow ? { height: `${dockHeight}px` } : undefined}
      onMouseMove={wakeControls}
      onClick={wakeControls}
    >
      {/* Visual Communicator Studio Stage Backdrop (Camera / Media / Screen Share) */}
      {showStudioBackdrop && (
        <div className="absolute inset-0 z-0 overflow-hidden bg-[#050507]">
          {/* Active Source: Camera */}
          {activeSource.type === 'camera' && (
            <>
              {cameraStatus === 'active' ? (
                <canvas
                  ref={stageCamCanvasRef}
                  className="h-full w-full object-cover transition-opacity duration-200"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-center px-6">
                  <Camera className="h-10 w-10 text-zinc-600 mb-3" />
                  <p className="text-sm font-medium text-zinc-300">
                    Camera feed unavailable
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 max-w-sm">
                    Allow webcam access in your browser to see your live camera and virtual background here.
                  </p>
                </div>
              )}
            </>
          )}

          {/* Active Source: Screen Share */}
          {activeSource.type === 'screen' && (
            <div className="flex h-full w-full items-center justify-center bg-[#050507]">
              {screenStream ? (
                <video
                  ref={screenVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center px-6">
                  <Monitor className="h-10 w-10 text-amber-400 mb-3" />
                  <p className="text-sm font-medium text-white">
                    Screen share cue active: {activeSource.cue?.label}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onConnectScreen();
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Choose screen or window
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Active Source: Media / Link */}
          {activeSource.type === 'media' && activeSource.cue && (
            <div className="relative flex h-full w-full items-center justify-center bg-[#050507]">
              {activeSource.cue.mediaKind === 'image' && activeSource.resolvedUrl && (
                <img
                  ref={mediaImageRef}
                  src={activeSource.resolvedUrl}
                  alt={activeSource.cue.label}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              )}

              {activeSource.cue.mediaKind === 'video' && activeSource.resolvedUrl && (
                <video
                  ref={mediaVideoRef}
                  src={activeSource.resolvedUrl}
                  autoPlay
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              )}

              {(activeSource.cue.mediaKind === 'pdf' ||
                activeSource.cue.mediaKind === 'embed') && (
                <>
                  {activeSource.resolvedUrl ? (
                    <iframe
                      src={activeSource.resolvedUrl}
                      title={activeSource.cue.label}
                      className="h-full w-full border-0 bg-zinc-950"
                      allow="autoplay; fullscreen; picture-in-picture"
                    />
                  ) : (
                    <div className="text-sm text-zinc-400">
                      Could not load media source.
                    </div>
                  )}
                  {activeSource.cue.originalUrl &&
                    !activeSource.cue.originalUrl.startsWith('local://') && (
                      <a
                        href={activeSource.cue.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-20 left-6 z-30 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-white transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                        Open link in new tab
                      </a>
                    )}
                </>
              )}
            </div>
          )}

          {/* Optional Corner Camera PiP Overlay when showing Media or Screen */}
          {activeSource.type !== 'camera' &&
            activeSource.cue?.pipCamera &&
            cameraStatus === 'active' && (
              <div className="pointer-events-none absolute bottom-20 right-6 z-20 h-36 w-64 overflow-hidden rounded-xl border border-white/20 bg-black shadow-2xl">
                <canvas
                  ref={pipCamCanvasRef}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

          {/* Readability scrim over top half where teleprompter sits under webcam */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(5,5,7,0.92) 0%, rgba(5,5,7,0.78) 38%, rgba(5,5,7,0.22) 66%, rgba(5,5,7,0.12) 100%)',
            }}
          />
        </div>
      )}

      {/* Top thin progress bar */}
      <div className="absolute inset-x-0 top-0 z-30 h-[2px] bg-white/[0.06]">
        <div
          className="h-full bg-emerald-500 transition-[width] duration-100"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      {/* Webcam lens centering indicator at very top */}
      {!settings.mirrorY && (
        <div
          className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-[11px] font-mono text-zinc-400"
          aria-hidden="true"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
          <span>Webcam lens</span>
        </div>
      )}

      {/* Live Recording Badge in Top-Left (strictly tied to active MediaRecorder) */}
      {recordingStatus.state === 'recording' && (
        <div className="pointer-events-none fixed top-5 left-5 z-40 inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-black/80 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-rose-300">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          <span>REC {formatClock(recordingStatus.elapsedSeconds)}</span>
        </div>
      )}

      {/* Green Reading-Line Arrows */}
      <GreenArrowsGuide
        eyeLinePercent={effectiveEyeLine}
        columnWidthPercent={settings.columnWidth}
        compact={compact}
        mirrorX={settings.mirrorX}
      />

      {/* Countdown Overlay (3, 2, 1) */}
      {countdown > 0 && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/60 backdrop-blur-[2px]"
          onClick={togglePlayPause}
        >
          <div
            className="font-display font-bold tabular-nums text-emerald-400 leading-none"
            style={{ fontSize: compact ? '64px' : '112px' }}
          >
            {countdown}
          </div>
          <p className="mt-3 text-xs sm:text-sm text-zinc-300">
            Look at the lens · Press Space to start now
          </p>
        </div>
      )}

      {/* Brief Speed or Cue Switch Readouts */}
      {speedToast !== null && (
        <div className="pointer-events-none fixed top-6 right-6 z-40 rounded-lg border border-white/15 bg-[#111114]/90 px-3.5 py-2 font-mono text-sm font-medium tabular-nums text-emerald-400 shadow-lg">
          Speed {speedToast}
        </div>
      )}
      {cueToast && (
        <div className="pointer-events-none fixed top-16 right-6 z-40 rounded-lg border border-emerald-500/30 bg-[#111114]/90 px-3.5 py-2 font-mono text-xs font-medium text-emerald-300 shadow-lg">
          {cueToast}
        </div>
      )}

      {/* Scrollable Script Viewport */}
      <div
        ref={scrollRef}
        onScroll={handleManualScroll}
        className="prompter-scroll-hide relative z-10 flex-1 overflow-y-auto"
        style={{
          maskImage: compact
            ? 'linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)'
            : showStudioBackdrop
              ? 'linear-gradient(to bottom, transparent 0%, black 8%, black 46%, transparent 64%)'
              : 'linear-gradient(to bottom, transparent 0%, black 10%, black 78%, transparent 100%)',
          WebkitMaskImage: compact
            ? 'linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)'
            : showStudioBackdrop
              ? 'linear-gradient(to bottom, transparent 0%, black 8%, black 46%, transparent 64%)'
              : 'linear-gradient(to bottom, transparent 0%, black 10%, black 78%, transparent 100%)',
        }}
      >
        <div
          className="mx-auto transition-[width] duration-150"
          style={{
            width: compact ? 'calc(100% - 48px)' : `min(${settings.columnWidth}%, 1100px)`,
            maxWidth: '100%',
            paddingLeft: compact ? '24px' : '48px',
            paddingRight: compact ? '24px' : '48px',
            transform:
              `${settings.mirrorX ? 'scaleX(-1)' : ''} ${
                settings.mirrorY ? 'scaleY(-1)' : ''
              }`.trim() || undefined,
            textAlign: settings.textAlign,
          }}
        >
          <div style={{ height: `${topSpacerPx}px` }} aria-hidden="true" />

          <div
            className="font-sans font-medium tracking-[-0.01em] text-zinc-50 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
            style={{
              fontSize: `${effectiveFontSize}px`,
              lineHeight: settings.lineHeight,
            }}
          >
            {lines.map((line, index) => {
              if (line.trim() === '') {
                return (
                  <div
                    key={index}
                    style={{ height: `${Math.round(effectiveFontSize * 0.65)}px` }}
                    aria-hidden="true"
                  />
                );
              }
              const segments = splitLineIntoSegments(line, index, localKindMap);
              return (
                <p key={index} className="mb-[0.35em]">
                  {segments.map((seg, sIdx) => {
                    if (seg.kind === 'text') {
                      return <React.Fragment key={sIdx}>{seg.text}</React.Fragment>;
                    }
                    const cue = seg.cue;
                    return (
                      <span
                        key={cue.id}
                        ref={(node) => {
                          if (node) cueElRefs.current.set(cue.id, node);
                          else cueElRefs.current.delete(cue.id);
                        }}
                        className={`inline-block align-middle mx-1.5 rounded border px-2 py-0.5 font-mono text-[0.34em] font-semibold tracking-normal ${
                          cue.type === 'camera'
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                            : cue.type === 'screen'
                              ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                              : 'border-emerald-400/40 bg-black/65 text-emerald-300'
                        }`}
                      >
                        {cue.type === 'camera'
                          ? '◀ CAMERA'
                          : cue.type === 'screen'
                            ? `▶ SCREEN: ${cue.label}`
                            : `▶ SHOW: ${cue.label}`}
                      </span>
                    );
                  })}
                </p>
              );
            })}
          </div>

          <div style={{ height: `${bottomSpacerPx}px` }} aria-hidden="true" />
        </div>
      </div>

      {/* Floating Studio Control Dock */}
      <div
        className={`z-40 transition-opacity duration-200 ${
          compact
            ? 'border-t border-white/10 bg-[#0D0D10]/95 px-3 py-2'
            : `fixed bottom-5 left-1/2 -translate-x-1/2 rounded-2xl border border-white/12 bg-[#111114]/94 backdrop-blur-md px-4 py-2.5 shadow-2xl ${
                controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3.5">
          {/* Play/Pause + Restart + Stop Recording */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayPause}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{hasFinished ? 'Replay' : 'Play'}</span>
                </>
              )}
            </button>

            {recordingStatus.state === 'recording' && (
              <button
                type="button"
                onClick={onStopRecording}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors whitespace-nowrap shrink-0"
                title="Stop recording and save"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop &amp; save</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white transition-colors shrink-0"
              title="Restart from top (R)"
              aria-label="Restart from top"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Speed Control */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = Math.max(1, settings.speed - 1);
                onUpdateSettings({ speed: next });
                showSpeedReadout(next);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/10 text-zinc-300 hover:bg-white/10 transition-colors"
              aria-label="Decrease speed"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[68px] text-center font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
              Speed <strong className="text-emerald-400">{settings.speed}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(20, settings.speed + 1);
                onUpdateSettings({ speed: next });
                showSpeedReadout(next);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/10 text-zinc-300 hover:bg-white/10 transition-colors"
              aria-label="Increase speed"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {/* Quick Camera Switch Back (C) + Studio View Toggle */}
          {!compact && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleManualReturnToCamera}
                title="Switch back to camera immediately (C)"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeSource.type === 'camera'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-emerald-500/20 hover:text-emerald-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>
                  {activeSource.type === 'camera' ? 'On camera' : 'Camera (C)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ studioViewEnabled: !settings.studioViewEnabled })
                }
                title="Toggle live studio view vs dark prompter"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{settings.studioViewEnabled ? 'Studio view' : 'Dark view'}</span>
              </button>
            </div>
          )}

          {compact && !isPiPWindow && (
            <div className="hidden sm:flex items-center gap-1 text-xs font-mono text-zinc-400">
              <button
                type="button"
                onClick={() => setDockHeight((h) => (h <= 220 ? 300 : 220))}
                className="rounded border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 whitespace-nowrap"
              >
                {dockHeight <= 220 ? 'Taller dock' : 'Compact dock'}
              </button>
            </div>
          )}

          {/* Elapsed Time + Mirror + Camera Dock + Exit */}
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline font-mono text-xs tabular-nums text-zinc-400 mr-1">
              {formatClock(elapsedSeconds)}
            </span>

            <button
              type="button"
              onClick={() => onUpdateSettings({ mirrorX: !settings.mirrorX })}
              aria-pressed={settings.mirrorX}
              title="Toggle horizontal mirror (M)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.mirrorX
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mirror</span>
            </button>

            {!isPiPWindow && (
              <button
                type="button"
                onClick={onToggleCameraDock}
                title={compact ? 'Expand to full screen prompter' : 'Float near camera'}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {compact ? (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Full stage</span>
                  </>
                ) : (
                  <>
                    <PictureInPicture2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Float near camera</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleExitStage}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (compact && !isPiPWindow) {
    return (
      <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex flex-col items-center">
        <div className="w-full max-w-[760px] px-2 sm:px-0">
          {stageCore}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-zinc-400">
            <span className="truncate">
              {scriptTitle || 'Untitled script'} · Space pauses · ↑/↓ speed · C camera
            </span>
            {pipNotice && <span className="text-zinc-500">{pipNotice}</span>}
          </div>
        </div>
      </div>
    );
  }

  return stageCore;
};

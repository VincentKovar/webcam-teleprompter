import React, { useEffect, useRef, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { PrompterSettings } from '../types/prompter';
import { formatClock, getScrollPxPerSecond } from '../utils/prompterMath';
import { GreenArrowsGuide } from './GreenArrowsGuide';

interface PrompterStageProps {
  scriptTitle: string;
  scriptContent: string;
  settings: PrompterSettings;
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
  compact = false,
  isPiPWindow = false,
  pipNotice = null,
  targetWindow,
  onUpdateSettings,
  onExit,
  onToggleCameraDock,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef<number>(0);
  const lastWrittenScrollRef = useRef<number>(0);
  const lastFrameRef = useRef<number | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const speedToastTimerRef = useRef<number | null>(null);

  const [countdown, setCountdown] = useState<number>(settings.countdownSeconds);
  const [isPlaying, setIsPlaying] = useState<boolean>(settings.countdownSeconds === 0);
  const [hasFinished, setHasFinished] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [viewportHeight, setViewportHeight] = useState<number>(compact ? 210 : 720);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [speedToast, setSpeedToast] = useState<number | null>(null);
  const [dockHeight, setDockHeight] = useState<number>(220);

  const effectiveFontSize = compact
    ? Math.max(20, Math.min(40, Math.round(settings.fontSize * 0.58)))
    : settings.fontSize;
  const effectiveEyeLine = compact ? 36 : settings.eyeLinePercent;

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

  // Countdown sequence (3, 2, 1 -> start scrolling)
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

  // Elapsed speaking timer
  useEffect(() => {
    if (!isPlaying || countdown > 0) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, countdown]);

  // Auto-fade controls when actively scrolling so the screen stays distraction-free
  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) {
      window.clearTimeout(controlsTimerRef.current);
    }
    if (isPlaying && !compact) {
      controlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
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
    }, 2400);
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
  }, [settings.countdownSeconds]);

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

  const nudgeScroll = useCallback((deltaPx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const next = Math.max(0, Math.min(maxScroll, el.scrollTop + deltaPx));
    el.scrollTop = next;
    scrollPosRef.current = next;
    lastWrittenScrollRef.current = next;
    setHasFinished(next >= maxScroll - 1 && maxScroll > 0);
    setProgress(maxScroll > 0 ? next / maxScroll : 0);
  }, []);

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
        // Sync float ref with current scroll position at start of playback
        scrollPosRef.current = el.scrollTop;
        lastWrittenScrollRef.current = el.scrollTop;
      }

      const dt = Math.min(0.1, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      // Detect if user manually scrolled via wheel/trackpad/touch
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
  }, [isPlaying, countdown, settings.speed, effectiveFontSize, targetWindow]);

  // Keep progress updated on manual scroll when paused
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
  }, [isPlaying]);

  // Global keyboard shortcuts (Space, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, M, R, Escape)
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
        onExit();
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
    handleRestart,
    onExit,
  ]);

  const topSpacerPx = Math.max(
    12,
    viewportHeight * (effectiveEyeLine / 100) - effectiveFontSize * settings.lineHeight * 0.5
  );
  const bottomSpacerPx = Math.max(120, viewportHeight * (1 - effectiveEyeLine / 100));

  const paragraphs = scriptContent.split(/\n/);

  const stageCore = (
    <div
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
          className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-[11px] font-mono text-zinc-500"
          aria-hidden="true"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
          <span>Webcam lens</span>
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
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]"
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

      {/* Brief Speed Adjustment Readout */}
      {speedToast !== null && (
        <div className="pointer-events-none fixed top-6 right-6 z-40 rounded-lg border border-white/15 bg-[#111114]/90 px-3.5 py-2 font-mono text-sm font-medium tabular-nums text-emerald-400 shadow-lg">
          Speed {speedToast}
        </div>
      )}

      {/* Scrollable Script Viewport */}
      <div
        ref={scrollRef}
        onScroll={handleManualScroll}
        className="prompter-scroll-hide relative flex-1 overflow-y-auto"
        style={{
          maskImage: compact
            ? 'linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)'
            : 'linear-gradient(to bottom, transparent 0%, black 10%, black 78%, transparent 100%)',
          WebkitMaskImage: compact
            ? 'linear-gradient(to bottom, transparent 0%, black 18%, black 80%, transparent 100%)'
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
            transform: `${settings.mirrorX ? 'scaleX(-1)' : ''} ${
              settings.mirrorY ? 'scaleY(-1)' : ''
            }`.trim() || undefined,
            textAlign: settings.textAlign,
          }}
        >
          {/* Top spacer so line 1 starts right between the green arrows */}
          <div style={{ height: `${topSpacerPx}px` }} aria-hidden="true" />

          <div
            className="font-sans font-medium tracking-[-0.01em] text-zinc-50"
            style={{
              fontSize: `${effectiveFontSize}px`,
              lineHeight: settings.lineHeight,
            }}
          >
            {paragraphs.map((line, index) =>
              line.trim() === '' ? (
                <div
                  key={index}
                  style={{ height: `${Math.round(effectiveFontSize * 0.65)}px` }}
                  aria-hidden="true"
                />
              ) : (
                <p key={index} className="mb-[0.35em]">
                  {line}
                </p>
              )
            )}
          </div>

          {/* Bottom spacer so the final line scrolls past the green arrows */}
          <div style={{ height: `${bottomSpacerPx}px` }} aria-hidden="true" />
        </div>
      </div>

      {/* Floating Studio Control Dock */}
      <div
        className={`z-40 transition-opacity duration-200 ${
          compact
            ? 'border-t border-white/10 bg-[#0D0D10]/95 px-3 py-2'
            : `fixed bottom-5 left-1/2 -translate-x-1/2 rounded-2xl border border-white/12 bg-[#111114]/92 backdrop-blur-md px-4 py-2.5 shadow-2xl ${
                controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          {/* Play/Pause + Restart */}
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

          {/* Quick Size & Width (Full mode) OR Dock Height (Compact mode) */}
          {!compact ? (
            <div className="hidden md:flex items-center gap-3 text-xs font-mono tabular-nums text-zinc-400">
              <div className="flex items-center gap-1">
                <span>Size</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.max(24, settings.fontSize - 4) })
                  }
                  className="px-1.5 py-0.5 rounded border border-white/10 text-zinc-300 hover:bg-white/10"
                  aria-label="Decrease text size"
                >
                  -
                </button>
                <span className="w-9 text-center text-zinc-200">{settings.fontSize}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.min(96, settings.fontSize + 4) })
                  }
                  className="px-1.5 py-0.5 rounded border border-white/10 text-zinc-300 hover:bg-white/10"
                  aria-label="Increase text size"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span>Width</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      columnWidth: Math.max(35, settings.columnWidth - 5),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-white/10 text-zinc-300 hover:bg-white/10"
                  aria-label="Narrow column width"
                >
                  -
                </button>
                <span className="w-9 text-center text-zinc-200">
                  {settings.columnWidth}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      columnWidth: Math.min(100, settings.columnWidth + 5),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-white/10 text-zinc-300 hover:bg-white/10"
                  aria-label="Widen column width"
                >
                  +
                </button>
              </div>
            </div>
          ) : (
            !isPiPWindow && (
              <div className="hidden sm:flex items-center gap-1 text-xs font-mono text-zinc-400">
                <button
                  type="button"
                  onClick={() => setDockHeight((h) => (h <= 220 ? 300 : 220))}
                  className="rounded border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 whitespace-nowrap"
                >
                  {dockHeight <= 220 ? 'Taller dock' : 'Compact dock'}
                </button>
              </div>
            )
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
              onClick={onExit}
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

  // When running as in-browser Top-Edge Camera Dock, frame it right at top-center under the webcam
  if (compact && !isPiPWindow) {
    return (
      <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex flex-col items-center">
        <div className="w-full max-w-[760px] px-2 sm:px-0">
          {stageCore}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-zinc-400">
            <span className="truncate">
              {scriptTitle || 'Untitled script'} · Space pauses · ↑/↓ adjusts speed
            </span>
            {pipNotice && <span className="text-zinc-500">{pipNotice}</span>}
          </div>
        </div>
      </div>
    );
  }

  return stageCore;
};

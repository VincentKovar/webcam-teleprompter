import React, { useRef, useState, useEffect } from 'react';
import {
  Play,
  PictureInPicture2,
  FlipHorizontal2,
  FlipVertical2,
  Plus,
  Trash2,
  RotateCcw,
  Lightbulb,
  Minus,
  ImagePlus,
  Monitor,
  Camera,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  DriveFolderTarget,
  LocalMediaAsset,
  PrompterSettings,
  RecordingStatus,
  ScriptCue,
  ScriptItem,
} from '../types/prompter';
import {
  countWords,
  estimateReadSeconds,
  estimateWpm,
  formatDuration,
} from '../utils/prompterMath';
import { formatCueTag, parseScriptCues, stripCueTagsForWordCount } from '../utils/cueParser';
import { GreenArrowsGuide } from './GreenArrowsGuide';
import { CueComposerModal } from './CueComposerModal';
import {
  BackgroundControlsPanel,
  RecordingStoragePanel,
} from './StudioSetupPanels';
import { PcSaveHandle } from '../utils/pcStorage';
import { CameraConnectionStatus } from '../hooks/useVirtualBackgroundCamera';

interface EditorWorkspaceProps {
  scripts: ScriptItem[];
  activeScript: ScriptItem;
  settings: PrompterSettings;
  localAssets: LocalMediaAsset[];
  onAssetsChanged: () => void;
  cameraCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  cameraStatus: CameraConnectionStatus;
  cameraDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDeviceId: (id: string) => void;
  segmentationState: 'idle' | 'loading' | 'ready' | 'unavailable';
  cameraError: string | null;
  screenConnected: boolean;
  onConnectScreen: () => void;
  onDisconnectScreen: () => void;
  pcTarget: PcSaveHandle | null;
  pcFallbackNotice: string | null;
  onPickPcTarget: () => void;
  driveUser: User | null;
  driveNeedsAuth: boolean;
  driveSigningIn: boolean;
  driveFolders: DriveFolderTarget[];
  driveFoldersLoading: boolean;
  driveError: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onRefreshDriveFolders: () => void;
  onCreateDriveFolder: (name: string) => Promise<void>;
  recordingStatus: RecordingStatus;
  onSelectScript: (id: string) => void;
  onCreateScript: () => void;
  onDeleteScript: (id: string) => void;
  onUpdateScript: (patch: Partial<Pick<ScriptItem, 'title' | 'content'>>) => void;
  onLoadSample: () => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onResetSettings: () => void;
  onStartPrompter: () => void;
  onFloatNearCamera: () => void;
}

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  scripts,
  activeScript,
  settings,
  localAssets,
  onAssetsChanged,
  cameraCanvasRef,
  cameraStatus,
  cameraDevices,
  selectedDeviceId,
  onSelectDeviceId,
  segmentationState,
  cameraError,
  screenConnected,
  onConnectScreen,
  onDisconnectScreen,
  pcTarget,
  pcFallbackNotice,
  onPickPcTarget,
  driveUser,
  driveNeedsAuth,
  driveSigningIn,
  driveFolders,
  driveFoldersLoading,
  driveError,
  onGoogleSignIn,
  onGoogleSignOut,
  onRefreshDriveFolders,
  onCreateDriveFolder,
  recordingStatus,
  onSelectScript,
  onCreateScript,
  onDeleteScript,
  onUpdateScript,
  onLoadSample,
  onUpdateSettings,
  onResetSettings,
  onStartPrompter,
  onFloatNearCamera,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectionRangeRef = useRef<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  const [activeTab, setActiveTab] = useState<'prompter' | 'background' | 'recording'>(
    'prompter'
  );
  const [cueModalOpen, setCueModalOpen] = useState(false);

  const localKindMap: Record<string, 'image' | 'video' | 'pdf'> = {};
  localAssets.forEach((a) => {
    localKindMap[a.id] = a.kind;
  });

  const parsedCues = parseScriptCues(activeScript.content, localKindMap);
  const words = countWords(activeScript.content);
  const readSeconds = estimateReadSeconds(words, settings.speed);
  const wpm = estimateWpm(settings.speed);

  const cleanPreviewText = stripCueTagsForWordCount(activeScript.content).trim();
  const previewParagraphs = cleanPreviewText
    ? cleanPreviewText.split(/\n+/).slice(0, 5)
    : [
        'Paste your script on the left, then press Start prompter to read between the green arrows.',
      ];

  // Mirror live processed camera canvas into the 16:9 preview pane
  useEffect(() => {
    if (!settings.studioViewEnabled || cameraStatus !== 'active') return;
    let rafId = 0;
    const syncPreview = () => {
      const src = cameraCanvasRef.current;
      const dst = previewCanvasRef.current;
      if (src && dst && src.width > 0 && src.height > 0) {
        if (dst.width !== src.width || dst.height !== src.height) {
          dst.width = src.width;
          dst.height = src.height;
        }
        const ctx = dst.getContext('2d');
        ctx?.drawImage(src, 0, 0, dst.width, dst.height);
      }
      rafId = requestAnimationFrame(syncPreview);
    };
    rafId = requestAnimationFrame(syncPreview);
    return () => cancelAnimationFrame(rafId);
  }, [settings.studioViewEnabled, cameraStatus, cameraCanvasRef]);

  const captureSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    selectionRangeRef.current = {
      start: el.selectionStart ?? activeScript.content.length,
      end: el.selectionEnd ?? activeScript.content.length,
    };
  };

  const spliceTagAtCursor = (tagText: string) => {
    const content = activeScript.content;
    const { start, end } = selectionRangeRef.current;
    const safeStart = Math.max(0, Math.min(content.length, start));
    const safeEnd = Math.max(safeStart, Math.min(content.length, end));
    const needsLeadingSpace =
      safeStart > 0 && !/\s/.test(content[safeStart - 1]);
    const needsTrailingSpace =
      safeEnd < content.length && !/\s/.test(content[safeEnd]);

    const insertion = `${needsLeadingSpace ? ' ' : ''}${tagText}${
      needsTrailingSpace ? ' ' : ''
    }`;
    const nextContent =
      content.slice(0, safeStart) + insertion + content.slice(safeEnd);

    onUpdateScript({ content: nextContent });

    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        const nextPos = safeStart + insertion.length;
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleRemoveCue = (cue: ScriptCue) => {
    const content = activeScript.content;
    const before = content.slice(0, cue.startOffset);
    const after = content.slice(cue.endOffset);
    const cleaned = `${before.replace(/[ \t]+$/, '')}${
      before.endsWith('\n') || after.startsWith('\n') || !before || !after ? '' : ' '
    }${after.replace(/^[ \t]+/, '')}`;
    onUpdateScript({ content: cleaned });
  };

  const handleFocusCue = (cue: ScriptCue) => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(cue.startOffset, cue.endOffset);
  };

  const storageSummary =
    settings.recordingMode === 'pc'
      ? pcTarget
        ? `PC · ${pcTarget.label}`
        : 'PC · Downloads'
      : settings.recordingMode === 'gdrive'
        ? `Drive · ${settings.driveFolder?.name || 'My Drive'}`
        : 'Preview only';

  return (
    <main className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] gap-8 items-start">
        {/* Left Column: Script Library, Inline Cue Toolbar, Editor & Cue Timeline */}
        <section aria-label="Script editor" className="flex flex-col">
          {/* Script Switcher Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-full">
              {scripts.map((item) => {
                const isActive = item.id === activeScript.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectScript(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      isActive
                        ? 'bg-white/10 text-white'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                    }`}
                  >
                    {item.title.trim() || 'Untitled script'}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCreateScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-300 border border-white/10 hover:bg-white/[0.06] hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <Plus className="h-3.5 w-3.5" />
                New script
              </button>
              {scripts.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteScript(activeScript.id)}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  title="Delete current script"
                  aria-label="Delete current script"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Script Title + Quick Actions */}
          <div className="mt-5 flex items-center justify-between gap-4">
            <input
              type="text"
              value={activeScript.title}
              onChange={(e) => onUpdateScript({ title: e.target.value })}
              placeholder="Untitled script"
              aria-label="Script title"
              className="w-full bg-transparent font-display text-2xl font-semibold tracking-tight text-white placeholder:text-zinc-600 focus:outline-none"
            />
            <div className="flex items-center gap-3 shrink-0">
              {activeScript.content.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={() => onUpdateScript({ content: '' })}
                  className="text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Clear text
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onLoadSample}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
                >
                  Load sample script
                </button>
              )}
            </div>
          </div>

          {/* Main Script Card with Inline Cue Toolbar */}
          <div className="mt-4 rounded-xl border border-white/10 bg-[#111114] focus-within:border-emerald-500/50 transition-colors">
            {/* Inline Cue Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5 bg-black/20 rounded-t-xl">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onMouseDown={captureSelection}
                  onClick={() => {
                    captureSelection();
                    setCueModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.09] hover:text-white transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
                  Tag media / link
                </button>
                <button
                  type="button"
                  onMouseDown={captureSelection}
                  onClick={() => {
                    captureSelection();
                    spliceTagAtCursor(
                      formatCueTag({
                        type: 'screen',
                        label: 'Screen Share',
                        pipCamera: true,
                      })
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.09] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Monitor className="h-3.5 w-3.5 text-amber-400" />
                  Tag screen share
                </button>
                <button
                  type="button"
                  onMouseDown={captureSelection}
                  onClick={() => {
                    captureSelection();
                    spliceTagAtCursor(formatCueTag({ type: 'camera' }));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.09] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5 text-emerald-400" />
                  Back to camera
                </button>
              </div>
              <span className="text-[11px] text-zinc-500 hidden sm:inline">
                Place cursor on a line to insert switch cue
              </span>
            </div>

            <textarea
              ref={textareaRef}
              value={activeScript.content}
              onChange={(e) => onUpdateScript({ content: e.target.value })}
              onClick={captureSelection}
              onKeyUp={captureSelection}
              placeholder="Paste or type your script here. Use the cue toolbar above to switch from your webcam to slides, graphics, videos, or screen share on any line..."
              aria-label="Script content"
              className="w-full min-h-[340px] lg:min-h-[410px] resize-y bg-transparent p-5 text-[16px] leading-[1.7] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
            />

            {/* Unboxed Metadata Footer inside editor */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] px-5 py-3 text-xs text-zinc-400">
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                <span className="text-zinc-200 font-medium">{words} words</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span>
                  {words > 0 ? `~${formatDuration(readSeconds)} read` : '0 sec read'}
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span>~{wpm} wpm at Speed {settings.speed}</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-zinc-300">
                  {parsedCues.length} {parsedCues.length === 1 ? 'cue' : 'cues'}
                </span>
              </div>
              <span className="text-zinc-500">Auto-saved locally</span>
            </div>
          </div>

          {/* Parsed Script Cue Timeline */}
          {parsedCues.length > 0 && (
            <div className="mt-4 rounded-xl border border-white/10 bg-[#111114] p-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                <h2 className="text-xs font-medium text-zinc-300">
                  Script switching cues ({parsedCues.length})
                </h2>
                <span className="text-[11px] text-zinc-500">
                  Fires when line crosses the green arrows
                </span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {parsedCues.map((cue) => (
                  <div
                    key={cue.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleFocusCue(cue)}
                      className="flex flex-1 items-center gap-2 text-left min-w-0 hover:text-white transition-colors"
                    >
                      <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                        Line {cue.lineIndex + 1}
                      </span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span
                        className={`font-mono font-medium shrink-0 ${
                          cue.type === 'camera'
                            ? 'text-emerald-400'
                            : cue.type === 'screen'
                              ? 'text-amber-400'
                              : 'text-emerald-300'
                        }`}
                      >
                        {cue.type === 'camera'
                          ? 'CAMERA'
                          : cue.type === 'screen'
                            ? 'SCREEN'
                            : cue.mediaKind.toUpperCase()}
                      </span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="truncate font-medium text-zinc-200">
                        {cue.label}
                      </span>
                      {cue.pipCamera && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className="text-zinc-400 shrink-0">Corner PiP</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCue(cue)}
                      className="text-zinc-500 hover:text-rose-400 transition-colors p-1 shrink-0"
                      aria-label={`Remove cue ${cue.label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pacing Guidance Note */}
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#111114] p-4">
            <Lightbulb
              className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-sm text-zinc-300 leading-relaxed">
              <span className="font-medium text-white">Start slower than you think.</span>{' '}
              Speed 5 or 6 feels slow when you test it silently, and completely natural once you are actually talking.
            </p>
          </div>
        </section>

        {/* Right Column: Live Camera Preview, Studio Tabs & Launch */}
        <aside
          aria-label="Studio preview and configuration"
          className="flex flex-col gap-5"
        >
          {/* Live Webcam + Alignment Preview */}
          <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
            <div className="flex items-center justify-between mb-3 gap-2">
              <span className="text-xs font-medium text-zinc-400 truncate">
                {settings.studioViewEnabled && cameraStatus === 'active'
                  ? 'Live studio camera preview'
                  : 'Webcam alignment preview'}
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                {storageSummary}
              </span>
            </div>

            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-white/10 bg-[#050507]">
              {/* Live camera canvas when studio camera is active */}
              {settings.studioViewEnabled && cameraStatus === 'active' && (
                <canvas
                  ref={previewCanvasRef}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}

              {/* Subtle top scrim over camera so green arrows and text stay crisp */}
              <div
                className={`absolute inset-0 pointer-events-none ${
                  settings.studioViewEnabled && cameraStatus === 'active'
                    ? 'bg-gradient-to-b from-black/75 via-black/45 to-black/25'
                    : ''
                }`}
              />

              {/* Webcam lens reference dot */}
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
                <span className="inline-block h-2 w-2 rounded-full border border-zinc-400 bg-zinc-900" />
                <span>Webcam</span>
              </div>

              {/* Scaled Green Arrows */}
              <GreenArrowsGuide
                eyeLinePercent={settings.eyeLinePercent}
                columnWidthPercent={settings.columnWidth}
                compact
                mirrorX={settings.mirrorX}
              />

              {/* Scaled Script Text */}
              <div
                className="relative z-10 mx-auto h-full overflow-hidden px-4 transition-all duration-150"
                style={{
                  width: `${settings.columnWidth}%`,
                  paddingTop: `calc(${settings.eyeLinePercent}% - 8px)`,
                  transform:
                    `${settings.mirrorX ? 'scaleX(-1)' : ''} ${
                      settings.mirrorY ? 'scaleY(-1)' : ''
                    }`.trim() || undefined,
                  textAlign: settings.textAlign,
                }}
              >
                <div
                  className="space-y-2 text-zinc-100 font-medium"
                  style={{
                    fontSize: `${Math.max(8, Math.round(settings.fontSize * 0.24))}px`,
                    lineHeight: settings.lineHeight,
                  }}
                >
                  {previewParagraphs.map((para, idx) => (
                    <p key={idx} className={idx === 0 ? 'text-white' : 'text-zinc-300'}>
                      {para}
                    </p>
                  ))}
                </div>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#050507]/90 to-transparent" />
            </div>
          </div>

          {/* 3-Tab Studio Configuration Panel */}
          <div className="rounded-xl border border-white/10 bg-[#111114] p-5 space-y-5">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
              {(
                [
                  { id: 'prompter', label: 'Prompter' },
                  { id: 'background', label: 'Background' },
                  { id: 'recording', label: 'Recording' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white/12 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'prompter' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-white">
                    Fine-tune
                  </h2>
                  <button
                    type="button"
                    onClick={onResetSettings}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>

                {/* Speed Control */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="speed-slider" className="text-zinc-300 font-medium">
                      Scroll speed
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ speed: Math.max(1, settings.speed - 1) })
                        }
                        className="flex h-6 w-6 items-center justify-center rounded border border-white/10 text-zinc-300 hover:bg-white/10 transition-colors"
                        aria-label="Decrease speed"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums text-emerald-400">
                        {settings.speed}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ speed: Math.min(20, settings.speed + 1) })
                        }
                        className="flex h-6 w-6 items-center justify-center rounded border border-white/10 text-zinc-300 hover:bg-white/10 transition-colors"
                        aria-label="Increase speed"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    id="speed-slider"
                    type="range"
                    min={1}
                    max={20}
                    step={1}
                    value={settings.speed}
                    onChange={(e) =>
                      onUpdateSettings({ speed: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                  <div className="flex justify-between text-[11px] text-zinc-500 font-mono tabular-nums">
                    <span>1 Slow</span>
                    <span className="text-zinc-400">5–6 Natural</span>
                    <span>20 Fast</span>
                  </div>
                </div>

                {/* Text Size */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="size-slider" className="text-zinc-300 font-medium">
                      Text size
                    </label>
                    <span className="font-mono text-sm tabular-nums text-zinc-200">
                      {settings.fontSize}px
                    </span>
                  </div>
                  <input
                    id="size-slider"
                    type="range"
                    min={24}
                    max={96}
                    step={2}
                    value={settings.fontSize}
                    onChange={(e) =>
                      onUpdateSettings({ fontSize: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* Column Width */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="width-slider" className="text-zinc-300 font-medium">
                      Width
                    </label>
                    <span className="font-mono text-sm tabular-nums text-zinc-200">
                      {settings.columnWidth}%
                    </span>
                  </div>
                  <input
                    id="width-slider"
                    type="range"
                    min={35}
                    max={100}
                    step={1}
                    value={settings.columnWidth}
                    onChange={(e) =>
                      onUpdateSettings({ columnWidth: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* Eye-Line Height */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="eyeline-slider" className="text-zinc-300 font-medium">
                      Arrow height
                    </label>
                    <span className="font-mono text-sm tabular-nums text-zinc-200">
                      {settings.eyeLinePercent}% from top
                    </span>
                  </div>
                  <input
                    id="eyeline-slider"
                    type="range"
                    min={14}
                    max={45}
                    step={1}
                    value={settings.eyeLinePercent}
                    onChange={(e) =>
                      onUpdateSettings({ eyeLinePercent: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* Alignment & Countdown */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-zinc-400">
                      Alignment
                    </span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
                      {(['left', 'center'] as const).map((align) => (
                        <button
                          key={align}
                          type="button"
                          onClick={() => onUpdateSettings({ textAlign: align })}
                          className={`py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                            settings.textAlign === align
                              ? 'bg-white/12 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {align}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-zinc-400">
                      Countdown
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
                      {[0, 3, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ countdownSeconds: sec })
                          }
                          className={`py-1.5 rounded-md text-xs font-mono tabular-nums font-medium transition-colors ${
                            settings.countdownSeconds === sec
                              ? 'bg-white/12 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Mirror Controls */}
                <div className="pt-1 space-y-2">
                  <span className="block text-xs font-medium text-zinc-400">
                    Teleprompter rig mirror
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ mirrorX: !settings.mirrorX })}
                      aria-pressed={settings.mirrorX}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.mirrorX
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5 shrink-0" />
                      Mirror
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ mirrorY: !settings.mirrorY })}
                      aria-pressed={settings.mirrorY}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        settings.mirrorY
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <FlipVertical2 className="h-3.5 w-3.5 shrink-0" />
                      Flip vertical
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'background' && (
              <BackgroundControlsPanel
                settings={settings}
                devices={cameraDevices}
                selectedDeviceId={selectedDeviceId}
                onSelectDeviceId={onSelectDeviceId}
                segmentationState={segmentationState}
                cameraStatus={cameraStatus}
                cameraError={cameraError}
                screenConnected={screenConnected}
                onConnectScreen={onConnectScreen}
                onDisconnectScreen={onDisconnectScreen}
                localAssets={localAssets}
                onAssetsChanged={onAssetsChanged}
                onUpdateSettings={onUpdateSettings}
              />
            )}

            {activeTab === 'recording' && (
              <RecordingStoragePanel
                settings={settings}
                pcTarget={pcTarget}
                pcFallbackNotice={pcFallbackNotice}
                onPickPcTarget={onPickPcTarget}
                driveUser={driveUser}
                driveNeedsAuth={driveNeedsAuth}
                driveSigningIn={driveSigningIn}
                driveFolders={driveFolders}
                driveFoldersLoading={driveFoldersLoading}
                driveError={driveError}
                onGoogleSignIn={onGoogleSignIn}
                onGoogleSignOut={onGoogleSignOut}
                onRefreshDriveFolders={onRefreshDriveFolders}
                onCreateDriveFolder={onCreateDriveFolder}
                recordingStatus={recordingStatus}
                onUpdateSettings={onUpdateSettings}
              />
            )}
          </div>

          {/* Primary Launch Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onStartPrompter}
              disabled={words === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 font-display text-base font-semibold text-zinc-950 hover:bg-emerald-400 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
            >
              <Play className="h-4 w-4 fill-current" />
              {settings.recordingMode !== 'off'
                ? 'Start & record take'
                : 'Start prompter'}
            </button>

            <button
              type="button"
              onClick={onFloatNearCamera}
              disabled={words === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111114] px-5 py-3 text-sm font-medium text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <PictureInPicture2 className="h-4 w-4 text-emerald-400" />
              Float near camera
            </button>
          </div>
        </aside>
      </div>

      {/* Cue Composer Modal */}
      <CueComposerModal
        isOpen={cueModalOpen}
        localAssets={localAssets}
        onAssetsChanged={onAssetsChanged}
        onClose={() => setCueModalOpen(false)}
        onInsertCue={({ label, source, pipCamera }) => {
          spliceTagAtCursor(
            formatCueTag({ type: 'media', label, source, pipCamera })
          );
        }}
      />
    </main>
  );
};

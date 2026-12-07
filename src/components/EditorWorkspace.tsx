import React from 'react';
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
} from 'lucide-react';
import { PrompterSettings, ScriptItem } from '../types/prompter';
import {
  countWords,
  estimateReadSeconds,
  estimateWpm,
  formatDuration,
} from '../utils/prompterMath';
import { GreenArrowsGuide } from './GreenArrowsGuide';

interface EditorWorkspaceProps {
  scripts: ScriptItem[];
  activeScript: ScriptItem;
  settings: PrompterSettings;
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
  const words = countWords(activeScript.content);
  const readSeconds = estimateReadSeconds(words, settings.speed);
  const wpm = estimateWpm(settings.speed);
  const previewParagraphs = activeScript.content.trim()
    ? activeScript.content.trim().split(/\n+/).slice(0, 6)
    : ['Paste your script on the left, then press Start prompter to read between the green arrows.'];

  return (
    <main className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] gap-8 items-start">
        {/* Left Column: Script Library & Editor */}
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

          {/* Main Script Textarea */}
          <div className="mt-4 rounded-xl border border-white/10 bg-[#111114] focus-within:border-emerald-500/50 transition-colors">
            <textarea
              value={activeScript.content}
              onChange={(e) => onUpdateScript({ content: e.target.value })}
              placeholder="Paste or type your script here. Leave blank lines between paragraphs for natural breathing pauses..."
              aria-label="Script content"
              className="w-full min-h-[380px] lg:min-h-[460px] resize-y bg-transparent p-5 text-[16px] leading-[1.7] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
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
              </div>
              <span className="text-zinc-500">Auto-saved locally</span>
            </div>
          </div>

          {/* Pacing Guidance Note */}
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#111114] p-4">
            <Lightbulb className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm text-zinc-300 leading-relaxed">
              <span className="font-medium text-white">Start slower than you think.</span> Speed 5 or 6 feels slow when you test it silently, and completely natural once you are actually talking.
            </p>
          </div>
        </section>

        {/* Right Column: Live Framing Preview & Fine-Tune Controls */}
        <aside aria-label="Prompter settings and preview" className="flex flex-col gap-5">
          {/* Live Framing Preview */}
          <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-zinc-400">
                Webcam alignment preview
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {settings.mirrorX ? 'Mirrored H' : 'Standard'}
                {settings.mirrorY ? ' · Flipped V' : ''}
              </span>
            </div>

            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-white/10 bg-[#050507]">
              {/* Webcam lens reference dot at top center */}
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                <span className="inline-block h-2 w-2 rounded-full border border-zinc-500 bg-zinc-900" />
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
                className="mx-auto h-full overflow-hidden px-4 transition-all duration-150"
                style={{
                  width: `${settings.columnWidth}%`,
                  paddingTop: `calc(${settings.eyeLinePercent}% - 8px)`,
                  transform: `${settings.mirrorX ? 'scaleX(-1)' : ''} ${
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
                    <p key={idx} className={idx === 0 ? 'text-white' : 'text-zinc-400'}>
                      {para}
                    </p>
                  ))}
                </div>
              </div>

              {/* Top & bottom gradient fade */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#050507] to-transparent" />
            </div>
          </div>

          {/* Fine-Tune Controls Panel */}
          <div className="rounded-xl border border-white/10 bg-[#111114] p-5 space-y-5">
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
                onChange={(e) => onUpdateSettings({ speed: Number(e.target.value) })}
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
                onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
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
                onChange={(e) => onUpdateSettings({ columnWidth: Number(e.target.value) })}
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
                <span className="block text-xs font-medium text-zinc-400">Alignment</span>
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
                <span className="block text-xs font-medium text-zinc-400">Countdown</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
                  {[0, 3, 5].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ countdownSeconds: sec })}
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

            {/* Mirror Controls for Teleprompter Rigs */}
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

          {/* Primary Launch Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onStartPrompter}
              disabled={words === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 font-display text-base font-semibold text-zinc-950 hover:bg-emerald-400 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
            >
              <Play className="h-4 w-4 fill-current" />
              Start prompter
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
    </main>
  );
};

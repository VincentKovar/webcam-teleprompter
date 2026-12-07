import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', action: 'Play or pause scrolling' },
  { key: '↑ / ↓', action: 'Increase or decrease speed while talking' },
  { key: '← / →', action: 'Nudge script backward or forward' },
  { key: 'C', action: 'Switch studio view immediately back to Camera' },
  { key: 'N / B', action: 'Jump to next or previous media cue' },
  { key: 'M', action: 'Toggle horizontal mirror for beam-splitter rigs' },
  { key: 'R', action: 'Restart from the top with 3, 2, 1 countdown' },
  { key: 'Esc', action: 'Exit prompter and return to script editor' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 id="shortcuts-title" className="font-display text-xl font-semibold text-white">
            Keyboard controls &amp; camera tips
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            aria-label="Close keyboard guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-white/[0.06]">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-sm text-zinc-300">{item.action}</span>
              <kbd className="font-mono text-xs font-medium text-zinc-200 bg-white/[0.06] border border-white/10 rounded-md px-2.5 py-1 whitespace-nowrap shrink-0">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-zinc-300 leading-relaxed">
          <p className="font-medium text-white mb-1">Natural eye contact &amp; cues</p>
          <p className="text-zinc-400">
            Narrow the column width to roughly 55–70% beneath your webcam. When a tagged line reaches the green arrows, your stage switches automatically—and pressing C returns to your camera anytime.
          </p>
        </div>
      </div>
    </div>
  );
};

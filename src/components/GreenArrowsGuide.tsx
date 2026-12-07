import React from 'react';

interface GreenArrowsGuideProps {
  eyeLinePercent: number;
  columnWidthPercent: number;
  compact?: boolean;
  mirrorX?: boolean;
}

export const GreenArrowsGuide: React.FC<GreenArrowsGuideProps> = ({
  eyeLinePercent,
  columnWidthPercent,
  compact = false,
  mirrorX = false,
}) => {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-20 -translate-y-1/2"
      style={{ top: `${eyeLinePercent}%` }}
      aria-hidden="true"
    >
      {/* Subtle active reading band */}
      <div
        className={`mx-auto relative flex items-center justify-between transition-all duration-150 ${
          compact ? 'px-2' : 'px-4 sm:px-6'
        }`}
        style={{
          width: compact ? '100%' : `min(${columnWidthPercent}%, 1160px)`,
          maxWidth: '100%',
        }}
      >
        {/* Translucent reading band highlight between arrows */}
        <div
          className={`absolute inset-x-8 rounded-md border-y border-emerald-500/20 bg-emerald-500/[0.045] ${
            compact ? 'h-12' : 'h-16 sm:h-20'
          }`}
        />

        {/* Left green arrow pointing right */}
        <div
          className={`relative z-10 flex items-center text-emerald-400 drop-shadow-[0_0_10px_rgba(34,197,94,0.45)] ${
            mirrorX ? '-scale-x-100' : ''
          }`}
        >
          <svg
            width={compact ? 18 : 26}
            height={compact ? 18 : 26}
            viewBox="0 0 24 24"
            fill="currentColor"
            className="shrink-0"
          >
            <path d="M5 4.5C5 3.65 5.98 3.17 6.66 3.68L18.66 11.18C19.29 11.58 19.29 12.42 18.66 12.82L6.66 20.32C5.98 20.83 5 20.35 5 19.5V4.5Z" />
          </svg>
        </div>

        {/* Right green arrow pointing left */}
        <div
          className={`relative z-10 flex items-center text-emerald-400 drop-shadow-[0_0_10px_rgba(34,197,94,0.45)] ${
            mirrorX ? '-scale-x-100' : ''
          }`}
        >
          <svg
            width={compact ? 18 : 26}
            height={compact ? 18 : 26}
            viewBox="0 0 24 24"
            fill="currentColor"
            className="shrink-0"
          >
            <path d="M19 4.5C19 3.65 18.02 3.17 17.34 3.68L5.34 11.18C4.71 11.58 4.71 12.42 5.34 12.82L17.34 20.32C18.02 20.83 19 20.35 19 19.5V4.5Z" />
          </svg>
        </div>
      </div>
    </div>
  );
};

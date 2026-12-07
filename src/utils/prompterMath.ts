import { PrompterSettings, ScriptItem } from '../types/prompter';

export const DEFAULT_SETTINGS: PrompterSettings = {
  speed: 6,
  fontSize: 48,
  columnWidth: 68,
  eyeLinePercent: 22,
  mirrorX: false,
  mirrorY: false,
  lineHeight: 1.45,
  countdownSeconds: 3,
  textAlign: 'left',
};

export const SAMPLE_SCRIPTS: ScriptItem[] = [
  {
    id: 'sample-welcome',
    title: 'Product Intro Demo',
    updatedAt: Date.now(),
    content: `Hey everyone, thanks for tuning in today.

When you record videos or hop on important calls, looking down at notes breaks your connection with the person watching.

With your script scrolling right beneath the webcam, your eyes stay locked on the lens from start to finish.

All you have to do is read the line resting between the green arrows.

Take a breath at the end of each sentence. Speed five or six feels slow when you test it silently, and completely natural once you start speaking out loud.

If you speed up or slow down mid-take, tap the up or down arrow keys to match your voice, or press Space whenever you want to pause and ad-lib.

Let's get into the main topic.`,
  },
  {
    id: 'sample-update',
    title: 'Weekly Team Update',
    updatedAt: Date.now() - 86400000,
    content: `Good morning team, here is a quick two-minute rundown of where we stand for Friday's release.

First, onboarding flow metrics are live and drop-off on step two fell by eighteen percent after simplifying the form.

Second, design polish on the mobile playback bar wraps up tomorrow afternoon, followed by final QA across Safari and Chrome.

One quick ask before we ship: please flag any copy changes in the release thread before four o'clock so we can lock the build tonight.

Thanks everyone, let's have a focused finish to the week.`,
  },
  {
    id: 'sample-pitch',
    title: '60-Second Keynote Opener',
    updatedAt: Date.now() - 172800000,
    content: `Three years ago, recording a clean studio update meant setting up lights, memorizing three pages of bullets, and doing twelve retakes.

Today, the best creators and founders sound effortless because their tools stay out of the way.

Notice where your focus goes when the script sits right under the camera lens: there is no eye darting, no stiff posture, and no lost train of thought.

Just clear delivery, steady pacing, and natural presence.`,
  },
];

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateWpm(speed: number): number {
  return 80 + speed * 10;
}

export function estimateReadSeconds(wordCount: number, speed: number): number {
  if (wordCount <= 0) return 0;
  const wpm = estimateWpm(speed);
  return Math.max(1, Math.round((wordCount / wpm) * 60));
}

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 sec';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) {
    return `${secs} sec`;
  }
  if (secs === 0) {
    return `${mins} min`;
  }
  return `${mins} min ${secs.toString().padStart(2, '0')} sec`;
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Computes scroll speed in pixels per second.
 * Calibrated so speed 5–6 feels natural (~130–140 WPM) and scales proportionally
 * with fontSize so larger text doesn't feel disproportionately slow.
 */
export function getScrollPxPerSecond(speed: number, fontSize: number): number {
  const clampedSpeed = Math.max(1, Math.min(20, speed));
  return clampedSpeed * 5.4 * (fontSize / 48);
}

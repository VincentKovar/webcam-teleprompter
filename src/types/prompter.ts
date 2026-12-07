export interface ScriptItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface PrompterSettings {
  speed: number; // 1 to 20 (default 6)
  fontSize: number; // 24 to 96 px (default 48)
  columnWidth: number; // 35 to 100 % (default 68)
  eyeLinePercent: number; // 14 to 45 % from top (default 22)
  mirrorX: boolean; // Horizontal mirror for beam-splitter glass rigs
  mirrorY: boolean; // Vertical flip for inverted rigs
  lineHeight: number; // 1.3 to 1.8 (default 1.45)
  countdownSeconds: number; // 0, 3, or 5 (default 3)
  textAlign: 'left' | 'center';
}

export type ViewMode = 'editor' | 'prompter' | 'camera-dock';

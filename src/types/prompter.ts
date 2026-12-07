export interface ScriptItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export type CueType = 'media' | 'screen' | 'camera';

export type MediaKind = 'image' | 'video' | 'pdf' | 'embed' | 'screen' | 'camera';

export interface ScriptCue {
  id: string;
  lineIndex: number;
  type: CueType;
  label: string;
  source: string;
  originalUrl: string;
  mediaKind: MediaKind;
  pipCamera: boolean;
  rawTag: string;
  startOffset: number;
  endOffset: number;
}

export interface LocalMediaAsset {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'video' | 'pdf';
  createdAt: number;
}

export type VirtualBackgroundMode =
  | 'none'
  | 'blur-light'
  | 'blur-strong'
  | 'preset'
  | 'custom'
  | 'chroma';

export interface VirtualBackgroundSettings {
  mode: VirtualBackgroundMode;
  presetId: string;
  customAssetId: string | null;
  chromaSensitivity: number; // 15 to 85
  edgeFeather: number; // 0 to 10
}

export type RecordingDestinationMode = 'off' | 'pc' | 'gdrive';

export interface DriveFolderTarget {
  id: string;
  name: string;
}

export interface RecordingStatus {
  state: 'idle' | 'recording' | 'saving' | 'saved' | 'error';
  progress: number;
  elapsedSeconds: number;
  message?: string;
  fileName?: string;
  driveWebViewLink?: string;
  downloadUrl?: string;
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
  studioViewEnabled: boolean;
  virtualBg: VirtualBackgroundSettings;
  recordingMode: RecordingDestinationMode;
  driveFolder: DriveFolderTarget | null;
}

export type ViewMode = 'editor' | 'prompter' | 'camera-dock';

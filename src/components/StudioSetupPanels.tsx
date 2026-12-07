import React, { useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  Monitor,
  Plus,
  RefreshCw,
  Upload,
  Check,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  DriveFolderTarget,
  LocalMediaAsset,
  PrompterSettings,
  RecordingStatus,
  VirtualBackgroundMode,
} from '../types/prompter';
import { STUDIO_BG_PRESETS } from '../utils/prompterMath';
import { saveMediaAsset } from '../utils/mediaVault';
import { PcSaveHandle } from '../utils/pcStorage';

interface BackgroundControlsPanelProps {
  settings: PrompterSettings;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDeviceId: (id: string) => void;
  segmentationState: 'idle' | 'loading' | 'ready' | 'unavailable';
  cameraStatus: string;
  cameraError: string | null;
  screenConnected: boolean;
  onConnectScreen: () => void;
  onDisconnectScreen: () => void;
  localAssets: LocalMediaAsset[];
  onAssetsChanged: () => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
}

export const BackgroundControlsPanel: React.FC<BackgroundControlsPanelProps> = ({
  settings,
  devices,
  selectedDeviceId,
  onSelectDeviceId,
  segmentationState,
  cameraStatus,
  cameraError,
  screenConnected,
  onConnectScreen,
  onDisconnectScreen,
  localAssets,
  onAssetsChanged,
  onUpdateSettings,
}) => {
  const [uploadingBg, setUploadingBg] = useState(false);

  const updateBg = (patch: Partial<PrompterSettings['virtualBg']>) => {
    onUpdateSettings({
      virtualBg: { ...settings.virtualBg, ...patch },
    });
  };

  const handleUploadCustomBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const saved = await saveMediaAsset(file);
      onAssetsChanged();
      updateBg({ mode: 'custom', customAssetId: saved.id });
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const imageAssets = localAssets.filter((a) => a.kind === 'image');

  const bgModes: Array<{ id: VirtualBackgroundMode; label: string }> = [
    { id: 'none', label: 'Original' },
    { id: 'blur-light', label: 'Soft blur' },
    { id: 'blur-strong', label: 'Strong blur' },
    { id: 'preset', label: 'Studio' },
    { id: 'custom', label: 'Custom' },
    { id: 'chroma', label: 'Green screen' },
  ];

  return (
    <div className="space-y-5">
      {/* Studio Camera Mode Toggle */}
      <div className="flex items-center justify-between">
        <div>
          <span className="block text-sm font-medium text-zinc-200">
            Live studio camera
          </span>
          <span className="block text-xs text-zinc-500">
            Switches automatically on tagged script lines
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.studioViewEnabled}
          onClick={() =>
            onUpdateSettings({ studioViewEnabled: !settings.studioViewEnabled })
          }
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
            settings.studioViewEnabled
              ? 'border-emerald-500/60 bg-emerald-500'
              : 'border-white/15 bg-white/10'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-zinc-950 shadow transition-transform ${
              settings.studioViewEnabled ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {/* Camera Device Selector */}
      {settings.studioViewEnabled && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="camera-select" className="text-xs font-medium text-zinc-400">
              Webcam source
            </label>
            <span className="text-[11px] font-mono text-zinc-500">
              {cameraStatus === 'active'
                ? 'Ready'
                : cameraStatus === 'starting'
                  ? 'Connecting...'
                  : cameraStatus}
            </span>
          </div>
          <select
            id="camera-select"
            value={selectedDeviceId}
            onChange={(e) => onSelectDeviceId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">Default webcam</option>
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
          {cameraError && (
            <p className="text-xs text-amber-400 leading-relaxed">{cameraError}</p>
          )}
        </div>
      )}

      {/* Virtual Background Modes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Virtual background
          </span>
          {segmentationState === 'loading' && (
            <span className="text-[11px] font-mono text-emerald-400">
              Loading background mask...
            </span>
          )}
          {segmentationState === 'unavailable' &&
            settings.virtualBg.mode !== 'none' &&
            settings.virtualBg.mode !== 'chroma' && (
              <span className="text-[11px] text-amber-400">
                Mask unavailable; try Green screen
              </span>
            )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {bgModes.map((m) => {
            const active = settings.virtualBg.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateBg({ mode: m.id })}
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Studio Preset Thumbnails */}
        {(settings.virtualBg.mode === 'preset' ||
          settings.virtualBg.mode === 'chroma') && (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {STUDIO_BG_PRESETS.map((preset) => {
              const selected = settings.virtualBg.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateBg({ presetId: preset.id })}
                  className={`group relative overflow-hidden rounded-lg border text-left transition-all ${
                    selected
                      ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <img
                    src={preset.imageUrl}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="h-14 w-full object-cover"
                  />
                  <span className="block truncate bg-black/75 px-1.5 py-1 text-[10px] font-medium text-zinc-200">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Custom Background Upload */}
        {settings.virtualBg.mode === 'custom' && (
          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 bg-black/30 px-3 py-2.5 text-xs font-medium text-zinc-300 hover:border-emerald-500/50 cursor-pointer transition-colors">
              <Upload className="h-3.5 w-3.5 text-emerald-400" />
              <span>{uploadingBg ? 'Saving image...' : 'Upload background image'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadCustomBg}
                className="sr-only"
              />
            </label>
            {imageAssets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {imageAssets.slice(0, 4).map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => updateBg({ customAssetId: img.id })}
                    className={`rounded-md border px-2 py-1 text-[11px] truncate max-w-[140px] ${
                      settings.virtualBg.customAssetId === img.id
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {img.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Edge Feather / Chroma Key Sensitivity */}
        {(settings.virtualBg.mode === 'blur-light' ||
          settings.virtualBg.mode === 'blur-strong' ||
          settings.virtualBg.mode === 'preset' ||
          settings.virtualBg.mode === 'custom') && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Edge feather</span>
              <span className="font-mono tabular-nums text-zinc-300">
                {settings.virtualBg.edgeFeather}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={settings.virtualBg.edgeFeather}
              onChange={(e) => updateBg({ edgeFeather: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        )}

        {settings.virtualBg.mode === 'chroma' && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Green-screen sensitivity</span>
              <span className="font-mono tabular-nums text-zinc-300">
                {settings.virtualBg.chromaSensitivity}
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={85}
              step={1}
              value={settings.virtualBg.chromaSensitivity}
              onChange={(e) =>
                updateBg({ chromaSensitivity: Number(e.target.value) })
              }
              className="studio-slider w-full"
            />
          </div>
        )}
      </div>

      {/* Screen Share Pre-Connect */}
      <div className="border-t border-white/[0.08] pt-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-xs font-medium text-zinc-300">
            Screen / window share
          </span>
          <span className="block text-[11px] text-zinc-500 truncate">
            {screenConnected
              ? 'Connected — ready for [[SCREEN]] cues'
              : 'Optional: pre-connect before starting'}
          </span>
        </div>
        {screenConnected ? (
          <button
            type="button"
            onClick={onDisconnectScreen}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
          >
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            onClick={onConnectScreen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] whitespace-nowrap shrink-0"
          >
            <Monitor className="h-3.5 w-3.5 text-emerald-400" />
            Connect
          </button>
        )}
      </div>
    </div>
  );
};

interface RecordingStoragePanelProps {
  settings: PrompterSettings;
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
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
}

export const RecordingStoragePanel: React.FC<RecordingStoragePanelProps> = ({
  settings,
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
  onUpdateSettings,
}) => {
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      await onCreateDriveFolder(newFolderName.trim());
      setNewFolderName('');
    } finally {
      setCreatingFolder(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="block text-sm font-medium text-zinc-200">
          Recording storage destination
        </span>
        <span className="block text-xs text-zinc-500 mt-0.5">
          Pre-select where finished studio takes are saved
        </span>
      </div>

      {/* Destination Mode Segmented Selector */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
        {(
          [
            { id: 'off', label: 'Preview only' },
            { id: 'pc', label: 'Save to PC' },
            { id: 'gdrive', label: 'Google Drive' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onUpdateSettings({ recordingMode: opt.id })}
            className={`py-2 px-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              settings.recordingMode === opt.id
                ? 'bg-white/12 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {settings.recordingMode === 'off' && (
        <div className="rounded-lg border border-white/[0.08] bg-black/25 p-3.5 text-xs text-zinc-400 leading-relaxed">
          Teleprompter and live camera switching run without recording video. Switch to <strong className="text-zinc-200">Save to PC</strong> or <strong className="text-zinc-200">Google Drive</strong> to capture your take.
        </div>
      )}

      {settings.recordingMode === 'pc' && (
        <div className="space-y-3 rounded-lg border border-white/10 bg-black/30 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-300 min-w-0">
              <HardDrive className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="truncate font-medium">
                {pcTarget ? pcTarget.label : 'Browser Downloads folder (default)'}
              </span>
            </div>
            <button
              type="button"
              onClick={onPickPcTarget}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Choose location
            </button>
          </div>
          {pcFallbackNotice && (
            <p className="text-[11px] text-zinc-400 leading-relaxed">{pcFallbackNotice}</p>
          )}
        </div>
      )}

      {settings.recordingMode === 'gdrive' && (
        <div className="space-y-3 rounded-lg border border-white/10 bg-black/30 p-3.5">
          {driveNeedsAuth || !driveUser ? (
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sign in with Google to browse your Drive folders and upload finished recordings directly.
              </p>
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={driveSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {driveSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-zinc-300 font-medium">
                  {driveUser.email || driveUser.displayName}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onRefreshDriveFolders}
                    className="text-zinc-400 hover:text-white transition-colors"
                    title="Refresh folders"
                    aria-label="Refresh Google Drive folders"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        driveFoldersLoading ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-white transition-colors"
                  >
                    <LogOut className="h-3 w-3" />
                    Sign out
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="drive-folder-select"
                  className="block text-[11px] font-medium text-zinc-400"
                >
                  Target Google Drive folder
                </label>
                <select
                  id="drive-folder-select"
                  value={settings.driveFolder?.id || ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (!id) {
                      onUpdateSettings({ driveFolder: null });
                    } else {
                      const found = driveFolders.find((f) => f.id === id);
                      if (found) onUpdateSettings({ driveFolder: found });
                    }
                  }}
                  className="w-full rounded-lg border border-white/12 bg-[#09090B] px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="">My Drive (root folder)</option>
                  {driveFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Create new Drive folder inline */}
              <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder name..."
                  className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#09090B] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingFolder || !newFolderName.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3 w-3" />
                  Create
                </button>
              </form>
            </div>
          )}

          {driveError && (
            <p className="text-xs text-rose-400 leading-relaxed">{driveError}</p>
          )}
        </div>
      )}

      {/* Last Recording Status Banner */}
      {(recordingStatus.state === 'saving' ||
        recordingStatus.state === 'saved' ||
        recordingStatus.state === 'error') && (
        <div className="rounded-lg border border-white/10 bg-black/40 p-3 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-medium ${
                recordingStatus.state === 'saved'
                  ? 'text-emerald-400'
                  : recordingStatus.state === 'error'
                    ? 'text-amber-400'
                    : 'text-zinc-200'
              }`}
            >
              {recordingStatus.message ||
                (recordingStatus.state === 'saving' ? 'Saving...' : 'Saved')}
            </span>
            {recordingStatus.state === 'saving' && (
              <span className="font-mono tabular-nums text-emerald-400">
                {recordingStatus.progress}%
              </span>
            )}
            {recordingStatus.state === 'saved' && (
              <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            )}
          </div>

          {recordingStatus.state === 'saving' && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${recordingStatus.progress}%` }}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {recordingStatus.driveWebViewLink && (
              <a
                href={recordingStatus.driveWebViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
              >
                <ExternalLink className="h-3 w-3" />
                Open in Google Drive
              </a>
            )}
            {recordingStatus.downloadUrl && recordingStatus.fileName && (
              <a
                href={recordingStatus.downloadUrl}
                download={recordingStatus.fileName}
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white font-medium"
              >
                Download {recordingStatus.fileName}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

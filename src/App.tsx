import { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { PictureInPicture2, Play, ArrowLeft } from 'lucide-react';
import {
  DriveFolderTarget,
  LocalMediaAsset,
  PrompterSettings,
  ScriptItem,
  ViewMode,
} from './types/prompter';
import { DEFAULT_SETTINGS, SAMPLE_SCRIPTS, countWords } from './utils/prompterMath';
import { useLocalStorage } from './hooks/useLocalStorage';
import { listMediaAssets } from './utils/mediaVault';
import { PcSaveHandle, pickPcSaveTarget } from './utils/pcStorage';
import {
  createDriveFolder,
  getDriveAccessToken,
  initDriveAuth,
  listDriveFolders,
  signInWithGoogleForDrive,
  signOutGoogleDrive,
} from './services/googleDrive';
import { useVirtualBackgroundCamera } from './hooks/useVirtualBackgroundCamera';
import { ActiveStudioSource, useStudioRecorder } from './hooks/useStudioRecorder';
import { EditorWorkspace } from './components/EditorWorkspace';
import { PrompterStage } from './components/PrompterStage';
import { ShortcutsModal } from './components/ShortcutsModal';

interface DocumentPictureInPictureAPI {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureAPI;
  }
}

export default function App() {
  const [scripts, setScripts] = useLocalStorage<ScriptItem[]>(
    'teleprompter_scripts_v1',
    SAMPLE_SCRIPTS
  );
  const [activeScriptId, setActiveScriptId] = useLocalStorage<string>(
    'teleprompter_active_script_v1',
    SAMPLE_SCRIPTS[0].id
  );
  const [rawSettings, setSettings] = useLocalStorage<PrompterSettings>(
    'teleprompter_settings_v1',
    DEFAULT_SETTINGS
  );

  // Merge stored settings with DEFAULT_SETTINGS so newly added fields always exist
  const settings: PrompterSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    virtualBg: {
      ...DEFAULT_SETTINGS.virtualBg,
      ...(rawSettings?.virtualBg || {}),
    },
  };

  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipNotice, setPipNotice] = useState<string | null>(null);

  // Local media vault (IndexedDB)
  const [localAssets, setLocalAssets] = useState<LocalMediaAsset[]>([]);

  // Webcam + Virtual Background
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const cameraEnabled =
    settings.studioViewEnabled && !(pipWindow && !pipWindow.closed);

  const {
    outputCanvasRef: cameraCanvasRef,
    cameraStatus,
    devices: cameraDevices,
    segmentationState,
    errorMessage: cameraError,
  } = useVirtualBackgroundCamera({
    enabled: cameraEnabled,
    deviceId: selectedDeviceId || undefined,
    virtualBg: settings.virtualBg,
    mirrorCamera: true,
  });

  // Screen Share Stream
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaImageRef = useRef<HTMLImageElement | null>(null);

  // Active Switcher Source
  const [activeSource, setActiveSource] = useState<ActiveStudioSource>({
    type: 'camera',
    cue: null,
    resolvedUrl: null,
  });

  // PC Storage Handle
  const [pcTarget, setPcTarget] = useState<PcSaveHandle | null>(null);
  const [pcFallbackNotice, setPcFallbackNotice] = useState<string | null>(null);

  // Google Drive Auth & Folders
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveNeedsAuth, setDriveNeedsAuth] = useState<boolean>(true);
  const [driveSigningIn, setDriveSigningIn] = useState<boolean>(false);
  const [driveFolders, setDriveFolders] = useState<DriveFolderTarget[]>([]);
  const [driveFoldersLoading, setDriveFoldersLoading] = useState<boolean>(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const activeScript =
    scripts.find((s) => s.id === activeScriptId) || scripts[0] || SAMPLE_SCRIPTS[0];

  const refreshLocalAssets = useCallback(async () => {
    const items = await listMediaAssets();
    setLocalAssets(items);
  }, []);

  useEffect(() => {
    refreshLocalAssets();
  }, [refreshLocalAssets]);

  const loadDriveFolders = useCallback(async (token: string) => {
    setDriveFoldersLoading(true);
    setDriveError(null);
    try {
      const folders = await listDriveFolders(token);
      setDriveFolders(folders);
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Unable to load Google Drive folders.'
      );
    } finally {
      setDriveFoldersLoading(false);
    }
  }, []);

  useEffect(() => {
    return initDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveNeedsAuth(false);
        if (token) {
          loadDriveFolders(token);
        }
      },
      () => {
        setDriveUser(null);
        setDriveNeedsAuth(true);
        setDriveFolders([]);
      }
    );
  }, [loadDriveFolders]);

  const handleGoogleSignIn = useCallback(async () => {
    setDriveSigningIn(true);
    setDriveError(null);
    try {
      const result = await signInWithGoogleForDrive();
      setDriveUser(result.user);
      setDriveNeedsAuth(false);
      await loadDriveFolders(result.accessToken);
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Google sign-in could not be completed.'
      );
    } finally {
      setDriveSigningIn(false);
    }
  }, [loadDriveFolders]);

  const handleGoogleSignOut = useCallback(async () => {
    await signOutGoogleDrive();
    setDriveUser(null);
    setDriveNeedsAuth(true);
    setDriveFolders([]);
  }, []);

  const handleRefreshDriveFolders = useCallback(async () => {
    const token = getDriveAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    await loadDriveFolders(token);
  }, [loadDriveFolders]);

  const handleCreateDriveFolder = useCallback(async (name: string) => {
    const token = getDriveAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    setDriveError(null);
    try {
      const created = await createDriveFolder(token, name);
      setDriveFolders((prev) => [created, ...prev]);
      setSettings((prev) => ({
        ...DEFAULT_SETTINGS,
        ...prev,
        driveFolder: created,
      }));
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Could not create Google Drive folder.'
      );
    }
  }, [setSettings]);

  const handlePickPcTarget = useCallback(async () => {
    const safeName = `${(activeScript.title || 'teleprompter')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.webm`;
    const result = await pickPcSaveTarget(safeName);
    if (result.target) {
      setPcTarget(result.target);
      setPcFallbackNotice(null);
    } else if (result.fallbackNotice) {
      setPcFallbackNotice(result.fallbackNotice);
    }
  }, [activeScript.title]);

  const handleConnectScreen = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const [track] = stream.getVideoTracks();
      if (track) {
        track.addEventListener('ended', () => setScreenStream(null), { once: true });
      }
      setScreenStream(stream);
    } catch {
      // User cancelled screen picker
    }
  }, []);

  const handleDisconnectScreen = useCallback(() => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
    }
  }, [screenStream]);

  // Composite Studio Recorder
  const { recordingStatus, startRecording, stopRecording } = useStudioRecorder({
    recordingMode: settings.recordingMode,
    pcSaveHandle: pcTarget,
    driveFolder: settings.driveFolder,
    scriptTitle: activeScript.title,
    cameraCanvasRef,
    screenVideoRef,
    mediaVideoRef,
    mediaImageRef,
    activeSource,
  });

  const handleUpdateScript = useCallback(
    (patch: Partial<Pick<ScriptItem, 'title' | 'content'>>) => {
      setScripts((prev) =>
        prev.map((item) =>
          item.id === activeScript.id
            ? { ...item, ...patch, updatedAt: Date.now() }
            : item
        )
      );
    },
    [activeScript.id, setScripts]
  );

  const handleCreateScript = useCallback(() => {
    const newId = `script-${Date.now()}`;
    const newScript: ScriptItem = {
      id: newId,
      title: `Script ${scripts.length + 1}`,
      content: '',
      updatedAt: Date.now(),
    };
    setScripts((prev) => [newScript, ...prev]);
    setActiveScriptId(newId);
  }, [scripts.length, setScripts, setActiveScriptId]);

  const handleDeleteScript = useCallback(
    (id: string) => {
      setScripts((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((item) => item.id !== id);
        if (activeScriptId === id && remaining.length > 0) {
          setActiveScriptId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeScriptId, setActiveScriptId, setScripts]
  );

  const handleLoadSample = useCallback(() => {
    const sample = SAMPLE_SCRIPTS[0];
    handleUpdateScript({
      title: activeScript.title.trim() ? activeScript.title : sample.title,
      content: sample.content,
    });
  }, [activeScript.title, handleUpdateScript]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<PrompterSettings>) => {
      setSettings((prev) => ({ ...DEFAULT_SETTINGS, ...prev, ...patch }));
    },
    [setSettings]
  );

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, [setSettings]);

  const closePipWindow = useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
  }, [pipWindow]);

  const handleFloatNearCamera = useCallback(async () => {
    if (countWords(activeScript.content) === 0) return;

    if (pipWindow && !pipWindow.closed) {
      pipWindow.focus();
      return;
    }

    const docPiP = window.documentPictureInPicture;
    if (docPiP) {
      try {
        const win = await docPiP.requestWindow({
          width: 720,
          height: 220,
        });

        Array.from(document.styleSheets).forEach((sheet) => {
          try {
            if (sheet.href) {
              const link = win.document.createElement('link');
              link.rel = 'stylesheet';
              link.href = sheet.href;
              win.document.head.appendChild(link);
            } else if (sheet.cssRules) {
              const style = win.document.createElement('style');
              style.textContent = Array.from(sheet.cssRules)
                .map((rule) => rule.cssText)
                .join('\n');
              win.document.head.appendChild(style);
            }
          } catch {
            // Cross-origin stylesheet access fallback
          }
        });

        win.document.title = 'Teleprompter — Camera Window';
        win.document.documentElement.className = 'dark';
        win.document.body.className =
          'bg-[#09090B] text-[#F4F4F5] m-0 overflow-hidden select-none';

        win.addEventListener(
          'pagehide',
          () => {
            setPipWindow(null);
          },
          { once: true }
        );

        setPipNotice(null);
        setPipWindow(win);
        setViewMode('editor');
        return;
      } catch {
        setPipNotice(
          'Pinned to top edge under webcam (open in a standalone Chrome/Edge window for OS-wide always-on-top).'
        );
      }
    } else {
      setPipNotice(
        'Pinned to top edge under webcam (OS always-on-top window requires Chrome or Edge desktop).'
      );
    }

    setViewMode('camera-dock');
  }, [activeScript.content, pipWindow]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
    };
  }, [pipWindow]);

  const hasText = countWords(activeScript.content) > 0;

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex flex-col">
      {/* Hidden backing canvas for live processed camera output */}
      <canvas ref={cameraCanvasRef} className="hidden" aria-hidden="true" />

      {/* Three-Zone Top Bar Contract */}
      <header className="border-b border-white/10 bg-[#09090B]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setViewMode('editor');
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Teleprompter
          </a>

          <nav
            aria-label="Primary actions"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
          >
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'editor' ? 'text-white' : ''
              }`}
            >
              Script editor
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Load sample
            </button>
            <button
              type="button"
              onClick={handleFloatNearCamera}
              disabled={!hasText}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Float near camera
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Keyboard guide
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                closePipWindow();
                setViewMode('prompter');
              }}
              disabled={!hasText}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {settings.recordingMode !== 'off' ? 'Start & record' : 'Start prompter'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace or Active Floating PiP Status */}
      {pipWindow && !pipWindow.closed ? (
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111114] p-7 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <PictureInPicture2 className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold text-white">
              Floating near your camera
            </h1>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              Drag the floating window to the top center of your screen right beneath your webcam. It stays on top while you record.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  closePipWindow();
                  setViewMode('editor');
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Return to editor
              </button>
              <button
                type="button"
                onClick={() => {
                  closePipWindow();
                  setViewMode('prompter');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
              >
                <Play className="h-4 w-4 fill-current" />
                Open full stage
              </button>
            </div>
          </div>
        </main>
      ) : (
        <EditorWorkspace
          scripts={scripts}
          activeScript={activeScript}
          settings={settings}
          localAssets={localAssets}
          onAssetsChanged={refreshLocalAssets}
          cameraCanvasRef={cameraCanvasRef}
          cameraStatus={cameraStatus}
          cameraDevices={cameraDevices}
          selectedDeviceId={selectedDeviceId}
          onSelectDeviceId={setSelectedDeviceId}
          segmentationState={segmentationState}
          cameraError={cameraError}
          screenConnected={Boolean(screenStream)}
          onConnectScreen={handleConnectScreen}
          onDisconnectScreen={handleDisconnectScreen}
          pcTarget={pcTarget}
          pcFallbackNotice={pcFallbackNotice}
          onPickPcTarget={handlePickPcTarget}
          driveUser={driveUser}
          driveNeedsAuth={driveNeedsAuth}
          driveSigningIn={driveSigningIn}
          driveFolders={driveFolders}
          driveFoldersLoading={driveFoldersLoading}
          driveError={driveError}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onRefreshDriveFolders={handleRefreshDriveFolders}
          onCreateDriveFolder={handleCreateDriveFolder}
          recordingStatus={recordingStatus}
          onSelectScript={setActiveScriptId}
          onCreateScript={handleCreateScript}
          onDeleteScript={handleDeleteScript}
          onUpdateScript={handleUpdateScript}
          onLoadSample={handleLoadSample}
          onUpdateSettings={handleUpdateSettings}
          onResetSettings={handleResetSettings}
          onStartPrompter={() => setViewMode('prompter')}
          onFloatNearCamera={handleFloatNearCamera}
        />
      )}

      {/* Full Studio Prompter or In-Browser Top-Edge Camera Dock */}
      {(viewMode === 'prompter' || viewMode === 'camera-dock') && (
        <PrompterStage
          scriptTitle={activeScript.title}
          scriptContent={activeScript.content}
          settings={settings}
          localAssets={localAssets}
          cameraCanvasRef={cameraCanvasRef}
          cameraStatus={cameraStatus}
          screenStream={screenStream}
          onConnectScreen={handleConnectScreen}
          activeSource={activeSource}
          onChangeActiveSource={setActiveSource}
          mediaVideoRef={mediaVideoRef}
          mediaImageRef={mediaImageRef}
          screenVideoRef={screenVideoRef}
          recordingStatus={recordingStatus}
          onStartRecording={startRecording}
          onStopRecording={stopRecording}
          compact={viewMode === 'camera-dock'}
          pipNotice={pipNotice}
          onUpdateSettings={handleUpdateSettings}
          onExit={() => setViewMode('editor')}
          onToggleCameraDock={() => {
            if (viewMode === 'camera-dock') {
              setViewMode('prompter');
            } else {
              handleFloatNearCamera();
            }
          }}
        />
      )}

      {/* Document Picture-in-Picture Floating Window Portal */}
      {pipWindow &&
        !pipWindow.closed &&
        createPortal(
          <PrompterStage
            scriptTitle={activeScript.title}
            scriptContent={activeScript.content}
            settings={settings}
            localAssets={localAssets}
            cameraCanvasRef={cameraCanvasRef}
            cameraStatus={cameraStatus}
            screenStream={screenStream}
            onConnectScreen={handleConnectScreen}
            activeSource={activeSource}
            onChangeActiveSource={setActiveSource}
            mediaVideoRef={mediaVideoRef}
            mediaImageRef={mediaImageRef}
            screenVideoRef={screenVideoRef}
            recordingStatus={recordingStatus}
            onStartRecording={startRecording}
            onStopRecording={stopRecording}
            compact
            isPiPWindow
            targetWindow={pipWindow}
            onUpdateSettings={handleUpdateSettings}
            onExit={closePipWindow}
            onToggleCameraDock={closePipWindow}
          />,
          pipWindow.document.body
        )}

      {/* Keyboard Controls Modal */}
      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}

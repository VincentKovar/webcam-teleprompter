import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DriveFolderTarget,
  RecordingDestinationMode,
  RecordingStatus,
  ScriptCue,
} from '../types/prompter';
import { PcSaveHandle, saveRecordingToPc } from '../utils/pcStorage';
import { getDriveAccessToken, uploadRecordingToDrive } from '../services/googleDrive';

export interface ActiveStudioSource {
  type: 'camera' | 'media' | 'screen';
  cue: ScriptCue | null;
  resolvedUrl: string | null;
}

interface UseStudioRecorderOptions {
  recordingMode: RecordingDestinationMode;
  pcSaveHandle: PcSaveHandle | null;
  driveFolder: DriveFolderTarget | null;
  scriptTitle: string;
  cameraCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  screenVideoRef: React.RefObject<HTMLVideoElement | null>;
  mediaVideoRef: React.RefObject<HTMLVideoElement | null>;
  mediaImageRef: React.RefObject<HTMLImageElement | null>;
  activeSource: ActiveStudioSource;
}

export function useStudioRecorder({
  recordingMode,
  pcSaveHandle,
  driveFolder,
  scriptTitle,
  cameraCanvasRef,
  screenVideoRef,
  mediaVideoRef,
  mediaImageRef,
  activeSource,
}: UseStudioRecorderOptions) {
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeSourceRef = useRef<ActiveStudioSource>(activeSource);
  const drawRafRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);

  const [status, setStatus] = useState<RecordingStatus>({
    state: 'idle',
    progress: 0,
    elapsedSeconds: 0,
  });

  useEffect(() => {
    activeSourceRef.current = activeSource;
  }, [activeSource]);

  const drawCompositeFrame = useCallback(() => {
    const canvas = compositeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const src = activeSourceRef.current;

    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, W, H);

    const drawContain = (
      el: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
      natW: number,
      natH: number
    ) => {
      if (!natW || !natH) return;
      const scale = Math.min(W / natW, H / natH);
      const dw = natW * scale;
      const dh = natH * scale;
      ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh);
    };

    const drawCover = (
      el: HTMLVideoElement | HTMLCanvasElement,
      natW: number,
      natH: number
    ) => {
      if (!natW || !natH) return;
      const scale = Math.max(W / natW, H / natH);
      const dw = natW * scale;
      const dh = natH * scale;
      ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh);
    };

    const drawCornerPiP = () => {
      const cam = cameraCanvasRef.current;
      if (!cam || cam.width === 0) return;
      const pipW = 280;
      const pipH = 158;
      const pad = 28;
      const x = W - pipW - pad;
      const y = H - pipH - pad;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, pipW, pipH, 12);
      ctx.clip();
      ctx.drawImage(cam, x, y, pipW, pipH);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, pipW, pipH, 12);
      ctx.stroke();
    };

    if (src.type === 'camera') {
      const cam = cameraCanvasRef.current;
      if (cam && cam.width > 0) {
        drawCover(cam, cam.width, cam.height);
      }
    } else if (src.type === 'screen') {
      const scr = screenVideoRef.current;
      if (scr && scr.readyState >= 2) {
        drawContain(scr, scr.videoWidth, scr.videoHeight);
      }
      if (src.cue?.pipCamera) {
        drawCornerPiP();
      }
    } else if (src.type === 'media' && src.cue) {
      if (src.cue.mediaKind === 'image') {
        const img = mediaImageRef.current;
        if (img && img.complete && img.naturalWidth > 0) {
          drawContain(img, img.naturalWidth, img.naturalHeight);
        }
      } else if (src.cue.mediaKind === 'video') {
        const vid = mediaVideoRef.current;
        if (vid && vid.readyState >= 2) {
          drawContain(vid, vid.videoWidth, vid.videoHeight);
        }
      } else {
        // Branded presentation card for external embeds / PDFs in composite output
        ctx.fillStyle = '#0D0E12';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(48, 48, W - 96, H - 96);
        ctx.fillStyle = '#22C55E';
        ctx.font = '600 22px Outfit, sans-serif';
        ctx.fillText(src.cue.mediaKind.toUpperCase(), 90, 120);
        ctx.fillStyle = '#FAFAFA';
        ctx.font = '600 44px Outfit, sans-serif';
        ctx.fillText(src.cue.label, 90, 185);
        ctx.fillStyle = '#A1A1AA';
        ctx.font = '400 20px JetBrains Mono, monospace';
        ctx.fillText((src.cue.originalUrl || '').slice(0, 68), 90, 232);
      }

      if (src.cue.pipCamera) {
        drawCornerPiP();
      }
    }
  }, [cameraCanvasRef, screenVideoRef, mediaVideoRef, mediaImageRef]);

  const persistFinishedBlob = useCallback(
    async (blob: Blob) => {
      const safeSlug = (scriptTitle || 'recording')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const fileName = `${safeSlug || 'teleprompter'}-${stamp}.${ext}`;

      if (recordingMode === 'gdrive') {
        const token = getDriveAccessToken();
        if (!token) {
          // Fallback download so the creator never loses a recorded take
          const fallback = await saveRecordingToPc(blob, fileName, null);
          setStatus({
            state: 'error',
            progress: 0,
            elapsedSeconds: 0,
            message:
              'Google Drive session expired. Downloaded recording to your PC instead so nothing was lost.',
            fileName: fallback.savedName,
            downloadUrl: fallback.downloadUrl,
          });
          return;
        }

        try {
          setStatus((prev) => ({
            ...prev,
            state: 'saving',
            progress: 5,
            message: `Uploading to Google Drive${
              driveFolder ? ` (${driveFolder.name})` : ''
            }...`,
          }));
          const uploaded = await uploadRecordingToDrive(
            token,
            blob,
            fileName,
            driveFolder?.id || null,
            (pct) =>
              setStatus((prev) => ({
                ...prev,
                state: 'saving',
                progress: pct,
              }))
          );
          setStatus({
            state: 'saved',
            progress: 100,
            elapsedSeconds: 0,
            fileName: uploaded.name || fileName,
            driveWebViewLink: uploaded.webViewLink,
            message: `Saved to Google Drive${
              driveFolder ? ` / ${driveFolder.name}` : ''
            }`,
          });
        } catch (err) {
          const fallback = await saveRecordingToPc(blob, fileName, null);
          setStatus({
            state: 'error',
            progress: 0,
            elapsedSeconds: 0,
            fileName: fallback.savedName,
            downloadUrl: fallback.downloadUrl,
            message: `${
              err instanceof Error ? err.message : 'Drive upload failed'
            }. Downloaded copy to PC.`,
          });
        }
        return;
      }

      // PC destination
      try {
        setStatus((prev) => ({
          ...prev,
          state: 'saving',
          progress: 60,
          message: 'Writing recording file...',
        }));
        const saved = await saveRecordingToPc(blob, fileName, pcSaveHandle);
        setStatus({
          state: 'saved',
          progress: 100,
          elapsedSeconds: 0,
          fileName: saved.savedName,
          downloadUrl: saved.downloadUrl,
          message: `Saved ${saved.savedName}`,
        });
      } catch {
        setStatus({
          state: 'error',
          progress: 0,
          elapsedSeconds: 0,
          message: 'Could not save recording to disk.',
        });
      }
    },
    [recordingMode, scriptTitle, driveFolder, pcSaveHandle]
  );

  const startRecording = useCallback(async () => {
    if (recordingMode === 'off') return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') return;

    if (!compositeCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      compositeCanvasRef.current = c;
    }

    const canvasStream = compositeCanvasRef.current.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      micStreamRef.current = mic;
      mic.getAudioTracks().forEach((t) => tracks.push(t));
    } catch {
      // Proceed video-only if microphone permission isn't available
    }

    const combined = new MediaStream(tracks);
    const preferredTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const mimeType =
      preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

    chunksRef.current = [];
    const recorder = mimeType
      ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_000_000 })
      : new MediaRecorder(combined);

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      cancelAnimationFrame(drawRafRef.current);
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }

      const blob = new Blob(chunksRef.current, {
        type: recorder.mimeType || 'video/webm',
      });
      chunksRef.current = [];
      if (blob.size > 0) {
        persistFinishedBlob(blob);
      } else {
        setStatus({ state: 'idle', progress: 0, elapsedSeconds: 0 });
      }
    };

    const loop = () => {
      drawCompositeFrame();
      drawRafRef.current = requestAnimationFrame(loop);
    };
    drawRafRef.current = requestAnimationFrame(loop);

    recorder.start(1000);
    mediaRecorderRef.current = recorder;

    setStatus({
      state: 'recording',
      progress: 0,
      elapsedSeconds: 0,
    });
    timerIntervalRef.current = window.setInterval(() => {
      setStatus((prev) =>
        prev.state === 'recording'
          ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }
          : prev
      );
    }, 1000);
  }, [recordingMode, drawCompositeFrame, persistFinishedBlob]);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }, []);

  const resetStatus = useCallback(() => {
    setStatus({ state: 'idle', progress: 0, elapsedSeconds: 0 });
  }, []);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(drawRafRef.current);
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return {
    recordingStatus: status,
    startRecording,
    stopRecording,
    resetRecordingStatus: resetStatus,
  };
}

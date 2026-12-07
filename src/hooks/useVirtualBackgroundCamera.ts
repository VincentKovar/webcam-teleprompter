import { useEffect, useRef, useState, useCallback } from 'react';
import { VirtualBackgroundSettings } from '../types/prompter';
import { STUDIO_BG_PRESETS } from '../utils/prompterMath';
import { getAssetObjectUrl } from '../utils/mediaVault';

export type CameraConnectionStatus = 'idle' | 'starting' | 'active' | 'denied' | 'unavailable';

interface UseVirtualBackgroundCameraOptions {
  enabled: boolean;
  deviceId?: string;
  virtualBg: VirtualBackgroundSettings;
  mirrorCamera?: boolean;
}

export function useVirtualBackgroundCamera({
  enabled,
  deviceId,
  virtualBg,
  mirrorCamera = true,
}: UseVirtualBackgroundCameraOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const segmenterRef = useRef<{
    segmentForVideo: (
      video: HTMLVideoElement,
      timestamp: number
    ) => { confidenceMasks?: Array<{ getAsFloat32Array: () => Float32Array; width: number; height: number; close?: () => void }>; close?: () => void };
    close?: () => void;
  } | null>(null);
  const segmenterLoadingRef = useRef<boolean>(false);

  const [cameraStatus, setCameraStatus] = useState<CameraConnectionStatus>('idle');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [segmentationState, setSegmentationState] = useState<
    'idle' | 'loading' | 'ready' | 'unavailable'
  >('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load background image whenever preset or customAssetId changes
  useEffect(() => {
    let cancelled = false;
    const loadBg = async () => {
      let src: string | null = null;
      if (virtualBg.mode === 'preset' || virtualBg.mode === 'chroma') {
        const preset =
          STUDIO_BG_PRESETS.find((p) => p.id === virtualBg.presetId) ||
          STUDIO_BG_PRESETS[0];
        src = preset?.imageUrl || null;
      }
      if (virtualBg.mode === 'custom' && virtualBg.customAssetId) {
        src = await getAssetObjectUrl(virtualBg.customAssetId);
      }

      if (!src) {
        bgImageRef.current = null;
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) {
          bgImageRef.current = img;
        }
      };
      img.onerror = () => {
        if (!cancelled) {
          bgImageRef.current = null;
        }
      };
      img.src = src;
    };

    loadBg();
    return () => {
      cancelled = true;
    };
  }, [virtualBg.mode, virtualBg.presetId, virtualBg.customAssetId]);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === 'videoinput'));
    } catch {
      // Ignore enumerate failure
    }
  }, []);

  // Acquire webcam stream when enabled
  useEffect(() => {
    if (!enabled) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraStatus('idle');
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('unavailable');
        setErrorMessage('Camera capture is not supported in this browser.');
        return;
      }

      setCameraStatus('starting');
      setErrorMessage(null);

      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }

        const constraints: MediaStreamConstraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (!videoRef.current) {
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.autoplay = true;
          videoRef.current = v;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);

        setCameraStatus('active');
        refreshDevices();
      } catch (err) {
        if (cancelled) return;
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setErrorMessage('Camera permission was denied. Allow camera access in your browser bar.');
        } else if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
          setCameraStatus('unavailable');
          setErrorMessage('No webcam detected. Connect a camera or continue in preview mode.');
        } else {
          setCameraStatus('unavailable');
          setErrorMessage('Could not start webcam stream.');
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [enabled, deviceId, refreshDevices]);

  // Lazy-load MediaPipe ImageSegmenter only when a segmentation mode is active
  useEffect(() => {
    const needsSegmentation =
      enabled &&
      cameraStatus === 'active' &&
      (virtualBg.mode === 'blur-light' ||
        virtualBg.mode === 'blur-strong' ||
        virtualBg.mode === 'preset' ||
        virtualBg.mode === 'custom');

    if (!needsSegmentation || segmenterRef.current || segmenterLoadingRef.current) {
      return;
    }

    let cancelled = false;
    segmenterLoadingRef.current = true;
    setSegmentationState('loading');

    const loadSegmenter = async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe-wasm');
        const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });

        if (cancelled) {
          segmenter.close();
          return;
        }
        segmenterRef.current = segmenter as unknown as typeof segmenterRef.current;
        setSegmentationState('ready');
      } catch {
        // Retry with CPU delegate if GPU WebGL context fails
        try {
          const vision = await import('@mediapipe/tasks-vision');
          const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe-wasm');
          const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
          if (cancelled) {
            segmenter.close();
            return;
          }
          segmenterRef.current = segmenter as unknown as typeof segmenterRef.current;
          setSegmentationState('ready');
        } catch {
          if (!cancelled) {
            setSegmentationState('unavailable');
          }
        }
      } finally {
        segmenterLoadingRef.current = false;
      }
    };

    loadSegmenter();

    return () => {
      cancelled = true;
    };
  }, [enabled, cameraStatus, virtualBg.mode]);

  // Real-time compositing loop onto outputCanvasRef
  useEffect(() => {
    if (!enabled || cameraStatus !== 'active') return;

    let rafId = 0;
    let lastVideoTime = -1;

    const renderFrame = () => {
      const video = videoRef.current;
      const outCanvas = outputCanvasRef.current;
      if (!video || !outCanvas || video.readyState < 2) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      if (outCanvas.width !== vw || outCanvas.height !== vh) {
        outCanvas.width = vw;
        outCanvas.height = vh;
      }

      const ctx = outCanvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const drawRawMirrored = (targetCtx: CanvasRenderingContext2D, w: number, h: number) => {
        targetCtx.save();
        if (mirrorCamera) {
          targetCtx.translate(w, 0);
          targetCtx.scale(-1, 1);
        }
        targetCtx.drawImage(video, 0, 0, w, h);
        targetCtx.restore();
      };

      const drawBackdrop = (targetCtx: CanvasRenderingContext2D, w: number, h: number) => {
        if (virtualBg.mode === 'blur-light' || virtualBg.mode === 'blur-strong') {
          targetCtx.save();
          targetCtx.filter = virtualBg.mode === 'blur-strong' ? 'blur(18px)' : 'blur(8px)';
          if (mirrorCamera) {
            targetCtx.translate(w, 0);
            targetCtx.scale(-1, 1);
          }
          // Slightly scale up blurred background to avoid edge halos
          targetCtx.drawImage(video, -16, -16, w + 32, h + 32);
          targetCtx.restore();
          return;
        }

        const bgImg = bgImageRef.current;
        if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
          const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
          const canvasRatio = w / h;
          let dw = w;
          let dh = h;
          let dx = 0;
          let dy = 0;
          if (imgRatio > canvasRatio) {
            dh = h;
            dw = h * imgRatio;
            dx = (w - dw) / 2;
          } else {
            dw = w;
            dh = w / imgRatio;
            dy = (h - dh) / 2;
          }
          targetCtx.drawImage(bgImg, dx, dy, dw, dh);
        } else {
          // Clean dark studio gradient fallback
          const grad = targetCtx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#121318');
          grad.addColorStop(1, '#08090c');
          targetCtx.fillStyle = grad;
          targetCtx.fillRect(0, 0, w, h);
        }
      };

      if (virtualBg.mode === 'none') {
        drawRawMirrored(ctx, vw, vh);
      } else if (virtualBg.mode === 'chroma') {
        // Fast green-screen chroma key fallback/feature
        if (!fgCanvasRef.current) fgCanvasRef.current = document.createElement('canvas');
        const fg = fgCanvasRef.current;
        if (fg.width !== vw || fg.height !== vh) {
          fg.width = vw;
          fg.height = vh;
        }
        const fgCtx = fg.getContext('2d', { willReadFrequently: true });
        if (fgCtx) {
          drawRawMirrored(fgCtx, vw, vh);
          const frame = fgCtx.getImageData(0, 0, vw, vh);
          const data = frame.data;
          const threshold = 10 + virtualBg.chromaSensitivity;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const greenDominance = g - Math.max(r, b);
            if (g > 70 && greenDominance > 18) {
              const alpha = Math.max(
                0,
                Math.min(255, 255 - ((greenDominance - 18) / Math.max(10, threshold)) * 255)
              );
              data[i + 3] = alpha;
            }
          }
          fgCtx.putImageData(frame, 0, 0);
          drawBackdrop(ctx, vw, vh);
          ctx.drawImage(fg, 0, 0, vw, vh);
        }
      } else if (segmenterRef.current && segmentationState === 'ready') {
        if (!fgCanvasRef.current) fgCanvasRef.current = document.createElement('canvas');
        if (!maskCanvasRef.current) maskCanvasRef.current = document.createElement('canvas');
        const fg = fgCanvasRef.current;
        const maskCanvas = maskCanvasRef.current;
        if (fg.width !== vw || fg.height !== vh) {
          fg.width = vw;
          fg.height = vh;
        }

        const nowMs = performance.now();
        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const result = segmenterRef.current.segmentForVideo(video, nowMs);
            const confMask = result.confidenceMasks?.[0];
            if (confMask) {
              const mw = confMask.width;
              const mh = confMask.height;
              if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
                maskCanvas.width = mw;
                maskCanvas.height = mh;
              }
              const maskCtx = maskCanvas.getContext('2d');
              const fgCtx = fg.getContext('2d');
              if (maskCtx && fgCtx) {
                const floatMask = confMask.getAsFloat32Array();
                const imgData = maskCtx.createImageData(mw, mh);
                const px = imgData.data;
                for (let i = 0; i < floatMask.length; i++) {
                  // Smooth threshold curve to reduce background bleed & jagged edges
                  const val = floatMask[i];
                  const alpha = val < 0.25 ? 0 : val > 0.72 ? 255 : ((val - 0.25) / 0.47) * 255;
                  const idx = i * 4;
                  px[idx] = 255;
                  px[idx + 1] = 255;
                  px[idx + 2] = 255;
                  px[idx + 3] = alpha;
                }
                maskCtx.putImageData(imgData, 0, 0);

                fgCtx.clearRect(0, 0, vw, vh);
                fgCtx.save();
                drawRawMirrored(fgCtx, vw, vh);
                fgCtx.globalCompositeOperation = 'destination-in';
                if (virtualBg.edgeFeather > 0) {
                  fgCtx.filter = `blur(${virtualBg.edgeFeather}px)`;
                }
                if (mirrorCamera) {
                  fgCtx.translate(vw, 0);
                  fgCtx.scale(-1, 1);
                }
                fgCtx.drawImage(maskCanvas, 0, 0, vw, vh);
                fgCtx.restore();

                drawBackdrop(ctx, vw, vh);
                ctx.drawImage(fg, 0, 0, vw, vh);
              }
              confMask.close?.();
            } else {
              drawRawMirrored(ctx, vw, vh);
            }
            result.close?.();
          } catch {
            drawRawMirrored(ctx, vw, vh);
          }
        }
      } else {
        // Segmentation loading or unavailable -> raw pass-through without blocking video
        drawRawMirrored(ctx, vw, vh);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    enabled,
    cameraStatus,
    virtualBg.mode,
    virtualBg.edgeFeather,
    virtualBg.chromaSensitivity,
    mirrorCamera,
    segmentationState,
  ]);

  useEffect(() => {
    return () => {
      if (segmenterRef.current) {
        segmenterRef.current.close?.();
        segmenterRef.current = null;
      }
    };
  }, []);

  return {
    outputCanvasRef,
    cameraStatus,
    devices,
    segmentationState,
    errorMessage,
  };
}

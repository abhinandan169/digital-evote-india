import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { Language } from '../types/election';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Eye,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Focus,
} from 'lucide-react';

interface LiveSelfieCaptureProps {
  lang: Language;
  mode?: 'selfie' | 'liveness';
  capturedPhoto?: string;
  onCapture: (dataUrl: string, confidence: number) => void;
  onClear?: () => void;
  onCancel?: () => void;
}

type CameraPhase = 'idle' | 'loading' | 'active' | 'verified' | 'error';

type LivenessStep = 'center_hold' | 'turn_left' | 'turn_right' | 'blink' | 'final_hold';

interface FrameStats {
  mean: number;
  stdDev: number;
  diffFromPrev: number;
}

function analyzeFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  prevGray: Uint8Array | null
): { stats: FrameStats; gray: Uint8Array } {
  const img = ctx.getImageData(0, 0, w, h).data;
  const total = w * h;
  const gray = new Uint8Array(total);
  let sum = 0;
  let diffSum = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const g = (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) | 0;
    gray[i] = g;
    sum += g;
    if (prevGray && prevGray.length === total) {
      diffSum += Math.abs(g - prevGray[i]);
    }
  }

  const mean = sum / total;
  let varianceSum = 0;
  for (let i = 0; i < total; i++) {
    const d = gray[i] - mean;
    varianceSum += d * d;
  }
  const stdDev = Math.sqrt(varianceSum / total);
  const diffFromPrev = prevGray && prevGray.length === total ? diffSum / total : 0;

  return { stats: { mean, stdDev, diffFromPrev }, gray };
}

const STEP_LIST: { id: LivenessStep; labelEn: string; labelHi: string }[] = [
  { id: 'center_hold', labelEn: '1. Center', labelHi: '1. सेंटर' },
  { id: 'turn_left', labelEn: '2. Left', labelHi: '2. बाएं' },
  { id: 'turn_right', labelEn: '3. Right', labelHi: '3. दाएं' },
  { id: 'blink', labelEn: '4. Blink', labelHi: '4. पलक' },
  { id: 'final_hold', labelEn: '5. Capture', labelHi: '5. फोटो' },
];

export const LiveSelfieCapture: React.FC<LiveSelfieCaptureProps> = ({
  lang,
  mode = 'selfie',
  capturedPhoto = '',
  onCapture,
  onClear,
  onCancel,
}) => {
  const [phase, setPhase] = useState<CameraPhase>(capturedPhoto ? 'verified' : 'idle');
  const [step, setStep] = useState<LivenessStep>('center_hold');
  const [statusText, setStatusText] = useState('');
  const [errorText, setErrorText] = useState('');
  const [faceCount, setFaceCount] = useState(0);
  const [faceCentered, setFaceCentered] = useState(false);
  const [frameDark, setFrameDark] = useState(false);
  const [stepProgress, setStepProgress] = useState(0); // 0..100 for current step
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [blinkArmed, setBlinkArmed] = useState(false);
  const [yawDebug, setYawDebug] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(capturedPhoto);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectTsRef = useRef<number>(0);
  const lastMediaPipeTsRef = useRef<number>(0);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const mountedRef = useRef(true);
  const activeRunRef = useRef(false);

  // Strict state machine refs
  const stepRef = useRef<LivenessStep>('center_hold');
  const holdStartTsRef = useRef<number | null>(null);
  const blinkArmedRef = useRef<boolean>(false);
  const blinkSubRef = useRef<'wait_open' | 'wait_close' | 'wait_reopen'>('wait_open');
  const lastFaceBoundsRef = useRef<{ minX: number; maxX: number; minY: number; maxY: number } | null>(
    null
  );

  const stopEverything = useCallback(() => {
    activeRunRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.onmute = null;
        track.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevGrayRef.current = null;
    holdStartTsRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopEverything();
      if (landmarkerRef.current) {
        try {
          landmarkerRef.current.close();
        } catch {
          // ignore
        }
        landmarkerRef.current = null;
      }
    };
  }, [stopEverything]);

  useEffect(() => {
    if (capturedPhoto && !previewUrl) {
      setPreviewUrl(capturedPhoto);
      setPhase('verified');
    }
  }, [capturedPhoto, previewUrl]);

  // Capture a clean 3:4 portrait centered around the verified face
  const captureCenteredPortrait = useCallback((video: HTMLVideoElement): string => {
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const bounds = lastFaceBoundsRef.current;

    // Output portrait suitable for Voter ID card (3:4 ratio)
    const outW = 360;
    const outH = 480;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    let cropX = vw * 0.2;
    let cropY = 0;
    let cropW = vh * 0.75;
    let cropH = vh;

    if (bounds) {
      const fCenterX = ((bounds.minX + bounds.maxX) / 2) * vw;
      const fCenterY = ((bounds.minY + bounds.maxY) / 2) * vh;
      const faceH = (bounds.maxY - bounds.minY) * vh;
      // Add comfortable headroom and shoulder margin
      cropH = Math.min(vh, Math.max(faceH * 2.1, vh * 0.7));
      cropW = cropH * (outW / outH);
      if (cropW > vw) {
        cropW = vw;
        cropH = cropW * (outH / outW);
      }
      cropX = Math.max(0, Math.min(vw - cropW, fCenterX - cropW / 2));
      cropY = Math.max(0, Math.min(vh - cropH, fCenterY - cropH * 0.46));
    }

    // Draw mirrored selfie cleanly framed
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
    return canvas.toDataURL('image/jpeg', 0.88);
  }, []);

  const finishVerified = useCallback(
    (confidence: number) => {
      const video = videoRef.current;
      if (!video || !activeRunRef.current) return;
      const dataUrl = captureCenteredPortrait(video);
      if (!dataUrl) {
        stopEverything();
        setPhase('error');
        setErrorText(
          lang === 'en'
            ? 'Could not capture centered selfie photo. Please retry.'
            : 'सेंटर सेल्फी फोटो कैप्चर नहीं हो सकी। कृपया दोबारा प्रयास करें।'
        );
        return;
      }
      setCountdownNum(null);
      setStepProgress(100);
      setPreviewUrl(dataUrl);
      setPhase('verified');
      setStatusText(
        lang === 'en'
          ? 'All 5 liveness steps passed! Crisp portrait selfie captured.'
          : 'सभी 5 लाइव जांच सफल! आपकी साफ फोटो कैप्चर हो गई।'
      );
      stopEverything();
      onCapture(dataUrl, confidence);
    },
    [captureCenteredPortrait, lang, onCapture, stopEverything]
  );

  const loadLandmarker = useCallback(async (): Promise<boolean> => {
    if (landmarkerRef.current) return true;
    const origError = console.error;
    // Emscripten forwards benign TFLite C++ INFO logs to console.error; keep real errors intact
    console.error = (...args: unknown[]) => {
      const first = typeof args[0] === 'string' ? args[0] : '';
      if (
        first.startsWith('INFO:') &&
        (first.includes('XNNPACK') || first.includes('TensorFlow Lite'))
      ) {
        return;
      }
      origError.apply(console, args);
    };
    try {
      const fileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );
      try {
        landmarkerRef.current = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
        });
        return true;
      } catch {
        landmarkerRef.current = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
        });
        return true;
      }
    } catch {
      return false;
    } finally {
      console.error = origError;
    }
  }, []);

  const transitionStep = useCallback((next: LivenessStep) => {
    stepRef.current = next;
    holdStartTsRef.current = null;
    setStep(next);
    setStepProgress(0);
    setCountdownNum(null);
    if (next === 'blink') {
      blinkArmedRef.current = false;
      setBlinkArmed(false);
      blinkSubRef.current = 'wait_open';
    } else {
      setBlinkArmed(false);
    }
  }, []);

  const runLoop = useCallback(() => {
    const tick = (ts: number) => {
      if (!mountedRef.current || !activeRunRef.current) return;
      const video = videoRef.current;
      const canvas = analysisCanvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !streamRef.current?.active) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const track = streamRef.current.getVideoTracks()[0];
      if (!track || track.readyState !== 'live' || track.muted) {
        stopEverything();
        setPhase('error');
        setErrorText(
          lang === 'en'
            ? 'Camera turned off or blocked during verification. Keep your camera ON and retry.'
            : 'जांच के दौरान कैमरा बंद या ब्लॉक हो गया। कैमरा चालू रखकर दोबारा प्रयास करें।'
        );
        return;
      }

      if (ts - lastDetectTsRef.current >= 90) {
        lastDetectTsRef.current = ts;
        const aw = 160;
        const ah = 120;
        canvas.width = aw;
        canvas.height = ah;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx && landmarkerRef.current) {
          ctx.drawImage(video, 0, 0, aw, ah);
          const { stats, gray } = analyzeFrame(ctx, aw, ah, prevGrayRef.current);
          prevGrayRef.current = gray;

          if (stats.mean < 22 || stats.stdDev < 12) {
            setFrameDark(true);
            setFaceCount(0);
            setFaceCentered(false);
            holdStartTsRef.current = null;
            setCountdownNum(null);
            setStepProgress(0);
            setStatusText(
              lang === 'en'
                ? 'Camera is too dark or covered! Turn on room light and show your face clearly.'
                : 'कैमरा बहुत अंधेरा या ढका हुआ है! रोशनी में अपना चेहरा साफ दिखाएं।'
            );
            rafRef.current = requestAnimationFrame(tick);
            return;
          }
          setFrameDark(false);

          // MediaPipe VIDEO mode requires strictly increasing integer timestamps
          const mpTs = Math.max(Math.round(ts), lastMediaPipeTsRef.current + 1);
          lastMediaPipeTsRef.current = mpTs;
          let result;
          try {
            result = landmarkerRef.current.detectForVideo(video, mpTs);
          } catch {
            rafRef.current = requestAnimationFrame(tick);
            return;
          }
          const faces = result.faceLandmarks || [];
          setFaceCount(faces.length);

          if (faces.length === 0) {
            setFaceCentered(false);
            holdStartTsRef.current = null;
            setCountdownNum(null);
            setStepProgress(0);
            setStatusText(
              lang === 'en'
                ? 'No face detected. Place your face inside the oval guide.'
                : 'कोई चेहरा नहीं दिखा। अपना चेहरा ओवल गाइड के अंदर रखें।'
            );
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          if (faces.length > 1) {
            setFaceCentered(false);
            holdStartTsRef.current = null;
            setCountdownNum(null);
            setStepProgress(0);
            setStatusText(
              lang === 'en'
                ? 'Multiple faces detected! Only ONE person must be in front of the camera.'
                : 'एक से अधिक चेहरे दिखे! कैमरे के सामने केवल एक ही व्यक्ति होना चाहिए।'
            );
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          const lm = faces[0];
          let minX = 1;
          let maxX = 0;
          let minY = 1;
          let maxY = 0;
          for (let i = 0; i < lm.length; i++) {
            if (lm[i].x < minX) minX = lm[i].x;
            if (lm[i].x > maxX) maxX = lm[i].x;
            if (lm[i].y < minY) minY = lm[i].y;
            if (lm[i].y > maxY) maxY = lm[i].y;
          }
          lastFaceBoundsRef.current = { minX, maxX, minY, maxY };

          const boxW = maxX - minX;
          const centerX = (minX + maxX) / 2;
          const centerY = (minY + maxY) / 2;

          // Compute reliable head yaw from nose tip (1) vs face edges (234, 454)
          const nose = lm[1];
          const rightEdge = lm[234]; // viewer-left in unmirrored frame
          const leftEdge = lm[454]; // viewer-right in unmirrored frame
          const faceSpan = Math.max(0.05, Math.abs(leftEdge.x - rightEdge.x));
          const midEdgeX = (rightEdge.x + leftEdge.x) / 2;
          // Positive yaw = user turned to their LEFT (mirrors left on screen)
          const yaw = (nose.x - midEdgeX) / faceSpan;
          setYawDebug(yaw);

          const blend = result.faceBlendshapes?.[0]?.categories || [];
          const leftBlink = blend.find((c) => c.categoryName === 'eyeBlinkLeft')?.score ?? 0;
          const rightBlink = blend.find((c) => c.categoryName === 'eyeBlinkRight')?.score ?? 0;
          const avgBlink = (leftBlink + rightBlink) / 2;

          const sizeOk = boxW >= 0.22 && boxW <= 0.62;
          const posOk =
            centerX >= 0.34 && centerX <= 0.66 && centerY >= 0.25 && centerY <= 0.75;
          const straightOk = Math.abs(yaw) < 0.11;
          const centeredNow = sizeOk && posOk;
          setFaceCentered(centeredNow && straightOk);

          const currentStep = stepRef.current;

          // Size & rough position feedback shared across steps
          if (!sizeOk) {
            holdStartTsRef.current = null;
            setCountdownNum(null);
            setStepProgress(0);
            setStatusText(
              boxW < 0.22
                ? lang === 'en'
                  ? 'Move closer to the camera so your face fills the oval clearly.'
                  : 'कैमरे के थोड़ा पास आएं ताकि आपका चेहरा ओवल में साफ दिखे।'
                : lang === 'en'
                  ? 'Move back slightly so your full face fits inside the oval.'
                  : 'थोड़ा पीछे हटें ताकि पूरा चेहरा ओवल के अंदर आ जाए।'
            );
          } else if (currentStep === 'center_hold') {
            if (!posOk) {
              holdStartTsRef.current = null;
              setStepProgress(0);
              setStatusText(
                lang === 'en'
                  ? 'Center your face right inside the oval guide.'
                  : 'अपने चेहरे को ओवल गाइड के बीच में लाएं।'
              );
            } else if (!straightOk) {
              holdStartTsRef.current = null;
              setStepProgress(0);
              setStatusText(
                lang === 'en'
                  ? 'Look straight at the camera (keep head straight).'
                  : 'सिर सीधा रखकर कैमरे की ओर देखें।'
              );
            } else {
              if (!holdStartTsRef.current) holdStartTsRef.current = ts;
              const elapsed = ts - holdStartTsRef.current;
              const HOLD_MS = 1600;
              const pct = Math.min(100, Math.round((elapsed / HOLD_MS) * 100));
              setStepProgress(pct);
              setStatusText(
                lang === 'en'
                  ? 'Great! Hold your face centered...'
                  : 'बढ़िया! अपना चेहरा बीच में स्थिर रखें...'
              );
              if (elapsed >= HOLD_MS) {
                transitionStep('turn_left');
              }
            }
          } else if (currentStep === 'turn_left') {
            if (yaw > 0.145) {
              if (!holdStartTsRef.current) holdStartTsRef.current = ts;
              const elapsed = ts - holdStartTsRef.current;
              const HOLD_MS = 550;
              setStepProgress(Math.min(100, Math.round((elapsed / HOLD_MS) * 100)));
              setStatusText(
                lang === 'en'
                  ? 'Hold left turn for a moment...'
                  : 'बाएं मुड़कर थोड़ा रुकें...'
              );
              if (elapsed >= HOLD_MS) {
                transitionStep('turn_right');
              }
            } else {
              holdStartTsRef.current = null;
              setStepProgress(Math.max(0, Math.min(40, Math.round((yaw / 0.145) * 40))));
              setStatusText(
                lang === 'en'
                  ? 'Slowly turn your head to your LEFT (←).'
                  : 'धीरे से अपना चेहरा बाईं ओर (←) घुमाएं।'
              );
            }
          } else if (currentStep === 'turn_right') {
            if (yaw < -0.145) {
              if (!holdStartTsRef.current) holdStartTsRef.current = ts;
              const elapsed = ts - holdStartTsRef.current;
              const HOLD_MS = 550;
              setStepProgress(Math.min(100, Math.round((elapsed / HOLD_MS) * 100)));
              setStatusText(
                lang === 'en'
                  ? 'Hold right turn for a moment...'
                  : 'दाएं मुड़कर थोड़ा रुकें...'
              );
              if (elapsed >= HOLD_MS) {
                transitionStep('blink');
              }
            } else {
              holdStartTsRef.current = null;
              setStepProgress(Math.max(0, Math.min(40, Math.round((-yaw / 0.145) * 40))));
              setStatusText(
                lang === 'en'
                  ? 'Now slowly turn your head to your RIGHT (→).'
                  : 'अब धीरे से अपना चेहरा दाईं ओर (→) घुमाएं।'
              );
            }
          } else if (currentStep === 'blink') {
            if (!posOk || !straightOk) {
              holdStartTsRef.current = null;
              blinkArmedRef.current = false;
              setBlinkArmed(false);
              blinkSubRef.current = 'wait_open';
              setStepProgress(0);
              setStatusText(
                lang === 'en'
                  ? 'Bring your face back to CENTER and look straight.'
                  : 'अपना चेहरा वापस बीच में लाएं और सीधा देखें।'
              );
            } else if (!blinkArmedRef.current) {
              // Hold center with eyes open for 700ms before arming blink check
              if (avgBlink < 0.28) {
                if (!holdStartTsRef.current) holdStartTsRef.current = ts;
                const elapsed = ts - holdStartTsRef.current;
                setStepProgress(Math.min(35, Math.round((elapsed / 700) * 35)));
                setStatusText(
                  lang === 'en'
                    ? 'Hold still, looking straight with eyes open...'
                    : 'आँखें खुली रखकर सीधा स्थिर देखें...'
                );
                if (elapsed >= 700) {
                  blinkArmedRef.current = true;
                  setBlinkArmed(true);
                  holdStartTsRef.current = null;
                  setStepProgress(40);
                }
              } else {
                holdStartTsRef.current = null;
                setStatusText(
                  lang === 'en'
                    ? 'Keep both eyes open first...'
                    : 'पहले दोनों आँखें खुली रखें...'
                );
              }
            } else {
              // Armed: require deliberate open -> closed -> open blink
              const sub = blinkSubRef.current;
              if (sub === 'wait_open') {
                setStepProgress(45);
                if (avgBlink < 0.26) {
                  blinkSubRef.current = 'wait_close';
                }
                setStatusText(
                  lang === 'en'
                    ? 'NOW BLINK both eyes slowly once.'
                    : 'अब धीरे से अपनी दोनों पलकें एक बार झपकाएं।'
                );
              } else if (sub === 'wait_close') {
                setStepProgress(55);
                setStatusText(
                  lang === 'en'
                    ? 'NOW BLINK both eyes slowly once.'
                    : 'अब धीरे से अपनी दोनों पलकें एक बार झपकाएं।'
                );
                if (avgBlink > 0.48) {
                  blinkSubRef.current = 'wait_reopen';
                  setStepProgress(80);
                  setStatusText(
                    lang === 'en'
                      ? 'Blink detected! Open your eyes now...'
                      : 'पलक झपकी! अब आँखें खोलें...'
                  );
                }
              } else if (sub === 'wait_reopen') {
                setStepProgress(85);
                if (avgBlink < 0.26) {
                  transitionStep('final_hold');
                }
              }
            }
          } else if (currentStep === 'final_hold') {
            if (!posOk || !straightOk) {
              holdStartTsRef.current = null;
              setCountdownNum(null);
              setStepProgress(0);
              setStatusText(
                lang === 'en'
                  ? 'Center your face straight inside the oval for the final ID photo.'
                  : 'साफ फोटो के लिए अपना चेहरा ओवल के बीच में सीधा रखें।'
              );
            } else if (avgBlink > 0.32) {
              holdStartTsRef.current = null;
              setCountdownNum(null);
              setStepProgress(0);
              setStatusText(
                lang === 'en'
                  ? 'Keep your eyes open for your Voter ID photo...'
                  : 'फोटो के लिए अपनी आँखें खुली रखें...'
              );
            } else {
              if (!holdStartTsRef.current) holdStartTsRef.current = ts;
              const elapsed = ts - holdStartTsRef.current;
              const HOLD_MS = 2200;
              const remainingSec = Math.max(1, Math.ceil((HOLD_MS - elapsed) / 1000));
              setCountdownNum(remainingSec);
              setStepProgress(Math.min(100, Math.round((elapsed / HOLD_MS) * 100)));
              setStatusText(
                lang === 'en'
                  ? `Hold still for your Voter ID photo... ${remainingSec}s`
                  : `वोटर कार्ड फोटो के लिए स्थिर रहें... ${remainingSec}s`
              );
              if (elapsed >= HOLD_MS) {
                finishVerified(97);
                return;
              }
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [finishVerified, lang, stopEverything, transitionStep]);

  const handleStartCamera = async () => {
    setErrorText('');
    setStatusText('');
    setPreviewUrl('');
    onClear?.();
    transitionStep('center_hold');
    setFaceCount(0);
    setFaceCentered(false);
    setFrameDark(false);
    setYawDebug(0);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPhase('error');
      setErrorText(
        lang === 'en'
          ? 'This browser does not support live webcam capture. Please use Chrome, Edge, or Safari over HTTPS.'
          : 'यह ब्राउज़र लाइव कैमरा सपोर्ट नहीं करता। कृपया Chrome, Edge या Safari का उपयोग करें।'
      );
      return;
    }

    setPhase('loading');
    setStatusText(
      lang === 'en'
        ? 'Opening live camera & loading face landmark model...'
        : 'लाइव कैमरा और फेस मॉडल लोड हो रहा है...'
    );

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState !== 'live') {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('Live video track is not active.');
      }

      track.onended = () => {
        if (!mountedRef.current || !activeRunRef.current) return;
        stopEverything();
        setPhase('error');
        setErrorText(
          lang === 'en'
            ? 'Camera stream stopped. Keep your camera ON during all 5 liveness steps.'
            : 'कैमरा बंद हो गया। सभी 5 जांच चरणों के दौरान कैमरा चालू रहना जरूरी है।'
        );
      };

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const ok = await loadLandmarker();
      if (!mountedRef.current) return;
      if (!ok) {
        stopEverything();
        setPhase('error');
        setErrorText(
          lang === 'en'
            ? 'Face landmark detector could not load (check internet connection). Please retry.'
            : 'फेस लैंडमार्क डिटेक्टर लोड नहीं हो सका। इंटरनेट जांचें और दोबारा प्रयास करें।'
        );
        return;
      }

      activeRunRef.current = true;
      setPhase('active');
      setStatusText(
        lang === 'en'
          ? 'Place your face straight inside the center oval guide.'
          : 'अपना चेहरा बीच के ओवल गाइड के अंदर सीधा रखें।'
      );
      runLoop();
    } catch (err) {
      stopEverything();
      setPhase('error');
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorText(
          lang === 'en'
            ? 'Camera permission denied! Allow camera access in browser settings to complete verification.'
            : 'कैमरा अनुमति अस्वीकार की गई! सत्यापन के लिए ब्राउज़र में कैमरा अनुमति दें।'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorText(
          lang === 'en'
            ? 'No webcam detected on this device. A live camera is strictly required.'
            : 'इस डिवाइस पर कोई कैमरा नहीं मिला। लाइव कैमरा अनिवार्य है।'
        );
      } else {
        setErrorText(
          lang === 'en'
            ? 'Could not start live camera. Close other apps using the webcam and retry.'
            : 'लाइव कैमरा चालू नहीं हो सका। कैमरा उपयोग कर रहे अन्य ऐप बंद करें।'
        );
      }
    }
  };

  const handleRetake = () => {
    setPreviewUrl('');
    onClear?.();
    void handleStartCamera();
  };

  const currentStepIdx = STEP_LIST.findIndex((s) => s.id === step);

  return (
    <div className="space-y-3">
      <canvas ref={analysisCanvasRef} className="hidden" />

      {/* 5-Step Progress Pills */}
      {phase === 'active' && (
        <div className="max-w-md mx-auto grid grid-cols-5 gap-1 text-[10px] font-semibold">
          {STEP_LIST.map((item, idx) => {
            const done = idx < currentStepIdx;
            const current = idx === currentStepIdx;
            return (
              <div
                key={item.id}
                className={`text-center py-1 px-1 rounded border transition-colors truncate ${
                  done
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : current
                      ? 'bg-[#0A2540] text-amber-300 border-[#0A2540]'
                      : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                {lang === 'en' ? item.labelEn : item.labelHi}
              </div>
            );
          })}
        </div>
      )}

      {/* Camera / Preview Frame */}
      <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-300 aspect-video max-w-md mx-auto flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover scale-x-[-1] ${
            phase === 'active' || phase === 'loading' ? 'block' : 'hidden'
          }`}
        />

        {/* Crisp captured 3:4 portrait selfie */}
        {phase === 'verified' && previewUrl && (
          <div className="w-full h-full bg-slate-950 flex items-center justify-center p-2">
            <img
              src={previewUrl}
              alt="Verified Centered Live Selfie"
              className="h-full aspect-[3/4] object-cover object-top rounded-lg border-2 border-emerald-500 shadow-lg"
            />
          </div>
        )}

        {/* Idle placeholder */}
        {(phase === 'idle' || phase === 'error') && (
          <div className="text-center p-6 text-slate-300 space-y-2">
            <Camera className="w-10 h-10 mx-auto text-slate-400" />
            <div className="text-xs font-medium">
              {mode === 'selfie'
                ? lang === 'en'
                  ? '5-Step Live Selfie Verification (Camera OFF)'
                  : '5-चरणीय लाइव सेल्फी जांच (कैमरा बंद है)'
                : lang === 'en'
                  ? '5-Step Live Face Liveness Check (Camera OFF)'
                  : '5-चरणीय लाइव फेस जांच (कैमरा बंद है)'}
            </div>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
              {lang === 'en'
                ? 'Guided sequence: Center → Turn Left → Turn Right → Blink Eyes → 2s Hold & Capture.'
                : 'क्रम: सेंटर → बाएं → दाएं → पलक झपकाएं → 2 सेकंड स्थिर फोटो।'}
            </p>
          </div>
        )}

        {/* Face Oval Guide while active */}
        {phase === 'active' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className={`w-36 h-48 sm:w-44 sm:h-56 rounded-full border-[3px] transition-colors flex items-center justify-center ${
                frameDark || faceCount !== 1
                  ? 'border-red-400 border-dashed'
                  : step === 'final_hold' && faceCentered
                    ? 'border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.5)]'
                    : faceCentered
                      ? 'border-emerald-400'
                      : 'border-amber-400 border-dashed'
              }`}
            >
              {step === 'turn_left' && (
                <ArrowLeft className="w-12 h-12 text-amber-300 animate-pulse drop-shadow-lg" />
              )}
              {step === 'turn_right' && (
                <ArrowRight className="w-12 h-12 text-amber-300 animate-pulse drop-shadow-lg" />
              )}
              {step === 'blink' && blinkArmed && (
                <Eye className="w-11 h-11 text-sky-300 animate-pulse drop-shadow-lg" />
              )}
              {step === 'center_hold' && (
                <Focus className="w-8 h-8 text-white/50" />
              )}
              {step === 'final_hold' && countdownNum !== null && (
                <span className="text-5xl font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] font-mono">
                  {countdownNum}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Top-left live status pill */}
        {phase === 'active' && (
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/80 text-white text-[10px] font-mono">
            <span
              className={`w-2 h-2 rounded-full ${
                faceCount === 1 && !frameDark ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'
              }`}
            />
            <span>
              {frameDark
                ? 'TOO DARK'
                : faceCount === 0
                  ? 'NO FACE'
                  : faceCount > 1
                    ? `${faceCount} FACES`
                    : faceCentered
                      ? 'CENTERED'
                      : 'ALIGN FACE'}
            </span>
          </div>
        )}

        {/* Subtle yaw indicator bar when turning left/right */}
        {phase === 'active' && (step === 'turn_left' || step === 'turn_right') && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-36 h-2 rounded-full bg-slate-950/80 overflow-hidden border border-slate-600">
            <div
              className="absolute top-0 bottom-0 w-3 rounded-full bg-amber-400 transition-all duration-75"
              style={{
                left: `${Math.max(0, Math.min(88, 44 - yawDebug * 120))}%`,
              }}
            />
          </div>
        )}

        {/* Verified badge */}
        {phase === 'verified' && (
          <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700/95 text-white text-[11px] font-semibold shadow">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? '5/5 Verified' : '5/5 सत्यापित'}</span>
          </div>
        )}

        {/* Loading overlay */}
        {phase === 'loading' && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center text-white space-y-2 p-4">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
            <div className="text-xs font-medium text-center">{statusText}</div>
          </div>
        )}
      </div>

      {/* Step Instruction & Progress Bar */}
      {phase === 'active' && (
        <div className="max-w-md mx-auto space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <div className="text-xs font-bold text-[#0A2540] text-center">{statusText}</div>
          <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-150"
              style={{ width: `${stepProgress}%` }}
            />
          </div>
        </div>
      )}

      {phase === 'error' && errorText && (
        <div className="max-w-md mx-auto p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorText}</span>
        </div>
      )}

      {phase === 'verified' && (
        <div className="max-w-md mx-auto p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            {mode === 'selfie'
              ? lang === 'en'
                ? 'Centered live selfie verified (Left → Right → Blink → Hold) for your Voter ID Card.'
                : 'सेंटर लाइव सेल्फी सत्यापित (बाएं → दाएं → पलक → स्थिर) — वोटर कार्ड पर लगेगी।'
              : lang === 'en'
                ? 'All 5 live face & blink checks passed.'
                : 'सभी 5 लाइव फेस और पलक जांच सफल रहीं।'}
          </span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {(phase === 'idle' || phase === 'error') && (
          <button
            type="button"
            onClick={() => void handleStartCamera()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {phase === 'error'
                ? lang === 'en'
                  ? 'Retry Live Verification'
                  : 'दोबारा जांच शुरू करें'
                : mode === 'selfie'
                  ? lang === 'en'
                    ? 'Start 5-Step Live Selfie'
                    : '5-चरणीय लाइव सेल्फी शुरू करें'
                  : lang === 'en'
                    ? 'Start 5-Step Live Face Check'
                    : '5-चरणीय लाइव फेस जांच शुरू करें'}
            </span>
          </button>
        )}

        {phase === 'active' && (
          <button
            type="button"
            onClick={() => {
              stopEverything();
              setPhase('idle');
            }}
            className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            {lang === 'en' ? 'Cancel Camera' : 'कैमरा बंद करें'}
          </button>
        )}

        {phase === 'verified' && (
          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Retake Live Selfie' : 'दोबारा सेल्फी लें'}</span>
          </button>
        )}

        {onCancel && (
          <button
            type="button"
            onClick={() => {
              stopEverything();
              onCancel();
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-600 text-xs font-medium cursor-pointer"
          >
            {lang === 'en' ? 'Back' : 'वापस'}
          </button>
        )}
      </div>
    </div>
  );
};

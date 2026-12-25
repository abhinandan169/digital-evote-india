import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, PSM, Worker } from 'tesseract.js';
import {
  isValidAadhaarVerhoeff,
  isValidIndividualPan,
  normalizeAadhaar,
  normalizePan,
} from './documentValidation';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DocumentVerifyResult {
  verified: boolean;
  reason: string;
  matchType?: 'exact' | 'masked';
  foundKeywords: string[];
}

const RESUME_NEGATIVE_KEYWORDS = [
  'curriculum vitae',
  'resume',
  'work experience',
  'technical skills',
  'soft skills',
  'education',
  'academic projects',
  'projects',
  'career objective',
  'objective',
  'certifications',
  'internship',
  'linkedin',
  'github',
  'cover letter',
  'declaration',
  'references',
  'professional summary',
  'profile summary',
];

const AADHAAR_KEYWORDS = [
  'aadhaar',
  'aadhar',
  'uidai',
  'unique identification',
  'government of india',
  'govt of india',
  'govt. of india',
  'mera aadhaar',
  'bharat sarkar',
  'enrolment',
  'enrollment',
  'year of birth',
  'yob',
  'dob',
  'male',
  'female',
  'transgender',
  'vid',
  'address',
  'proof of identity',
  'citizenship',
  'offline xml',
  'qr code',
  'issued',
];

const AADHAAR_STRONG_KEYWORDS = [
  'aadhaar',
  'aadhar',
  'uidai',
  'unique identification',
  'mera aadhaar',
  'enrolment',
  'enrollment',
  'government of india',
  'govt of india',
  'govt. of india',
  'proof of identity',
  'offline xml',
];

const PAN_KEYWORDS = [
  'income tax department',
  'income tax',
  'permanent account number',
  'govt. of india',
  'govt of india',
  'government of india',
  'pan',
  'signature',
  'father',
  'date of birth',
  'incometax',
];

const PAN_STRONG_KEYWORDS = [
  'income tax',
  'permanent account number',
  'incometax',
  'govt. of india',
  'govt of india',
  'government of india',
];

interface LoadedSource {
  baseCanvas: HTMLCanvasElement;
  pdfText: string;
  isPdfTextRich: boolean;
}

function createScaledCanvas(img: HTMLImageElement, maxDim = 2000, minDim = 1200): HTMLCanvasElement {
  let scale = 1;
  const longest = Math.max(img.width, img.height);
  if (longest > maxDim) scale = maxDim / longest;
  else if (longest < minDim && longest > 0) scale = minDim / longest;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/**
 * Produces a clean grayscale contrast-stretched or adaptive binarized canvas
 * so bold black digits stand out sharply against colored/wavy PVC card backgrounds.
 */
function preprocessCanvas(
  source: HTMLCanvasElement,
  mode: 'contrast' | 'adaptive_binarize' | 'dark_ink_only',
  crop?: { x: number; y: number; w: number; h: number }
): HTMLCanvasElement {
  const sx = crop ? Math.max(0, Math.round(source.width * crop.x)) : 0;
  const sy = crop ? Math.max(0, Math.round(source.height * crop.y)) : 0;
  const sw = crop ? Math.max(1, Math.round(source.width * crop.w)) : source.width;
  const sh = crop ? Math.max(1, Math.round(source.height * crop.h)) : source.height;

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  const imgData = ctx.getImageData(0, 0, sw, sh);
  const data = imgData.data;
  const count = sw * sh;
  const gray = new Uint8Array(count);

  // Use luminance weighted toward red slightly so green guilloche waves fade lighter
  let minV = 255;
  let maxV = 0;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const g = Math.min(
      255,
      Math.max(0, Math.round(data[p] * 0.35 + data[p + 1] * 0.45 + data[p + 2] * 0.2))
    );
    gray[i] = g;
    sum += g;
    if (g < minV) minV = g;
    if (g > maxV) maxV = g;
  }

  const range = Math.max(1, maxV - minV);
  const mean = sum / Math.max(1, count);

  if (mode === 'contrast') {
    for (let i = 0; i < count; i++) {
      const stretched = Math.round(((gray[i] - minV) / range) * 255);
      // Slight gamma curve to keep ink crisp
      const val = Math.min(255, Math.max(0, Math.round(Math.pow(stretched / 255, 1.1) * 255)));
      const p = i * 4;
      data[p] = val;
      data[p + 1] = val;
      data[p + 2] = val;
      data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  if (mode === 'dark_ink_only') {
    // Isolate bold dark printed digits (like Aadhaar 12-digit number) from tinted card backgrounds
    const darkCutoff = Math.min(115, Math.max(55, mean * 0.58));
    for (let i = 0; i < count; i++) {
      const val = gray[i] < darkCutoff ? 0 : 255;
      const p = i * 4;
      data[p] = val;
      data[p + 1] = val;
      data[p + 2] = val;
      data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  // Integral-image adaptive thresholding (handles shadows, phone flash & tricolor backgrounds)
  const integral = new Float64Array((sw + 1) * (sh + 1));
  const stride = sw + 1;
  for (let y = 0; y < sh; y++) {
    let rowSum = 0;
    for (let x = 0; x < sw; x++) {
      rowSum += gray[y * sw + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(12, Math.round(Math.min(sw, sh) / 28));
  const cBias = 14; // threshold offset below local neighborhood mean

  for (let y = 0; y < sh; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(sh - 1, y + radius);
    for (let x = 0; x < sw; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(sw - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const localSum =
        integral[(y2 + 1) * stride + (x2 + 1)] -
        integral[y1 * stride + (x2 + 1)] -
        integral[(y2 + 1) * stride + x1] +
        integral[y1 * stride + x1];
      const localMean = localSum / area;
      const val = gray[y * sw + x] < localMean - cBias ? 0 : 255;
      const p = (y * sw + x) * 4;
      data[p] = val;
      data[p + 1] = val;
      data[p + 2] = val;
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

async function loadDocumentSource(
  file: File,
  onProgress?: (label: string, pct: number) => void
): Promise<LoadedSource> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    onProgress?.('Reading PDF pages...', 15);
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const maxPages = Math.min(pdf.numPages, 2);
    let combinedText = '';

    for (let p = 1; p <= maxPages; p++) {
      const page = await pdf.getPage(p);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      combinedText += ` ${pageText}`;
    }

    if (combinedText.trim().length >= 40) {
      const dummy = document.createElement('canvas');
      dummy.width = 1;
      dummy.height = 1;
      return { baseCanvas: dummy, pdfText: combinedText, isPdfTextRich: true };
    }

    onProgress?.('Scanned PDF detected — preparing high-contrast OCR...', 25);
    const page1 = await pdf.getPage(1);
    const viewport1 = page1.getViewport({ scale: 1 });
    const targetW = 1900;
    const scale = targetW / Math.max(1, viewport1.width);
    const viewport = page1.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page1.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;
    }
    return { baseCanvas: canvas, pdfText: combinedText, isPdfTextRich: false };
  }

  onProgress?.('Preparing image for high-accuracy OCR...', 18);
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode uploaded image.'));
      el.src = imageUrl;
    });
    const baseCanvas = createScaledCanvas(img);
    return { baseCanvas, pdfText: '', isPdfTextRich: false };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

async function createOcrWorker(
  onProgress?: (label: string, pct: number) => void,
  rangeStart = 20,
  rangeSpan = 40,
  label = 'Reading text inside document...'
): Promise<Worker> {
  return createWorker('eng', 1, {
    logger: (m) => {
      if (onProgress && typeof m.progress === 'number') {
        const pct = Math.min(95, Math.max(rangeStart, Math.round(rangeStart + m.progress * rangeSpan)));
        onProgress(m.status === 'recognizing text' ? label : 'Loading OCR engine...', pct);
      }
    },
  });
}

function countKeywordMatches(lowerText: string, list: string[]): string[] {
  return list.filter((kw) => lowerText.includes(kw));
}

function normalizeDigitLookalikes(text: string): string {
  return text
    .replace(/[OoDQ]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/B/g, '8');
}

function matchesAadhaarNumber(
  textSamples: string[],
  cleanAadhaar: string
): 'exact' | 'masked' | null {
  const last4 = cleanAadhaar.slice(-4);
  const maskedPattern = new RegExp(`(?:x|\\*){4}\\s*(?:x|\\*){4}\\s*${last4}`, 'i');
  const spacedGroupPattern = /\b[0-9OoDQIl|!ZzSsB]{4}[\s-]+[0-9OoDQIl|!ZzSsB]{4}[\s-]+[0-9OoDQIl|!ZzSsB]{4}\b/g;

  for (const sample of textSamples) {
    const pureDigits = sample.replace(/\D/g, '');
    if (pureDigits.includes(cleanAadhaar)) {
      return 'exact';
    }
    if (maskedPattern.test(sample)) {
      return 'masked';
    }
    // Check strict 4-4-4 grouped token with lookalike normalization
    const groups = sample.match(spacedGroupPattern) || [];
    for (const grp of groups) {
      const cleanedGrp = normalizeDigitLookalikes(grp).replace(/\D/g, '');
      if (cleanedGrp === cleanAadhaar) {
        return 'exact';
      }
    }
  }
  return null;
}

export async function verifyAadhaarDocument(
  file: File,
  expectedAadhaar: string,
  onProgress?: (label: string, pct: number) => void
): Promise<DocumentVerifyResult> {
  const cleanAadhaar = normalizeAadhaar(expectedAadhaar);
  if (!isValidAadhaarVerhoeff(cleanAadhaar)) {
    return {
      verified: false,
      reason:
        'Please enter a valid 12-digit Aadhaar number (Verhoeff checksum) first, then upload the Aadhaar Card file.',
      foundKeywords: [],
    };
  }

  let source: LoadedSource;
  try {
    source = await loadDocumentSource(file, onProgress);
  } catch {
    return {
      verified: false,
      reason:
        'Could not read text from this file. Please upload a clear JPG, PNG, or unlocked PDF of your Aadhaar Card.',
      foundKeywords: [],
    };
  }

  const textSamples: string[] = [];
  if (source.pdfText.trim()) textSamples.push(source.pdfText);

  if (!source.isPdfTextRich) {
    let worker: Worker | null = null;
    try {
      worker = await createOcrWorker(onProgress, 20, 35, 'Scanning Aadhaar card text...');

      // Pass 1: Contrast-enhanced grayscale full image (captures headers & numbers cleanly)
      const contrastCanvas = preprocessCanvas(source.baseCanvas, 'contrast');
      const r1 = await worker.recognize(contrastCanvas);
      const t1 = r1.data?.text || '';
      textSamples.push(t1);

      let match = matchesAadhaarNumber(textSamples, cleanAadhaar);
      const earlyLower = textSamples.join(' ').toLowerCase();
      const earlyResumeHits = countKeywordMatches(earlyLower, RESUME_NEGATIVE_KEYWORDS);
      const earlyStrongHits = countKeywordMatches(earlyLower, AADHAAR_STRONG_KEYWORDS);

      // Quick exit for resumes before spending time on multi-pass OCR
      if (earlyResumeHits.length >= 2 && earlyStrongHits.length < 1 && !match) {
        return {
          verified: false,
          reason: `Rejected! This file looks like a Resume/CV or unrelated document (found: ${earlyResumeHits
            .slice(0, 3)
            .join(', ')}), NOT an Aadhaar Card.`,
          foundKeywords: earlyResumeHits,
        };
      }

      // Pass 2: Adaptive binarization (removes green/tricolor wavy PVC backgrounds)
      if (!match) {
        onProgress?.('Enhancing card background for digit scan...', 62);
        const binCanvas = preprocessCanvas(source.baseCanvas, 'adaptive_binarize');
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        const r2 = await worker.recognize(binCanvas);
        textSamples.push(r2.data?.text || '');
        match = matchesAadhaarNumber(textSamples, cleanAadhaar);
      }

      // Pass 3: Focused digit-only scan on bold dark ink across full card
      if (!match) {
        onProgress?.('Reading bold 12-digit Aadhaar number...', 76);
        const inkCanvas = preprocessCanvas(source.baseCanvas, 'dark_ink_only');
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
          tessedit_char_whitelist: '0123456789Xx* ',
        });
        const r3 = await worker.recognize(inkCanvas);
        textSamples.push(r3.data?.text || '');
        match = matchesAadhaarNumber(textSamples, cleanAadhaar);
      }

      // Pass 4: Lower card band zoomed crop (targets where 12-digit number sits on laminated/PVC photos)
      if (!match) {
        onProgress?.('Checking lower card number band...', 88);
        const bandCanvas = preprocessCanvas(source.baseCanvas, 'adaptive_binarize', {
          x: 0.08,
          y: 0.45,
          w: 0.84,
          h: 0.42,
        });
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
          tessedit_char_whitelist: '0123456789Xx* ',
        });
        const r4 = await worker.recognize(bandCanvas);
        textSamples.push(r4.data?.text || '');
      }
    } catch {
      return {
        verified: false,
        reason:
          'Could not complete OCR scan on this image. Please upload a brighter, flat photo or original e-Aadhaar PDF.',
        foundKeywords: [],
      };
    } finally {
      if (worker) await worker.terminate();
    }
  }

  const combinedText = textSamples.join('\n');
  const normalizedText = combinedText.toLowerCase().replace(/\s+/g, ' ');
  const resumeHits = countKeywordMatches(normalizedText, RESUME_NEGATIVE_KEYWORDS);
  const strongAadhaarHits = countKeywordMatches(normalizedText, AADHAAR_STRONG_KEYWORDS);
  const allAadhaarHits = countKeywordMatches(normalizedText, AADHAAR_KEYWORDS);

  // Strict resume / CV block
  if (resumeHits.length >= 2 && strongAadhaarHits.length < 2) {
    return {
      verified: false,
      reason: `Rejected! This file looks like a Resume/CV or unrelated document (found: ${resumeHits
        .slice(0, 3)
        .join(', ')}), NOT an Aadhaar Card.`,
      foundKeywords: resumeHits,
    };
  }

  if (combinedText.trim().length < 15) {
    return {
      verified: false,
      reason:
        'No readable text detected in this file. Upload a clear, bright image or original e-Aadhaar PDF.',
      foundKeywords: [],
    };
  }

  const matchType = matchesAadhaarNumber(textSamples, cleanAadhaar);
  const hasAadhaarContext =
    strongAadhaarHits.length >= 1 ||
    allAadhaarHits.length >= 2 ||
    (normalizedText.includes('dob') &&
      (normalizedText.includes('male') || normalizedText.includes('female')));

  if (!hasAadhaarContext && !matchType) {
    return {
      verified: false,
      reason:
        'Rejected! This document does not contain Aadhaar Card text (UIDAI / Aadhaar / Government of India). Please upload your actual Aadhaar Card.',
      foundKeywords: allAadhaarHits,
    };
  }

  const last4 = cleanAadhaar.slice(-4);
  if (matchType === 'exact' && hasAadhaarContext) {
    onProgress?.('Aadhaar verified!', 100);
    return {
      verified: true,
      matchType: 'exact',
      reason: 'Document verified! Exact 12-digit Aadhaar number matched inside the uploaded card.',
      foundKeywords: strongAadhaarHits.length > 0 ? strongAadhaarHits : allAadhaarHits,
    };
  }

  if (matchType === 'masked' && strongAadhaarHits.length >= 1) {
    onProgress?.('Masked Aadhaar verified!', 100);
    return {
      verified: true,
      matchType: 'masked',
      reason: `Masked Aadhaar verified! Document markers and last 4 digits (XXXX XXXX ${last4}) matched.`,
      foundKeywords: strongAadhaarHits,
    };
  }

  if (matchType === 'exact' && !hasAadhaarContext) {
    return {
      verified: false,
      reason:
        'Number found, but card header text (Government of India / Aadhaar / DOB) was not readable. Upload a clearer full photo of the front side or original e-Aadhaar PDF.',
      foundKeywords: allAadhaarHits,
    };
  }

  return {
    verified: false,
    reason: `Mismatch! The Aadhaar number you typed (${cleanAadhaar.slice(0, 4)} XXXX ${last4}) was NOT found clearly inside the uploaded photo. Ensure there is no glare/shadow over the 12 digits or upload the original e-Aadhaar PDF.`,
    foundKeywords: allAadhaarHits,
  };
}

export async function verifyPanDocument(
  file: File,
  expectedPan: string,
  onProgress?: (label: string, pct: number) => void
): Promise<DocumentVerifyResult> {
  const cleanPan = normalizePan(expectedPan);
  if (!isValidIndividualPan(cleanPan)) {
    return {
      verified: false,
      reason:
        'Please enter a valid 10-character Individual PAN number (e.g., ABCPE1234F) first, then upload your PAN Card file.',
      foundKeywords: [],
    };
  }

  let source: LoadedSource;
  try {
    source = await loadDocumentSource(file, onProgress);
  } catch {
    return {
      verified: false,
      reason:
        'Could not read text from this file. Please upload a clear JPG, PNG, or unlocked PDF of your PAN Card.',
      foundKeywords: [],
    };
  }

  const textSamples: string[] = [];
  if (source.pdfText.trim()) textSamples.push(source.pdfText);

  if (!source.isPdfTextRich) {
    let worker: Worker | null = null;
    try {
      worker = await createOcrWorker(onProgress, 20, 45, 'Scanning PAN card text...');
      const contrastCanvas = preprocessCanvas(source.baseCanvas, 'contrast');
      const r1 = await worker.recognize(contrastCanvas);
      textSamples.push(r1.data?.text || '');

      const foundEarly = textSamples.some((s) =>
        s.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(cleanPan)
      );
      if (!foundEarly) {
        onProgress?.('Enhancing PAN card contrast for re-scan...', 75);
        const binCanvas = preprocessCanvas(source.baseCanvas, 'adaptive_binarize');
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        const r2 = await worker.recognize(binCanvas);
        textSamples.push(r2.data?.text || '');
      }
    } catch {
      return {
        verified: false,
        reason:
          'Could not complete OCR scan on this PAN image. Upload a brighter photo or official e-PAN PDF.',
        foundKeywords: [],
      };
    } finally {
      if (worker) await worker.terminate();
    }
  }

  const combinedText = textSamples.join('\n');
  const normalizedText = combinedText.toLowerCase().replace(/\s+/g, ' ');
  const compactUpper = combinedText.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const resumeHits = countKeywordMatches(normalizedText, RESUME_NEGATIVE_KEYWORDS);
  const strongPanHits = countKeywordMatches(normalizedText, PAN_STRONG_KEYWORDS);
  const allPanHits = countKeywordMatches(normalizedText, PAN_KEYWORDS);

  // Strict resume / CV block
  if (resumeHits.length >= 2 && strongPanHits.length < 1) {
    return {
      verified: false,
      reason: `Rejected! This file looks like a Resume/CV or unrelated document (found: ${resumeHits
        .slice(0, 3)
        .join(', ')}), NOT a PAN Card.`,
      foundKeywords: resumeHits,
    };
  }

  if (combinedText.trim().length < 15) {
    return {
      verified: false,
      reason:
        'No readable text detected in this file. Upload a clear photo or official e-PAN PDF.',
      foundKeywords: [],
    };
  }

  if (strongPanHits.length < 1 && allPanHits.length < 2) {
    return {
      verified: false,
      reason:
        'Rejected! This file does not appear to be an Indian PAN Card (Income Tax Department / Permanent Account Number not found).',
      foundKeywords: allPanHits,
    };
  }

  if (!compactUpper.includes(cleanPan)) {
    return {
      verified: false,
      reason: `Mismatch! The PAN number you typed (${cleanPan}) was NOT found inside the uploaded PAN Card file.`,
      foundKeywords: strongPanHits,
    };
  }

  onProgress?.('PAN Card verified!', 100);
  return {
    verified: true,
    reason: `Document verified! PAN ${cleanPan} and Income Tax PAN markers matched inside the uploaded file.`,
    foundKeywords: strongPanHits,
  };
}

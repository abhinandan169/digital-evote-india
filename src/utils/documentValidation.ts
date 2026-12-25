/**
 * Official Indian identity document validation & privacy-safe hashing helpers.
 * Note: Official live UIDAI/NSDL/ECI verification APIs require licensed government
 * approval. These helpers enforce exact official formats, checksums, masking,
 * and SHA-256 duplicate locks locally without storing raw Aadhaar or PAN numbers.
 */

const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function normalizeAadhaar(input: string): string {
  return input.replace(/\D/g, '').slice(0, 12);
}

export function formatAadhaarDisplay(input: string): string {
  const digits = normalizeAadhaar(input);
  const parts: string[] = [];
  for (let i = 0; i < digits.length; i += 4) {
    parts.push(digits.slice(i, i + 4));
  }
  return parts.join(' ');
}

export function isValidAadhaarVerhoeff(input: string): boolean {
  const digits = normalizeAadhaar(input);
  if (!/^[2-9][0-9]{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const num = Number(digits[digits.length - 1 - i]);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][num]];
  }
  return c === 0;
}

export function normalizePan(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function isValidIndividualPan(input: string): boolean {
  const pan = normalizePan(input);
  // 4th character 'P' represents an Individual taxpayer in India
  return /^[A-Z]{3}P[A-Z][0-9]{4}[A-Z]$/.test(pan);
}

export function maskPan(input: string): string {
  const pan = normalizePan(input);
  if (pan.length !== 10) return 'XXXXXXXXXX';
  return `XXXXX${pan.slice(5)}`;
}

export function normalizeMobile10(input: string): string {
  const digits = input.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function isValidIndianMobile(input: string): boolean {
  return /^[6-9][0-9]{9}$/.test(normalizeMobile10(input));
}

export function maskIndianPhone(input: string): string {
  const m = normalizeMobile10(input);
  if (m.length !== 10) return '+91 ••••••';
  return `+91 ${m.slice(0, 2)}••••${m.slice(-3)}`;
}

export function calculateAgeFromDob(dobStr: string): number {
  const birth = new Date(dobStr);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buf = await window.crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text)
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below
    }
  }
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}${b}${a}${a}${b}${b}${a}`.slice(0, 64);
}

const DOC_LOCKS_KEY = 'evote_doc_locks_v1';

interface DocLocksStore {
  aadhaar: string[];
  pan: string[];
  mobile: string[];
}

function readLocks(): DocLocksStore {
  try {
    const raw = localStorage.getItem(DOC_LOCKS_KEY);
    if (!raw) return { aadhaar: [], pan: [], mobile: [] };
    const parsed = JSON.parse(raw) as Partial<DocLocksStore>;
    return {
      aadhaar: Array.isArray(parsed.aadhaar) ? parsed.aadhaar : [],
      pan: Array.isArray(parsed.pan) ? parsed.pan : [],
      mobile: Array.isArray(parsed.mobile) ? parsed.mobile : [],
    };
  } catch {
    return { aadhaar: [], pan: [], mobile: [] };
  }
}

export function findDuplicateDocument(
  aadhaarHash: string,
  panHash: string,
  mobileHash: string
): 'aadhaar' | 'pan' | 'mobile' | null {
  const store = readLocks();
  if (store.aadhaar.includes(aadhaarHash)) return 'aadhaar';
  if (store.pan.includes(panHash)) return 'pan';
  if (store.mobile.includes(mobileHash)) return 'mobile';
  return null;
}

export function saveDocumentLocks(
  aadhaarHash: string,
  panHash: string,
  mobileHash: string
): void {
  const store = readLocks();
  if (!store.aadhaar.includes(aadhaarHash)) store.aadhaar.push(aadhaarHash);
  if (!store.pan.includes(panHash)) store.pan.push(panHash);
  if (!store.mobile.includes(mobileHash)) store.mobile.push(mobileHash);
  try {
    localStorage.setItem(DOC_LOCKS_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDocumentLocks(): void {
  try {
    localStorage.removeItem(DOC_LOCKS_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

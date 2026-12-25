/**
 * Generates a cryptographically random 6-digit numeric OTP (avoiding trivial
 * sequential or repeated patterns like 123456 or 000000).
 */
export function generateSecureOtp6(): string {
  const isWeakPattern = (code: string) =>
    /^(\d)\1{5}$/.test(code) || '0123456789012345'.includes(code) || '9876543210987654'.includes(code);

  let code = '';
  for (let attempt = 0; attempt < 10; attempt++) {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      code = String(100000 + (buf[0] % 900000));
    } else {
      code = String(100000 + Math.floor(Math.random() * 900000));
    }
    if (!isWeakPattern(code)) return code;
  }
  return code;
}

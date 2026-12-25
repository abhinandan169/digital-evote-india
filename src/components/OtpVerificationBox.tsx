import React, { useEffect, useRef, useState } from 'react';
import { Language } from '../types/election';
import { generateSecureOtp6 } from '../utils/otpHelper';
import {
  AlertTriangle,
  Clock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface OtpVerificationBoxProps {
  phoneLabel: string;
  lang: Language;
  title: string;
  subtitle: string;
  verifyLabel: string;
  backLabel: string;
  verifying?: boolean;
  onVerified: () => void;
  onBack: () => void;
}

const OTP_VALID_SECONDS = 60;
const RESEND_COOLDOWN_SECONDS = 25;
const MAX_ATTEMPTS = 3;

export const OtpVerificationBox: React.FC<OtpVerificationBoxProps> = ({
  lang,
  title,
  subtitle,
  verifyLabel,
  backLabel,
  verifying = false,
  onVerified,
  onBack,
}) => {
  const [issuedOtp, setIssuedOtp] = useState<string>(() => generateSecureOtp6());
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [expiresIn, setExpiresIn] = useState<number>(OTP_VALID_SECONDS);
  const [resendIn, setResendIn] = useState<number>(RESEND_COOLDOWN_SECONDS);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(MAX_ATTEMPTS);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setResendIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleResend = () => {
    const nextOtp = generateSecureOtp6();
    setIssuedOtp(nextOtp);
    setDigits(['', '', '', '', '', '']);
    setExpiresIn(OTP_VALID_SECONDS);
    setResendIn(RESEND_COOLDOWN_SECONDS);
    setAttemptsLeft(MAX_ATTEMPTS);
    setErrorMsg('');
    setTimeout(() => inputRefs.current[0]?.focus(), 30);
  };

  const handleFillOtp = () => {
    if (expiresIn <= 0 || attemptsLeft <= 0) return;
    setDigits(issuedOtp.split(''));
    setErrorMsg('');
    inputRefs.current[5]?.focus();
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Handle multi-digit paste or fast typing
    if (cleaned.length > 1) {
      const next = ['', '', '', '', '', ''];
      for (let i = 0; i < Math.min(6, cleaned.length); i++) {
        next[i] = cleaned[i];
      }
      setDigits(next);
      setErrorMsg('');
      const focusIdx = Math.min(5, cleaned.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = cleaned;
      return next;
    });
    setErrorMsg('');
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setErrorMsg('');
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (attemptsLeft <= 0) {
      setErrorMsg(
        lang === 'en'
          ? 'Too many wrong attempts. Click Resend OTP to get a new 6-digit code.'
          : 'बहुत अधिक गलत प्रयास। नया 6-अंक OTP लेने के लिए Resend OTP दबाएं।'
      );
      return;
    }

    if (expiresIn <= 0) {
      setErrorMsg(
        lang === 'en'
          ? 'This OTP has expired. Please click Resend OTP for a fresh code.'
          : 'यह OTP समाप्त हो गया है। नया कोड पाने के लिए Resend OTP दबाएं।'
      );
      return;
    }

    const entered = digits.join('');
    if (entered.length < 6) {
      setErrorMsg(
        lang === 'en'
          ? 'Please enter all 6 digits of the OTP.'
          : 'कृपया OTP के सभी 6 अंक दर्ज करें।'
      );
      return;
    }

    if (entered !== issuedOtp) {
      const remaining = attemptsLeft - 1;
      setAttemptsLeft(remaining);
      setDigits(['', '', '', '', '', '']);
      setTimeout(() => inputRefs.current[0]?.focus(), 30);
      setErrorMsg(
        remaining > 0
          ? lang === 'en'
            ? `Incorrect OTP. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left.`
            : `गलत OTP। ${remaining} प्रयास शेष हैं।`
          : lang === 'en'
            ? 'Maximum attempts reached. Please click Resend OTP for a new code.'
            : 'अधिकतम प्रयास समाप्त। नया कोड लेने के लिए Resend OTP दबाएं।'
      );
      return;
    }

    onVerified();
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-center space-y-1">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>

      {/* Clean Test OTP Code Bar */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs text-amber-950">
          <span className="font-medium">
            {lang === 'en' ? 'Test OTP Code:' : 'टेस्ट OTP कोड:'}
          </span>
          <strong className="font-mono text-sm tracking-widest text-slate-900">
            {issuedOtp}
          </strong>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold ${
              expiresIn > 15 ? 'text-emerald-700' : expiresIn > 0 ? 'text-amber-800' : 'text-red-700'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>
              {expiresIn > 0
                ? formatTimer(expiresIn)
                : lang === 'en'
                  ? 'Expired'
                  : 'समाप्त'}
            </span>
          </span>

          <button
            type="button"
            onClick={handleFillOtp}
            disabled={expiresIn <= 0 || attemptsLeft <= 0 || verifying}
            className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200/80 border border-amber-300 text-amber-950 text-[11px] font-semibold disabled:opacity-50 cursor-pointer transition-colors"
          >
            {lang === 'en' ? 'Fill OTP' : 'OTP भरें'}
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 6-Box Segmented OTP Input */}
      <div className="space-y-2">
        <div className="flex items-center justify-center gap-2 sm:gap-2.5">
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              value={digit}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              disabled={expiresIn <= 0 || attemptsLeft <= 0 || verifying}
              aria-label={`OTP digit ${idx + 1}`}
              className="w-10 h-12 sm:w-12 sm:h-13 text-center text-lg sm:text-xl font-mono font-bold text-slate-900 bg-white border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 transition-colors"
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 max-w-sm mx-auto pt-1">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {lang === 'en'
                ? `${attemptsLeft} / ${MAX_ATTEMPTS} attempts left`
                : `${attemptsLeft} / ${MAX_ATTEMPTS} प्रयास शेष`}
            </span>
          </span>

          {resendIn > 0 && expiresIn > 0 && attemptsLeft > 0 ? (
            <span className="font-mono text-slate-400">
              {lang === 'en' ? `Resend in ${resendIn}s` : `${resendIn}s में फिर भेजें`}
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{lang === 'en' ? 'Resend New OTP' : 'नया OTP भेजें'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          className="w-full sm:w-1/3 py-2.5 px-3 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
        >
          {backLabel}
        </button>
        <button
          type="submit"
          disabled={verifying || expiresIn <= 0 || attemptsLeft <= 0}
          className="w-full sm:w-2/3 py-2.5 px-4 bg-[#0A2540] hover:bg-[#123963] disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
        >
          {verifyLabel}
        </button>
      </div>
    </form>
  );
};

import React, { useState, useEffect } from 'react';
import { Voter, Language, Constituency } from '../types/election';
import { LiveSelfieCapture } from './LiveSelfieCapture';
import { OtpVerificationBox } from './OtpVerificationBox';
import {
  Fingerprint,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

interface VoterAuthProps {
  voter: Voter;
  constituency: Constituency;
  lang: Language;
  onAuthenticated: () => void;
}

type AuthStep = 'aadhaar_epic' | 'otp_verify' | 'biometric_liveness' | 'passed';

export const VoterAuth: React.FC<VoterAuthProps> = ({
  voter,
  constituency,
  lang,
  onAuthenticated,
}) => {
  const [step, setStep] = useState<AuthStep>('aadhaar_epic');
  const [epicInput, setEpicInput] = useState(voter.epicNumber);
  const [aadhaarLast4, setAadhaarLast4] = useState(voter.aadhaarLast4);
  const [errorMessage, setErrorMessage] = useState('');

  // Sync inputs when selected voter changes
  useEffect(() => {
    setStep('aadhaar_epic');
    setEpicInput(voter.epicNumber);
    setAadhaarLast4(voter.aadhaarLast4);
    setErrorMessage('');
  }, [voter]);

  const handleEpicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (voter.hasVoted) {
      setErrorMessage(
        lang === 'en'
          ? 'This voter ID has already voted. One Voter ID can cast only one vote.'
          : 'यह वोटर आईडी पहले ही वोट डाल चुका है। एक वोटर आईडी से केवल एक ही वोट डाला जा सकता है।'
      );
      return;
    }

    if (epicInput.trim().toUpperCase() !== voter.epicNumber.toUpperCase()) {
      setErrorMessage(
        lang === 'en'
          ? `Voter ID does not match. Expected: ${voter.epicNumber}`
          : `वोटर आईडी मेल नहीं खाती। सही आईडी: ${voter.epicNumber}`
      );
      return;
    }

    if (aadhaarLast4.trim() !== voter.aadhaarLast4) {
      setErrorMessage(
        lang === 'en'
          ? `Aadhaar last 4 digits do not match. Expected: ${voter.aadhaarLast4}`
          : `आधार के अंतिम 4 अंक मेल नहीं खाते। सही अंक: ${voter.aadhaarLast4}`
      );
      return;
    }

    setStep('otp_verify');
  };

  return (
    <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-[#0A192F] px-4 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-700">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-blue-900/60 flex items-center justify-center border border-blue-400/30 shrink-0">
            <Fingerprint className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white">
              {lang === 'en' ? 'Voter Identity Check' : 'मतदाता पहचान जांच'}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-300">
              {lang === 'en'
                ? '3-Step Check: Voter ID & Aadhaar + OTP + Face Verification'
                : '3-चरणीय जांच: वोटर आईडी व आधार + ओटीपी + फेस सत्यापन'}
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-slate-300 shrink-0">
          <span className={step === 'aadhaar_epic' ? 'text-amber-400 font-bold' : ''}>1. ID</span>
          <span>→</span>
          <span className={step === 'otp_verify' ? 'text-amber-400 font-bold' : ''}>2. OTP</span>
          <span>→</span>
          <span className={step === 'biometric_liveness' ? 'text-amber-400 font-bold' : ''}>
            3. Face
          </span>
        </div>
      </div>

      {/* Selected Voter Bar */}
      <div className="bg-slate-50 px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          {voter.avatarUrl ? (
            <img
              src={voter.avatarUrl}
              alt={voter.name}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-slate-300 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center font-bold text-slate-700 shrink-0">
              {voter.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 text-sm truncate">
              {lang === 'en' ? voter.name : voter.nameHi}
            </div>
            <div className="text-slate-500 break-words">
              Voter ID:{' '}
              <span className="font-mono font-medium text-slate-700">{voter.epicNumber}</span> ·{' '}
              {constituency.name} ({constituency.code})
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          <span>{lang === 'en' ? 'Single Voter Locked' : 'एकल मतदाता लॉक'}</span>
        </span>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="mx-4 sm:mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3 text-red-800 text-xs">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>{errorMessage}</div>
        </div>
      )}

      {/* Step 1: EPIC + Aadhaar Last 4 */}
      {step === 'aadhaar_epic' && (
        <form onSubmit={handleEpicSubmit} className="p-4 sm:p-6 space-y-5">
          <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3.5 text-xs text-blue-900 leading-relaxed">
            <span className="font-semibold">{lang === 'en' ? 'Step 1: ' : 'चरण 1: '}</span>
            {lang === 'en'
              ? `Confirm Voter ID and Aadhaar last 4 digits for ${voter.name} to receive a demo OTP on ${voter.phone}.`
              : `${voter.name} के लिए वोटर आईडी और आधार के अंतिम 4 अंक जांचें।`}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'en' ? 'Voter ID Number (EPIC)' : 'वोटर आईडी नंबर (EPIC)'}
              </label>
              <input
                type="text"
                maxLength={10}
                value={epicInput}
                onChange={(e) => setEpicInput(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase focus:ring-2 focus:ring-blue-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'en' ? 'Aadhaar Last 4 Digits' : 'आधार के अंतिम 4 अंक'}
              </label>
              <input
                type="text"
                maxLength={4}
                value={aadhaarLast4}
                onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tracking-wider focus:ring-2 focus:ring-blue-600 focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0A2540] hover:bg-[#123963] text-white text-sm font-semibold rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>{lang === 'en' ? 'Send Demo OTP' : 'डेमो ओटीपी भेजें'}</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>
        </form>
      )}

      {/* Step 2: Dynamic 6-Digit OTP */}
      {step === 'otp_verify' && (
        <div className="p-4 sm:p-6">
          <OtpVerificationBox
            phoneLabel={voter.phone}
            lang={lang}
            title={lang === 'en' ? 'Step 2: Enter 6-Digit OTP' : 'चरण 2: 6-अंक OTP दर्ज करें'}
            subtitle={
              lang === 'en'
                ? `Verification code sent to ${voter.phone}`
                : `${voter.phone} पर सत्यापन कोड भेजा गया`
            }
            verifyLabel={lang === 'en' ? 'Verify OTP & Continue' : 'ओटीपी सत्यापित करें'}
            backLabel={lang === 'en' ? 'Back' : 'वापस'}
            onVerified={() => {
              setErrorMessage('');
              setStep('biometric_liveness');
            }}
            onBack={() => setStep('aadhaar_epic')}
          />
        </div>
      )}

      {/* Step 3: Strict Live Camera & Blink Verification */}
      {step === 'biometric_liveness' && (
        <div className="p-4 sm:p-6 space-y-4">
          <div className="text-center space-y-1">
            <h3 className="text-sm font-bold text-slate-900">
              {lang === 'en'
                ? 'Step 3: 5-Step Live Face & Blink Check'
                : 'चरण 3: 5-स्टेप लाइव चेहरा व पलक जांच'}
            </h3>
            <p className="text-xs text-slate-500">
              {lang === 'en'
                ? 'Follow Center → Turn Left → Turn Right → Blink Eyes → 2.2s Hold to unlock the EVM.'
                : 'ईवीएम खोलने के लिए Center → Left → Right → Blink → Hold पूरा करें।'}
            </p>
          </div>
          <LiveSelfieCapture
            lang={lang}
            mode="liveness"
            onCapture={() => setStep('passed')}
            onCancel={() => setStep('aadhaar_epic')}
          />
        </div>
      )}

      {/* Step 4: Verified */}
      {step === 'passed' && (
        <div className="p-5 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 bg-emerald-100 border border-emerald-300 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h3 className="text-base font-bold text-slate-900">
              {lang === 'en' ? 'Identity Verified Successfully!' : 'आपकी पहचान सत्यापित हो गई है!'}
            </h3>
            <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
              {lang === 'en'
                ? 'Voter ID, Aadhaar, OTP, and face verification passed. You can now cast your vote.'
                : 'वोटर आईडी, आधार, ओटीपी और फेस सत्यापन सफल रहा। अब आप अपना वोट डाल सकते हैं।'}
            </p>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-600 max-w-sm mx-auto text-left">
            <div>
              VOTER ID: <span className="text-slate-900 font-semibold">{voter.epicNumber}</span>
            </div>
            <div>
              BOOTH: <span className="text-slate-900">{voter.pollingStation}</span>
            </div>
            <div>
              STATUS: <span className="text-emerald-700 font-semibold">READY TO VOTE</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onAuthenticated}
            className="w-full max-w-sm py-3 px-6 bg-[#138808] hover:bg-[#0f6c06] text-white font-bold text-sm rounded-lg shadow-md transition-colors flex items-center justify-center gap-2 mx-auto cursor-pointer"
          >
            <span>{lang === 'en' ? 'Open EVM Voting Machine' : 'ईवीएम वोटिंग मशीन खोलें'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

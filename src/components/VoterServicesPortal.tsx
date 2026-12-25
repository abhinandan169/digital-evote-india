import React, { useState, useRef, useEffect } from 'react';
import {
  Candidate,
  CitizenGrievance,
  Constituency,
  Language,
  Voter,
} from '../types/election';
import { PartySymbol } from './PartySymbols';
import { LiveSelfieCapture } from './LiveSelfieCapture';
import { OtpVerificationBox } from './OtpVerificationBox';
import { ALL_INDIA_STATES, STATE_EPIC_PREFIX_MAP } from '../data/indiaConstituencies';
import { getCandidatesForConstituency } from '../data/electionData';
import {
  calculateAgeFromDob,
  findDuplicateDocument,
  formatAadhaarDisplay,
  isValidAadhaarVerhoeff,
  isValidIndianMobile,
  isValidIndividualPan,
  maskIndianPhone,
  maskPan,
  normalizeAadhaar,
  normalizeMobile10,
  normalizePan,
  saveDocumentLocks,
  sha256Hex,
} from '../utils/documentValidation';
import {
  verifyAadhaarDocument,
  verifyPanDocument,
} from '../utils/documentOcrVerifier';
import { downloadVoterIdCardPng } from '../utils/printExport';
import { evoteApi } from '../utils/api';
import {
  UserPlus,
  Scale,
  MessageSquareWarning,
  CheckCircle2,
  CreditCard,
  Printer,
  Download,
  Check,
  ArrowRight,
  AlertCircle,
  Filter,
  ShieldCheck,
  FileCheck2,
  Smartphone,
  Upload,
  KeyRound,
  Info,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';

interface VoterServicesPortalProps {
  constituencies: Constituency[];
  candidates: Candidate[];
  grievances: CitizenGrievance[];
  activeVoter: Voter | null;
  lang: Language;
  onRegisterVoter: (newVoter: Voter) => void;
  onGoToBooth: () => void;
  onSubmitGrievance: (grievance: CitizenGrievance) => void;
}

const POLLING_STATION_BY_CONSTITUENCY: Record<string, string> = {
  pc_gautam_buddha_nagar: 'PS-058, GL Bajaj Campus Sector Auditorium, Greater Noida',
  pc_varanasi: 'PS-142, Kashi Vidyapeeth Inter College, Room 3',
  pc_new_delhi: 'PS-089, Lodhi Road Senior Secondary Model School',
  pc_wayanad: 'PS-054, Kalpetta Government Higher Secondary School',
  pc_gandhinagar: 'PS-112, Sector 14 Primary Girls Vidyalaya',
  pc_bangalore_south: 'PS-178, Jayanagar 4th Block National High School',
};

const EPIC_PREFIX_BY_CONSTITUENCY: Record<string, string> = {
  pc_gautam_buddha_nagar: 'UPG',
  pc_varanasi: 'UPV',
  pc_new_delhi: 'DLN',
  pc_wayanad: 'KLW',
  pc_gandhinagar: 'GJG',
  pc_bangalore_south: 'KAB',
};

const ALLOWED_DOC_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_DOC_BYTES = 5 * 1024 * 1024;

export const VoterServicesPortal: React.FC<VoterServicesPortalProps> = ({
  constituencies,
  candidates,
  grievances,
  activeVoter,
  lang,
  onRegisterVoter,
  onGoToBooth,
  onSubmitGrievance,
}) => {
  const [subTab, setSubTab] = useState<'form6' | 'kyc' | 'grievance'>('form6');

  const initialConstObj = activeVoter
    ? constituencies.find((c) => c.id === activeVoter.constituencyId) || null
    : null;
  const fallbackConstObj =
    constituencies.find((c) => c.id === 'pc_gautam_buddha_nagar') || constituencies[0];

  // Form-6 personal details (empty by default when no voter is registered yet)
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dob, setDob] = useState('2004-08-15');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [selectedState, setSelectedState] = useState(initialConstObj?.state || '');
  const [constituencyId, setConstituencyId] = useState(initialConstObj?.id || '');

  // Document verification fields
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [aadhaarFileName, setAadhaarFileName] = useState('');
  const [aadhaarDocStatus, setAadhaarDocStatus] = useState<
    'idle' | 'scanning' | 'verified' | 'rejected'
  >('idle');
  const [aadhaarDocMsg, setAadhaarDocMsg] = useState('');
  const [aadhaarDocPct, setAadhaarDocPct] = useState(0);

  const [panInput, setPanInput] = useState('');
  const [panFile, setPanFile] = useState<File | null>(null);
  const [panFileName, setPanFileName] = useState('');
  const [panDocStatus, setPanDocStatus] = useState<
    'idle' | 'scanning' | 'verified' | 'rejected'
  >('idle');
  const [panDocMsg, setPanDocMsg] = useState('');
  const [panDocPct, setPanDocPct] = useState(0);

  const [mobileInput, setMobileInput] = useState('');
  const [aadhaarLinkedConfirmed, setAadhaarLinkedConfirmed] = useState(false);
  const [liveSelfieDataUrl, setLiveSelfieDataUrl] = useState('');

  // OTP verification step inside Form-6
  const [formStep, setFormStep] = useState<'details' | 'otp' | 'issued'>('details');
  const [formError, setFormError] = useState('');
  const [issuedVoter, setIssuedVoter] = useState<Voter | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [cardSaved, setCardSaved] = useState(false);
  const [cardSaving, setCardSaving] = useState(false);
  const formCardTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (formStep === 'otp' || formStep === 'issued') {
      formCardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [formStep]);

  // Candidate comparison filter
  const [kycState, setKycState] = useState(initialConstObj?.state || fallbackConstObj.state);
  const [kycConstId, setKycConstId] = useState(initialConstObj?.id || fallbackConstObj.id);

  // Booth complaint form state
  const [grievanceState, setGrievanceState] = useState(
    initialConstObj?.state || fallbackConstObj.state
  );
  const [grievanceConstId, setGrievanceConstId] = useState(
    initialConstObj?.id || fallbackConstObj.id
  );
  const [grievanceBooth, setGrievanceBooth] = useState(activeVoter?.pollingStation || '');
  const [grievanceCategory, setGrievanceCategory] = useState<CitizenGrievance['category']>(
    'EVM / VVPAT Display Issue'
  );
  const [grievanceDesc, setGrievanceDesc] = useState('');
  const [grievanceError, setGrievanceError] = useState('');
  const [grievanceSuccessId, setGrievanceSuccessId] = useState('');

  // Live document verification flags
  const age = calculateAgeFromDob(dob);
  const aadhaarValid = isValidAadhaarVerhoeff(aadhaarInput);
  const aadhaarDocOk = aadhaarDocStatus === 'verified';
  const panValid = isValidIndividualPan(panInput);
  const panDocOk = panDocStatus === 'verified';
  const mobileValid = isValidIndianMobile(mobileInput);
  const selfieOk = Boolean(liveSelfieDataUrl);

  const verifiedCount =
    (aadhaarValid && aadhaarDocOk ? 1 : 0) +
    (panValid && panDocOk ? 1 : 0) +
    (mobileValid && aadhaarLinkedConfirmed ? 1 : 0) +
    (selfieOk ? 1 : 0);

  const runDocScan = async (
    kind: 'aadhaar' | 'pan',
    file: File,
    numberValue: string
  ) => {
    setFormError('');
    if (kind === 'aadhaar') {
      setAadhaarDocStatus('scanning');
      setAadhaarDocPct(10);
      setAadhaarDocMsg(
        lang === 'en' ? 'Opening Aadhaar document...' : 'आधार दस्तावेज़ पढ़ा जा रहा है...'
      );
      const res = await verifyAadhaarDocument(file, numberValue, (label, pct) => {
        setAadhaarDocMsg(label);
        setAadhaarDocPct(pct);
      });
      setAadhaarDocStatus(res.verified ? 'verified' : 'rejected');
      setAadhaarDocMsg(res.reason);
      setAadhaarDocPct(res.verified ? 100 : 0);
    } else {
      setPanDocStatus('scanning');
      setPanDocPct(10);
      setPanDocMsg(
        lang === 'en' ? 'Opening PAN document...' : 'पैन दस्तावेज़ पढ़ा जा रहा है...'
      );
      const res = await verifyPanDocument(file, numberValue, (label, pct) => {
        setPanDocMsg(label);
        setPanDocPct(pct);
      });
      setPanDocStatus(res.verified ? 'verified' : 'rejected');
      setPanDocMsg(res.reason);
      setPanDocPct(res.verified ? 100 : 0);
    }
  };

  const handleDocUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'aadhaar' | 'pan'
  ) => {
    setFormError('');
    const file = e.target.files?.[0];
    // Reset input value so re-uploading the same file triggers onChange
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_DOC_TYPES.includes(file.type)) {
      setFormError(
        lang === 'en'
          ? 'Please upload only JPG, PNG, WebP, or PDF file for document verification.'
          : 'कृपया दस्तावेज़ के लिए केवल JPG, PNG, WebP या PDF फ़ाइल अपलोड करें।'
      );
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setFormError(
        lang === 'en'
          ? 'Document file size must be 5 MB or less.'
          : 'दस्तावेज़ फ़ाइल का आकार 5 MB या उससे कम होना चाहिए।'
      );
      return;
    }
    if (kind === 'aadhaar') {
      setAadhaarFile(file);
      setAadhaarFileName(file.name);
      if (isValidAadhaarVerhoeff(aadhaarInput)) {
        void runDocScan('aadhaar', file, aadhaarInput);
      } else {
        setAadhaarDocStatus('idle');
        setAadhaarDocPct(0);
        setAadhaarDocMsg(
          lang === 'en'
            ? 'Enter a valid 12-digit Aadhaar number first, then click "Scan & Verify".'
            : 'पहले सही 12-अंक आधार नंबर डालें, फिर "स्कैन और जांचें" दबाएं।'
        );
      }
    } else {
      setPanFile(file);
      setPanFileName(file.name);
      if (isValidIndividualPan(panInput)) {
        void runDocScan('pan', file, panInput);
      } else {
        setPanDocStatus('idle');
        setPanDocPct(0);
        setPanDocMsg(
          lang === 'en'
            ? 'Enter a valid 10-character Individual PAN (e.g. ABCPE1234F) first, then click "Scan & Verify".'
            : 'पहले सही 10-अंक पैन नंबर (ABCPE1234F) डालें, फिर "स्कैन और जांचें" दबाएं।'
        );
      }
    }
  };

  const handleProceedToOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = fullName.trim();
    const trimmedFather = fatherName.trim();
    if (trimmedName.length < 3 || trimmedName.length > 80) {
      setFormError(
        lang === 'en'
          ? 'Please enter your full name (3–80 letters).'
          : 'कृपया अपना पूरा नाम दर्ज करें (3–80 अक्षर)।'
      );
      return;
    }
    if (trimmedFather.length < 3 || trimmedFather.length > 80) {
      setFormError(
        lang === 'en'
          ? "Please enter father's / guardian's name."
          : 'कृपया पिता / अभिभावक का नाम दर्ज करें।'
      );
      return;
    }
    if (age < 18 || age > 130) {
      setFormError(
        lang === 'en'
          ? `Your age is ${age} years. Minimum age to register as a voter in India is 18 years.`
          : `आपकी आयु ${age} वर्ष है। भारत में मतदान हेतु न्यूनतम आयु 18 वर्ष है।`
      );
      return;
    }
    if (!selectedState || !constituencyId) {
      setFormError(
        lang === 'en'
          ? 'Please select your State / Union Territory and Lok Sabha Constituency.'
          : 'कृपया अपना राज्य / केंद्र शासित प्रदेश और लोकसभा निर्वाचन क्षेत्र चुनें।'
      );
      return;
    }
    if (!aadhaarValid) {
      setFormError(
        lang === 'en'
          ? 'Invalid 12-digit Aadhaar number (failed official Verhoeff checksum). Fake or random numbers are not accepted.'
          : 'अमान्य 12-अंक आधार नंबर (Verhoeff चेकसम फेल)। नकली या रैंडम नंबर स्वीकार नहीं होंगे।'
      );
      return;
    }
    if (aadhaarDocStatus === 'scanning' || panDocStatus === 'scanning') {
      setFormError(
        lang === 'en'
          ? 'Please wait while your uploaded Aadhaar/PAN document is being scanned and verified.'
          : 'कृपया प्रतीक्षा करें, आपका अपलोड किया गया आधार/पैन स्कैन हो रहा है।'
      );
      return;
    }
    if (!aadhaarDocOk) {
      setFormError(
        aadhaarDocStatus === 'rejected'
          ? aadhaarDocMsg ||
              (lang === 'en'
                ? 'Uploaded Aadhaar file was rejected. Upload your real Aadhaar Card matching the number above.'
                : 'अपलोड की गई आधार फ़ाइल अस्वीकार हुई। कृपया सही आधार कार्ड अपलोड करें।')
          : lang === 'en'
            ? 'Please upload and verify your real Aadhaar Card copy (JPG/PNG/PDF). Resumes or unrelated files are blocked.'
            : 'कृपया अपने असली आधार कार्ड की कॉपी अपलोड करके सत्यापित करें। रिज्यूमे या अन्य फ़ाइलें स्वीकार नहीं हैं।'
      );
      return;
    }
    if (!panValid) {
      setFormError(
        lang === 'en'
          ? 'Invalid PAN Card number. Individual Indian PAN format is ABCPE1234F (4th letter must be P).'
          : 'अमान्य पैन कार्ड नंबर। व्यक्तिगत भारतीय पैन फॉर्मेट ABCPE1234F होता है (चौथा अक्षर P होना चाहिए)।'
      );
      return;
    }
    if (!panDocOk) {
      setFormError(
        panDocStatus === 'rejected'
          ? panDocMsg ||
              (lang === 'en'
                ? 'Uploaded PAN file was rejected. Upload your real PAN Card matching the number above.'
                : 'अपलोड की गई पैन फ़ाइल अस्वीकार हुई। कृपया सही पैन कार्ड अपलोड करें।')
          : lang === 'en'
            ? 'Please upload and verify your real PAN Card copy (JPG/PNG/PDF). Resumes or unrelated files are blocked.'
            : 'कृपया अपने असली पैन कार्ड की कॉपी अपलोड करके सत्यापित करें। रिज्यूमे या अन्य फ़ाइलें स्वीकार नहीं हैं।'
      );
      return;
    }
    if (!mobileValid) {
      setFormError(
        lang === 'en'
          ? 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
          : 'कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का मोबाइल नंबर दर्ज करें।'
      );
      return;
    }
    if (!aadhaarLinkedConfirmed) {
      setFormError(
        lang === 'en'
          ? 'Please confirm that this mobile number is linked with your Aadhaar Card.'
          : 'कृपया पुष्टि करें कि यह मोबाइल नंबर आपके आधार कार्ड से लिंक है।'
      );
      return;
    }
    if (!selfieOk) {
      setFormError(
        lang === 'en'
          ? 'Please complete the Live Selfie & blink verification so nobody else can register using your documents.'
          : 'कृपया लाइव सेल्फी और पलक सत्यापन पूरा करें ताकि कोई दूसरा व्यक्ति आपके दस्तावेज़ों का दुरुपयोग न कर सके।'
      );
      return;
    }

    // Check duplicate document locks before issuing OTP
    setVerifying(true);
    try {
      const [aadhaarHash, panHash, mobileHash] = await Promise.all([
        sha256Hex(`aadhaar:${normalizeAadhaar(aadhaarInput)}`),
        sha256Hex(`pan:${normalizePan(panInput)}`),
        sha256Hex(`mobile:${normalizeMobile10(mobileInput)}`),
      ]);
      const dup = findDuplicateDocument(aadhaarHash, panHash, mobileHash);
      if (dup === 'aadhaar') {
        setFormError(
          lang === 'en'
            ? 'This Aadhaar Card is already registered for a Voter ID. One Aadhaar = One Voter ID.'
            : 'यह आधार कार्ड पहले से किसी वोटर आईडी में पंजीकृत है। एक आधार = एक वोटर आईडी।'
        );
        return;
      }
      if (dup === 'pan') {
        setFormError(
          lang === 'en'
            ? 'This PAN Card is already registered for a Voter ID. Duplicate registration blocked.'
            : 'यह पैन कार्ड पहले से किसी वोटर आईडी में पंजीकृत है। डुप्लीकेट पंजीकरण बंद है।'
        );
        return;
      }
      if (dup === 'mobile') {
        setFormError(
          lang === 'en'
            ? 'This Aadhaar-linked mobile number is already used for another Voter ID.'
            : 'यह आधार-लिंक्ड मोबाइल नंबर पहले से किसी दूसरे वोटर आईडी में उपयोग हो चुका है।'
        );
        return;
      }

      setFormStep('otp');
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmOtpAndIssueCard = async () => {
    setFormError('');
    setVerifying(true);
    try {
      const cleanAadhaar = normalizeAadhaar(aadhaarInput);
      const cleanPan = normalizePan(panInput);
      const cleanMobile = normalizeMobile10(mobileInput);

      const [aadhaarHash, panHash, mobileHash] = await Promise.all([
        sha256Hex(`aadhaar:${cleanAadhaar}`),
        sha256Hex(`pan:${cleanPan}`),
        sha256Hex(`mobile:${cleanMobile}`),
      ]);

      const selectedConst =
        constituencies.find((c) => c.id === constituencyId) || constituencies[0];
      const prefix =
        EPIC_PREFIX_BY_CONSTITUENCY[selectedConst.id] ||
        STATE_EPIC_PREFIX_MAP[selectedConst.state] ||
        'IND';
      const defaultPollingStation =
        POLLING_STATION_BY_CONSTITUENCY[selectedConst.id] ||
        `PS-101, ${selectedConst.name} Model Polling Booth`;
      const formattedPhone = `+91 ${cleanMobile.slice(0, 5)} ${cleanMobile.slice(5)}`;

      let voterId = `voter_form6_${Date.now()}`;
      let epicNumber = `${prefix}${Math.floor(1000000 + Math.random() * 9000000)}`;
      let pollingStation = defaultPollingStation;

      // Save new voter to FastAPI + SQL backend when live
      const apiRes = await evoteApi.registerForm6({
        full_name: fullName.trim(),
        father_name: fatherName.trim(),
        dob,
        age,
        gender,
        state: selectedConst.state,
        constituency_id: selectedConst.id,
        constituency_name: selectedConst.name,
        constituency_code: selectedConst.code,
        epic_prefix: prefix,
        aadhaar_last4: cleanAadhaar.slice(-4),
        aadhaar_hash: aadhaarHash,
        pan_masked: maskPan(cleanPan),
        mobile_number: cleanMobile,
        polling_station: defaultPollingStation,
      });

      if (apiRes.ok) {
        voterId = apiRes.data.id;
        epicNumber = apiRes.data.epic_number;
        pollingStation = apiRes.data.polling_station || defaultPollingStation;
      } else if (apiRes.status === 409) {
        setFormError(
          apiRes.detail ||
            (lang === 'en'
              ? 'This Aadhaar Card is already registered for a Voter ID.'
              : 'यह आधार कार्ड पहले से किसी वोटर आईडी में पंजीकृत है।')
        );
        setFormStep('details');
        return;
      }

      saveDocumentLocks(aadhaarHash, panHash, mobileHash);

      const newVoter: Voter = {
        id: voterId,
        epicNumber,
        aadhaarLast4: cleanAadhaar.slice(-4),
        aadhaarFull: `XXXX-XXXX-${cleanAadhaar.slice(-4)}`,
        panMasked: maskPan(cleanPan),
        documentsVerified: true,
        name: fullName.trim(),
        nameHi: fullName.trim(),
        fatherName: fatherName.trim(),
        dob,
        age,
        gender,
        phone: formattedPhone,
        constituencyId: selectedConst.id,
        state: selectedConst.state,
        pollingStation,
        hasVoted: false,
        registeredViaForm6: true,
        avatarUrl: liveSelfieDataUrl || undefined,
      };

      onRegisterVoter(newVoter);
      setIssuedVoter(newVoter);
      setFormStep('issued');
    } finally {
      setVerifying(false);
    }
  };

  const handleGrievanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGrievanceError('');
    if (!activeVoter) {
      setGrievanceError(
        lang === 'en'
          ? 'Please register your Voter ID in Form-6 first before submitting a complaint.'
          : 'शिकायत दर्ज करने से पहले कृपया फॉर्म-6 में अपना वोटर आईडी बनाएं।'
      );
      return;
    }
    if (grievanceDesc.trim().length < 10) {
      setGrievanceError(
        lang === 'en'
          ? 'Please write a short description of the problem (at least 10 characters).'
          : 'कृपया समस्या का संक्षिप्त विवरण लिखें (कम से कम 10 अक्षर)।'
      );
      return;
    }

    const trackingId = `CMP-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    const newItem: CitizenGrievance = {
      id: `grv_${Date.now()}`,
      trackingId,
      createdAt: new Date().toISOString(),
      reporterName: activeVoter.name,
      epicNumber: activeVoter.epicNumber,
      constituencyId: grievanceConstId,
      boothName: grievanceBooth.trim() || activeVoter.pollingStation,
      category: grievanceCategory,
      description: grievanceDesc.trim(),
      status: 'Open',
    };

    onSubmitGrievance(newItem);
    setGrievanceDesc('');
    setGrievanceSuccessId(trackingId);
  };

  const cardVoter = issuedVoter || activeVoter;
  const cardConst = cardVoter
    ? constituencies.find((c) => c.id === cardVoter.constituencyId) || null
    : null;
  const draftConst = constituencyId
    ? constituencies.find((c) => c.id === constituencyId) || null
    : null;

  const formStateConstituencies = React.useMemo(
    () => constituencies.filter((c) => c.state === selectedState),
    [constituencies, selectedState]
  );
  const kycStateConstituencies = React.useMemo(
    () => constituencies.filter((c) => c.state === kycState),
    [constituencies, kycState]
  );
  const grievanceStateConstituencies = React.useMemo(
    () => constituencies.filter((c) => c.state === grievanceState),
    [constituencies, grievanceState]
  );

  const kycCandidates = React.useMemo(
    () =>
      getCandidatesForConstituency(kycConstId).filter((c) => c.partySymbol !== 'nota'),
    [kycConstId]
  );
  const kycConstituency =
    constituencies.find((c) => c.id === kycConstId) || constituencies[0];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Top Banner */}
      <div className="bg-[#0A192F] text-white p-4 sm:p-6 rounded-xl border border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              {lang === 'en' ? 'Voter Services Portal' : 'मतदाता सेवा पोर्टल'}
            </h2>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            {lang === 'en'
              ? 'New 18+ voters can create their Voter ID after full document verification (Aadhaar, PAN, and Aadhaar-linked mobile OTP). Public voter lists & voter switching remain disabled.'
              : 'नए 18+ मतदाता आधार, पैन और आधार-लिंक्ड मोबाइल सत्यापन के बाद ही अपना वोटर आईडी बना सकते हैं। पब्लिक वोटर लिस्ट और वोटर स्विच बंद है।'}
          </p>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('form6')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'form6'
                ? 'bg-[#007AFF] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang === 'en' ? 'New Voter (Form-6)' : 'नया मतदाता (फॉर्म-6)'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kyc')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'kyc'
                ? 'bg-[#007AFF] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang === 'en' ? 'Compare Candidates' : 'उम्मीदवार तुलना'}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('grievance')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'grievance'
                ? 'bg-[#007AFF] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang === 'en'
              ? `Booth Complaints (${grievances.filter((g) => g.status === 'Open').length})`
              : 'बूथ शिकायत'}
          </button>
        </div>
      </div>

      {/* Sub-Tab 1: Form-6 New Voter Registration with Mandatory Document Verification */}
      {subTab === 'form6' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Form / OTP Step */}
          <div
            ref={formCardTopRef}
            className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4 scroll-mt-20"
          >
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UserPlus className="w-4 h-4 text-blue-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">
                  {lang === 'en'
                    ? 'Form-6: New Voter Registration (18+ · Document Verified)'
                    : 'फॉर्म-6: नया मतदाता पंजीकरण (18+ · दस्तावेज़ सत्यापित)'}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-emerald-700 font-semibold shrink-0">
                {verifiedCount}/4 VERIFIED
              </span>
            </div>

            {/* Honest verification note */}
            <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 text-blue-950 text-[11px] flex items-start gap-2 leading-relaxed">
              <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>
                {lang === 'en'
                  ? 'All 4 checks are required before a Voter ID is issued: (1) Aadhaar Verhoeff checksum + real OCR content match, (2) Individual PAN format + real OCR content match (resumes & unrelated files are rejected), (3) Aadhaar-linked mobile OTP, and (4) 5-Step Live Selfie (Center → Left → Right → Blink → 2.2s Hold). Note: live government UIDAI/Income Tax database verification requires licensed KYC APIs.'
                  : 'वोटर आईडी बनने से पहले चारों जांच जरूरी हैं: (1) आधार Verhoeff चेकसम + OCR मिलान, (2) व्यक्तिगत पैन फॉर्मेट + OCR मिलान (रिज्यूमे या अन्य फ़ाइलें रिजेक्ट होंगी), (3) आधार-लिंक्ड मोबाइल ओटीपी, और (4) 5-स्टेप लाइव सेल्फी (Center → Left → Right → Blink → Hold)। नोट: असली सरकारी UIDAI/Income Tax डेटाबेस चेक के लिए लाइसेंस्ड KYC API जरूरी होती है।'}
              </span>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {formStep === 'details' && (
              <form
                noValidate
                onSubmit={(e) => void handleProceedToOtp(e)}
                className="space-y-5 text-xs"
              >
                {/* Personal Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Rohit Verma"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Father&apos;s / Guardian&apos;s Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Mahesh Verma"
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Date of Birth (18+ Years) *
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      required
                    />
                    <span
                      className={`text-[11px] mt-1 block font-medium ${
                        age >= 18 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      Age: {age} years {age >= 18 ? '✓ Eligible' : '✗ Must be 18+'}
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Gender *</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {lang === 'en'
                          ? 'State / Union Territory (28 + 8) *'
                          : 'राज्य / केंद्र शासित प्रदेश (28 + 8) *'}
                      </label>
                      <select
                        value={selectedState}
                        onChange={(e) => {
                          const nextState = e.target.value;
                          setSelectedState(nextState);
                          const firstInState = constituencies.find((c) => c.state === nextState);
                          setConstituencyId(firstInState ? firstInState.id : '');
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                        required
                      >
                        <option value="">
                          {lang === 'en' ? '— Select State / UT —' : '— राज्य / केंद्र शासित प्रदेश चुनें —'}
                        </option>
                        {ALL_INDIA_STATES.map((st) => (
                          <option key={st.state} value={st.state}>
                            {st.state} ({st.seatCount} {st.seatCount === 1 ? 'Seat' : 'Seats'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {lang === 'en'
                          ? selectedState
                            ? `Lok Sabha Constituency (${formStateConstituencies.length} in State) *`
                            : 'Lok Sabha Constituency *'
                          : selectedState
                            ? `लोकसभा निर्वाचन क्षेत्र (${formStateConstituencies.length}) *`
                            : 'लोकसभा निर्वाचन क्षेत्र *'}
                      </label>
                      <select
                        value={constituencyId}
                        onChange={(e) => setConstituencyId(e.target.value)}
                        disabled={!selectedState}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                        required
                      >
                        <option value="">
                          {selectedState
                            ? lang === 'en'
                              ? '— Select Constituency —'
                              : '— निर्वाचन क्षेत्र चुनें —'
                            : lang === 'en'
                              ? 'Select a State first'
                              : 'पहले राज्य चुनें'}
                        </option>
                        {formStateConstituencies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Mandatory Document Verification Section */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                      <FileCheck2 className="w-4 h-4 text-blue-700" />
                      <span>
                        {lang === 'en'
                          ? 'Mandatory Document Verification'
                          : 'अनिवार्य दस्तावेज़ सत्यापन'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">
                      {verifiedCount} / 4 Ready
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        verifiedCount === 4 ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                      style={{ width: `${(verifiedCount / 4) * 100}%` }}
                    />
                  </div>

                  {/* 1. Aadhaar Card */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      aadhaarValid && aadhaarDocOk
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : aadhaarDocStatus === 'rejected'
                          ? 'border-red-300 bg-red-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">1. Aadhaar Card Verification *</span>
                      <span
                        className={`text-[11px] font-semibold flex items-center gap-1 ${
                          aadhaarValid && aadhaarDocOk
                            ? 'text-emerald-700'
                            : aadhaarDocStatus === 'scanning'
                              ? 'text-blue-700'
                              : aadhaarDocStatus === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {aadhaarDocStatus === 'scanning' && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        {aadhaarValid && aadhaarDocOk
                          ? '✓ OCR Verified'
                          : aadhaarDocStatus === 'scanning'
                            ? 'Scanning...'
                            : aadhaarDocStatus === 'rejected'
                              ? '✗ Rejected'
                              : 'Required'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="12-digit Aadhaar (XXXX XXXX XXXX)"
                          value={formatAadhaarDisplay(aadhaarInput)}
                          onChange={(e) => {
                            const next = normalizeAadhaar(e.target.value);
                            setAadhaarInput(next);
                            if (aadhaarFile && aadhaarDocStatus !== 'idle') {
                              setAadhaarDocStatus('idle');
                              setAadhaarDocPct(0);
                              setAadhaarDocMsg(
                                lang === 'en'
                                  ? 'Number changed — click "Re-verify" to match against uploaded file.'
                                  : 'नंबर बदला गया — फ़ाइल से मिलान करने के लिए "दोबारा जांचें" दबाएं।'
                              );
                            }
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                          required
                        />
                        {aadhaarInput.length > 0 && (
                          <span
                            className={`text-[10px] mt-1 block font-medium ${
                              aadhaarValid ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {aadhaarValid
                              ? '✓ Official Verhoeff checksum valid'
                              : '✗ Must be a valid 12-digit Aadhaar number'}
                          </span>
                        )}
                      </div>
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-white hover:border-blue-500 cursor-pointer h-[38px]">
                        <Upload className="w-4 h-4 text-blue-700 shrink-0" />
                        <span className="truncate text-[11px] text-slate-700">
                          {aadhaarFileName || 'Upload Aadhaar (JPG/PNG/PDF)'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          className="hidden"
                          onChange={(e) => handleDocUpload(e, 'aadhaar')}
                        />
                      </label>
                    </div>

                    {/* OCR Status / Progress / Re-verify */}
                    {aadhaarDocStatus === 'scanning' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-blue-800">
                          <span className="flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{aadhaarDocMsg}</span>
                          </span>
                          <span className="font-mono">{aadhaarDocPct}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-blue-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 transition-all duration-300"
                            style={{ width: `${aadhaarDocPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {aadhaarDocStatus === 'verified' && (
                      <div className="p-2 rounded-lg bg-emerald-100/70 border border-emerald-300 text-emerald-900 text-[11px] flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{aadhaarDocMsg}</span>
                      </div>
                    )}

                    {aadhaarDocStatus === 'rejected' && (
                      <div className="p-2 rounded-lg bg-red-100/70 border border-red-300 text-red-900 text-[11px] flex items-start gap-1.5">
                        <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5" />
                        <span>{aadhaarDocMsg}</span>
                      </div>
                    )}

                    {aadhaarDocStatus === 'idle' && aadhaarFile && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>{aadhaarDocMsg}</span>
                        {aadhaarValid && (
                          <button
                            type="button"
                            onClick={() => void runDocScan('aadhaar', aadhaarFile, aadhaarInput)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer shrink-0"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{lang === 'en' ? 'Scan & Verify' : 'स्कैन और जांचें'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 2. PAN Card */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      panValid && panDocOk
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : panDocStatus === 'rejected'
                          ? 'border-red-300 bg-red-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">2. PAN Card Verification *</span>
                      <span
                        className={`text-[11px] font-semibold flex items-center gap-1 ${
                          panValid && panDocOk
                            ? 'text-emerald-700'
                            : panDocStatus === 'scanning'
                              ? 'text-blue-700'
                              : panDocStatus === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {panDocStatus === 'scanning' && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        {panValid && panDocOk
                          ? '✓ OCR Verified'
                          : panDocStatus === 'scanning'
                            ? 'Scanning...'
                            : panDocStatus === 'rejected'
                              ? '✗ Rejected'
                              : 'Required'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <input
                          type="text"
                          maxLength={10}
                          placeholder="e.g. ABCPE1234F"
                          value={panInput}
                          onChange={(e) => {
                            const next = normalizePan(e.target.value);
                            setPanInput(next);
                            if (panFile && panDocStatus !== 'idle') {
                              setPanDocStatus('idle');
                              setPanDocPct(0);
                              setPanDocMsg(
                                lang === 'en'
                                  ? 'Number changed — click "Re-verify" to match against uploaded file.'
                                  : 'नंबर बदला गया — फ़ाइल से मिलान करने के लिए "दोबारा जांचें" दबाएं।'
                              );
                            }
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono uppercase text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                          required
                        />
                        {panInput.length > 0 && (
                          <span
                            className={`text-[10px] mt-1 block font-medium ${
                              panValid ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {panValid
                              ? '✓ Individual PAN format valid'
                              : '✗ Format: ABCPE1234F (4th letter P)'}
                          </span>
                        )}
                      </div>
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-white hover:border-blue-500 cursor-pointer h-[38px]">
                        <Upload className="w-4 h-4 text-blue-700 shrink-0" />
                        <span className="truncate text-[11px] text-slate-700">
                          {panFileName || 'Upload PAN (JPG/PNG/PDF)'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          className="hidden"
                          onChange={(e) => handleDocUpload(e, 'pan')}
                        />
                      </label>
                    </div>

                    {/* OCR Status / Progress / Re-verify */}
                    {panDocStatus === 'scanning' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-blue-800">
                          <span className="flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{panDocMsg}</span>
                          </span>
                          <span className="font-mono">{panDocPct}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-blue-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 transition-all duration-300"
                            style={{ width: `${panDocPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {panDocStatus === 'verified' && (
                      <div className="p-2 rounded-lg bg-emerald-100/70 border border-emerald-300 text-emerald-900 text-[11px] flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{panDocMsg}</span>
                      </div>
                    )}

                    {panDocStatus === 'rejected' && (
                      <div className="p-2 rounded-lg bg-red-100/70 border border-red-300 text-red-900 text-[11px] flex items-start gap-1.5">
                        <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5" />
                        <span>{panDocMsg}</span>
                      </div>
                    )}

                    {panDocStatus === 'idle' && panFile && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>{panDocMsg}</span>
                        {panValid && (
                          <button
                            type="button"
                            onClick={() => void runDocScan('pan', panFile, panInput)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer shrink-0"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{lang === 'en' ? 'Scan & Verify' : 'स्कैन और जांचें'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3. Aadhaar-Linked Mobile */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      mobileValid && aadhaarLinkedConfirmed
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-blue-700" />
                        <span>3. Aadhaar-Linked Mobile Number *</span>
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          mobileValid && aadhaarLinkedConfirmed
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {mobileValid && aadhaarLinkedConfirmed ? '✓ Ready' : 'Required'}
                      </span>
                    </div>
                    <div className="flex">
                      <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-slate-300 bg-white font-mono text-slate-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="98XXXXXXXX"
                        value={mobileInput}
                        onChange={(e) => setMobileInput(normalizeMobile10(e.target.value))}
                        className="flex-1 px-3 py-2 rounded-r-lg border border-slate-300 bg-white font-mono text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                        required
                      />
                    </div>
                    <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aadhaarLinkedConfirmed}
                        onChange={(e) => setAadhaarLinkedConfirmed(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span>
                        {lang === 'en'
                          ? 'I confirm this mobile number is linked with my Aadhaar Card for OTP verification.'
                          : 'मैं पुष्टि करता/करती हूँ कि यह मोबाइल नंबर ओटीपी सत्यापन के लिए मेरे आधार कार्ड से लिंक है।'}
                      </span>
                    </label>
                  </div>

                  {/* 4. Live Selfie Verification (Anti-Impersonation) */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-3 ${
                      selfieOk
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        4. 5-Step Live Selfie &amp; Liveness Check *
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          selfieOk ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {selfieOk ? '✓ Captured' : 'Required'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {lang === 'en'
                        ? 'Follow the guided sequence: Center Hold → Turn Left → Turn Right → Blink Eyes → Final 2.2s Center Hold for a crisp 3:4 Voter ID portrait.'
                        : 'गाइडेड प्रक्रिया पूरी करें: चेहरा बीच में रखें → बाएं घुमाएं → दाएं घुमाएं → पलक झपकाएं → 2.2 सेकंड सीधा देखें (वोटर आईडी पोर्ट्रेट फोटो)।'}
                    </p>
                    <LiveSelfieCapture
                      lang={lang}
                      mode="selfie"
                      capturedPhoto={liveSelfieDataUrl}
                      onCapture={(url) => setLiveSelfieDataUrl(url)}
                      onClear={() => setLiveSelfieDataUrl('')}
                    />
                  </div>
                </div>

                {(() => {
                  const missingItems: string[] = [];
                  if (fullName.trim().length < 3) {
                    missingItems.push(lang === 'en' ? 'Full Name' : 'पूरा नाम');
                  }
                  if (fatherName.trim().length < 3) {
                    missingItems.push(lang === 'en' ? "Father's Name" : 'पिता का नाम');
                  }
                  if (age < 18 || age > 130) {
                    missingItems.push(lang === 'en' ? 'Age 18+' : 'आयु 18+');
                  }
                  if (!selectedState || !constituencyId) {
                    missingItems.push(lang === 'en' ? 'State & Seat' : 'राज्य व सीट');
                  }
                  if (!aadhaarValid || !aadhaarDocOk) {
                    missingItems.push(lang === 'en' ? 'Aadhaar OCR' : 'आधार OCR');
                  }
                  if (!panValid || !panDocOk) {
                    missingItems.push(lang === 'en' ? 'PAN OCR' : 'पैन OCR');
                  }
                  if (!mobileValid) {
                    missingItems.push(lang === 'en' ? 'Mobile Number' : 'मोबाइल नंबर');
                  }
                  if (!aadhaarLinkedConfirmed) {
                    missingItems.push(
                      lang === 'en' ? 'Aadhaar-linked checkbox' : 'आधार-लिंक सहमति टिक'
                    );
                  }
                  if (!selfieOk) {
                    missingItems.push(lang === 'en' ? '5-Step Selfie' : '5-स्टेप सेल्फी');
                  }
                  if (missingItems.length === 0) return null;
                  return (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>
                          {lang === 'en'
                            ? 'Complete before OTP: '
                            : 'OTP से पहले इन्हें पूरा करें: '}
                        </strong>
                        {missingItems.join(', ')}
                      </span>
                    </div>
                  );
                })()}

                {formError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-2.5 px-5 rounded-lg bg-[#0A2540] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  <span>
                    {verifying
                      ? 'Checking Documents...'
                      : lang === 'en'
                        ? 'Verify Documents & Send OTP'
                        : 'दस्तावेज़ जांचें और ओटीपी भेजें'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {formStep === 'otp' && (
              <div className="py-2">
                <OtpVerificationBox
                  phoneLabel={maskIndianPhone(mobileInput)}
                  lang={lang}
                  title={
                    lang === 'en'
                      ? 'Confirm Aadhaar-Linked Mobile OTP'
                      : 'आधार-लिंक्ड मोबाइल ओटीपी सत्यापित करें'
                  }
                  subtitle={
                    lang === 'en'
                      ? `Documents verified locally. Enter the 6-digit OTP sent to ${maskIndianPhone(mobileInput)} to issue your single Voter ID card.`
                      : `${maskIndianPhone(mobileInput)} पर भेजा गया 6-अंक OTP दर्ज करके अपना एकल वोटर आईडी कार्ड बनाएं।`
                  }
                  verifyLabel={
                    verifying
                      ? lang === 'en'
                        ? 'Creating Voter ID...'
                        : 'वोटर आईडी बन रहा है...'
                      : lang === 'en'
                        ? 'Verify OTP & Create Voter ID'
                        : 'ओटीपी सत्यापित करें और कार्ड बनाएं'
                  }
                  backLabel={lang === 'en' ? 'Back' : 'वापस'}
                  verifying={verifying}
                  onVerified={() => void handleConfirmOtpAndIssueCard()}
                  onBack={() => setFormStep('details')}
                />
              </div>
            )}

            {formStep === 'issued' && issuedVoter && (
              <div className="space-y-4 py-3 text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-slate-900">
                    {lang === 'en'
                      ? 'All Documents Verified — Voter ID Created!'
                      : 'सभी दस्तावेज़ सत्यापित — वोटर आईडी तैयार!'}
                  </h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    Voter ID <strong className="font-mono">{issuedVoter.epicNumber}</strong> is now locked as your single voter account. You cannot register a second ID with the same Aadhaar, PAN, or mobile.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFormStep('details');
                      setFullName('');
                      setFatherName('');
                      setAadhaarInput('');
                      setAadhaarFile(null);
                      setAadhaarFileName('');
                      setAadhaarDocStatus('idle');
                      setAadhaarDocMsg('');
                      setAadhaarDocPct(0);
                      setPanInput('');
                      setPanFile(null);
                      setPanFileName('');
                      setPanDocStatus('idle');
                      setPanDocMsg('');
                      setPanDocPct(0);
                      setMobileInput('');
                      setAadhaarLinkedConfirmed(false);
                      setLiveSelfieDataUrl('');
                      setIssuedVoter(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'en' ? 'Register Another Person' : 'नया पंजीकरण'}
                  </button>
                  <button
                    type="button"
                    onClick={onGoToBooth}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <span>{lang === 'en' ? 'Go to Vote Now' : 'अभी वोट देने जाएं'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Single Voter ID Card Preview */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'en' ? 'Active Digital Voter ID Card' : 'सक्रिय डिजिटल वोटर आईडी कार्ड'}
              </h3>
              <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                ONE ID · ONE VOTER
              </span>
            </div>

            {cardVoter && cardConst ? (
              <>
                <div className="rounded-xl border border-slate-300 overflow-hidden bg-slate-50">
                  <div className="h-1.5 w-full flex">
                    <div className="w-1/3 bg-[#FF9933]" />
                    <div className="w-1/3 bg-white" />
                    <div className="w-1/3 bg-[#138808]" />
                  </div>
                  <div className="bg-[#0A192F] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                        Digital e-Vote India
                      </div>
                      <div className="text-xs font-bold">Digital Voter Identity Card</div>
                    </div>
                    <span className="font-mono text-xs font-bold bg-slate-800 px-2.5 py-1 rounded border border-slate-600 text-amber-300">
                      {cardVoter.epicNumber}
                    </span>
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex items-start gap-3">
                      {cardVoter.avatarUrl ? (
                        <img
                          src={cardVoter.avatarUrl}
                          alt={cardVoter.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-[74px] rounded-lg object-cover object-top border border-slate-300 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-16 rounded-lg bg-slate-200 border border-slate-300 flex items-center justify-center font-bold text-slate-600 text-base shrink-0">
                          {cardVoter.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {cardVoter.name}
                        </div>
                        <div className="text-slate-600">
                          Father/Guardian:{' '}
                          <span className="font-medium text-slate-800">{cardVoter.fatherName}</span>
                        </div>
                        <div className="text-slate-600 font-mono tabular-nums">
                          DOB: {cardVoter.dob} ({cardVoter.age} yrs · {cardVoter.gender})
                        </div>
                        <div className="text-slate-600 font-mono text-[11px]">
                          Mobile: {maskIndianPhone(cardVoter.phone)}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-1 text-[11px] text-slate-600">
                      <div>
                        Area:{' '}
                        <strong className="text-slate-900">
                          {cardConst.name} ({cardConst.code}), {cardConst.state}
                        </strong>
                      </div>
                      <div>
                        Polling Booth:{' '}
                        <span className="text-slate-800">{cardVoter.pollingStation}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="font-mono">
                          Aadhaar: XXXX-XXXX-{cardVoter.aadhaarLast4}
                          {cardVoter.panMasked ? ` · PAN: ${cardVoter.panMasked}` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            cardVoter.hasVoted
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {cardVoter.hasVoted ? 'Already Voted' : 'Can Vote'}
                        </span>
                      </div>
                      {cardVoter.documentsVerified && (
                        <div className="pt-1 text-emerald-700 font-semibold flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Aadhaar, PAN, Mobile &amp; Live Selfie Verified</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={cardSaving}
                    onClick={async () => {
                      setCardSaving(true);
                      try {
                        const ok = await downloadVoterIdCardPng({
                          voter: cardVoter,
                          constituency: cardConst,
                        });
                        if (ok) {
                          setCardSaved(true);
                          setTimeout(() => setCardSaved(false), 2500);
                        }
                      } finally {
                        setCardSaving(false);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {cardSaved ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {cardSaved
                        ? lang === 'en'
                          ? 'Saved Card (PNG)'
                          : 'कार्ड सेव हो गया'
                        : cardSaving
                          ? lang === 'en'
                            ? 'Saving...'
                            : 'सेव हो रहा है...'
                          : lang === 'en'
                            ? 'Download / Print Card'
                            : 'कार्ड डाउनलोड / प्रिंट'}
                    </span>
                  </button>

                  {typeof window !== 'undefined' && window.self === window.top && (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'Print' : 'प्रिंट'}</span>
                    </button>
                  )}

                  {!cardVoter.hasVoted && (
                    <button
                      type="button"
                      onClick={onGoToBooth}
                      className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <span>Go to Vote Now</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-dashed border-slate-300 overflow-hidden bg-slate-50">
                  <div className="h-1.5 w-full flex">
                    <div className="w-1/3 bg-[#FF9933]" />
                    <div className="w-1/3 bg-white" />
                    <div className="w-1/3 bg-[#138808]" />
                  </div>
                  <div className="bg-[#0A192F] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                        Digital e-Vote India
                      </div>
                      <div className="text-xs font-bold">Live Voter ID Preview</div>
                    </div>
                    <span className="font-mono text-[11px] font-bold bg-slate-800 px-2.5 py-1 rounded border border-slate-600 text-slate-300">
                      PENDING
                    </span>
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex items-start gap-3">
                      {liveSelfieDataUrl ? (
                        <img
                          src={liveSelfieDataUrl}
                          alt="Live Selfie Preview"
                          className="w-14 h-[74px] rounded-lg object-cover object-top border border-emerald-400 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-[74px] rounded-lg bg-slate-200 border border-dashed border-slate-400 flex items-center justify-center font-bold text-slate-500 text-[10px] text-center px-1 shrink-0">
                          {fullName.trim() ? fullName.trim().slice(0, 2).toUpperCase() : 'PHOTO'}
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {fullName.trim() ||
                            (lang === 'en' ? 'Your Name (Enter in Form-6)' : 'आपका नाम (फॉर्म-6 में भरें)')}
                        </div>
                        <div className="text-slate-600 truncate">
                          Father/Guardian:{' '}
                          <span className="font-medium text-slate-800">
                            {fatherName.trim() || '—'}
                          </span>
                        </div>
                        <div className="text-slate-600 font-mono tabular-nums">
                          DOB: {dob} ({age} yrs · {gender})
                        </div>
                        <div className="text-slate-600 font-mono text-[11px]">
                          Mobile: {mobileInput ? maskIndianPhone(mobileInput) : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-1 text-[11px] text-slate-600">
                      <div>
                        Area:{' '}
                        <strong className="text-slate-900">
                          {draftConst
                            ? `${draftConst.name} (${draftConst.code}), ${draftConst.state}`
                            : lang === 'en'
                              ? 'Select State & Constituency in Form-6'
                              : 'फॉर्म-6 में अपना राज्य व क्षेत्र चुनें'}
                        </strong>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="font-mono">
                          Verification: {verifiedCount}/4 Ready
                        </span>
                        <span className="px-2 py-0.5 rounded font-semibold bg-amber-100 text-amber-900">
                          Not Issued Yet
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {lang === 'en'
                    ? 'No default voter is shown. Complete Form-6 with your own name, constituency, documents, OTP, and live selfie to issue your Voter ID card.'
                    : 'कोई डिफ़ॉल्ट वोटर नहीं दिखाया गया है। अपना वोटर कार्ड बनाने के लिए फॉर्म-6 में अपना नाम, क्षेत्र, दस्तावेज़, ओटीपी और लाइव सेल्फी पूरी करें।'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Compare Candidates */}
      {subTab === 'kyc' && (
        <div className="space-y-5">
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-blue-700" />
                <span>
                  {lang === 'en'
                    ? 'Select State / UT & Lok Sabha Constituency (543 Seats):'
                    : 'राज्य / केंद्र शासित प्रदेश और लोकसभा क्षेत्र चुनें (543 सीटें):'}
                </span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {kycConstituency.code} · {kycConstituency.state}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {lang === 'en' ? 'State / Union Territory (28 + 8)' : 'राज्य / केंद्र शासित प्रदेश'}
                </label>
                <select
                  value={kycState}
                  onChange={(e) => {
                    const nextState = e.target.value;
                    setKycState(nextState);
                    const firstInState = constituencies.find((c) => c.state === nextState);
                    if (firstInState) setKycConstId(firstInState.id);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  {ALL_INDIA_STATES.map((st) => (
                    <option key={st.state} value={st.state}>
                      {st.state} ({st.seatCount} {st.seatCount === 1 ? 'Seat' : 'Seats'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {lang === 'en' ? 'Parliamentary Constituency' : 'लोकसभा निर्वाचन क्षेत्र'}
                </label>
                <select
                  value={kycConstId}
                  onChange={(e) => setKycConstId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  {kycStateConstituencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Scale className="w-4 h-4 text-blue-700 shrink-0" />
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  {kycConstituency.name} ({kycConstituency.code}) · Candidate Comparison
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                {kycCandidates.length} Candidates
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Candidate &amp; Party</th>
                    <th className="py-3 px-4 font-mono">Age</th>
                    <th className="py-3 px-4">Education</th>
                    <th className="py-3 px-4 font-mono">Total Assets</th>
                    <th className="py-3 px-4 font-mono">Police Cases</th>
                    <th className="py-3 px-4">Main Promises / Work Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kycCandidates.map((cand) => (
                    <tr key={cand.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded border border-slate-200 p-1 flex items-center justify-center shrink-0 bg-white">
                            <PartySymbol symbol={cand.partySymbol} className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{cand.name}</div>
                            <div className="text-slate-500 text-[11px]">{cand.party}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                        {cand.age} yrs
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 max-w-[200px]">{cand.education}</td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {cand.declaredAssets}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums">
                        {cand.criminalCases === 0 ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                            0 Clean Record
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-semibold text-[11px]">
                            {cand.criminalCases} Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-xs leading-relaxed">
                        {cand.manifestoHighlight}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Booth Complaints */}
      {subTab === 'grievance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGrievanceSubmit}
            className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-amber-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Report a Polling Booth Problem</h3>
                <p className="text-[11px] text-slate-500">
                  Your complaint goes straight to the Election Officer in Results &amp; Admin
                </p>
              </div>
            </div>

            {grievanceError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                {grievanceError}
              </div>
            )}

            {grievanceSuccessId && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                Complaint submitted! Tracking ID:{' '}
                <strong className="font-mono">{grievanceSuccessId}</strong>. The officer can resolve it in Results &amp; Admin.
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Voter Name &amp; ID</label>
                <input
                  type="text"
                  disabled
                  value={
                    activeVoter
                      ? `${activeVoter.name} (${activeVoter.epicNumber})`
                      : lang === 'en'
                        ? 'Not registered yet — complete Form-6 first'
                        : 'पहले फॉर्म-6 में पंजीकरण करें'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 font-mono"
                />
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    State / Union Territory
                  </label>
                  <select
                    value={grievanceState}
                    onChange={(e) => {
                      const nextState = e.target.value;
                      setGrievanceState(nextState);
                      const firstInState = constituencies.find((c) => c.state === nextState);
                      if (firstInState) setGrievanceConstId(firstInState.id);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                  >
                    {ALL_INDIA_STATES.map((st) => (
                      <option key={st.state} value={st.state}>
                        {st.state} ({st.seatCount})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lok Sabha Constituency
                  </label>
                  <select
                    value={grievanceConstId}
                    onChange={(e) => setGrievanceConstId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                  >
                    {grievanceStateConstituencies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Polling Booth Name</label>
                <input
                  type="text"
                  value={grievanceBooth}
                  onChange={(e) => setGrievanceBooth(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Problem Type</label>
                <select
                  value={grievanceCategory}
                  onChange={(e) =>
                    setGrievanceCategory(e.target.value as CitizenGrievance['category'])
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                >
                  <option value="EVM / VVPAT Display Issue">EVM / VVPAT Machine Issue</option>
                  <option value="Model Code of Conduct (MCC) Violation">
                    Election Rule Violation Near Booth
                  </option>
                  <option value="Electoral Roll / Name Issue">Voter List / Name Problem</option>
                  <option value="Polling Queue & Accessibility">
                    Long Queue / Drinking Water / Ramp Facility
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Write Your Complaint *
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe the issue at the polling booth in simple words..."
                  value={grievanceDesc}
                  onChange={(e) => setGrievanceDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white font-semibold cursor-pointer"
              >
                Submit Complaint
              </button>
            </div>
          </form>

          {/* Complaint Status List */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Submitted Booth Complaints ({grievances.length})
              </h3>
              <span className="text-[11px] font-mono text-slate-500">Live Status</span>
            </div>

            <div className="divide-y divide-slate-100">
              {grievances.map((g) => {
                const c = constituencies.find((item) => item.id === g.constituencyId);
                return (
                  <div key={g.id} className="p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{g.trackingId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-blue-900">{g.category}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          g.status === 'Resolved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        {g.status === 'Resolved' ? 'Solved by Officer' : 'Open — Under Check'}
                      </span>
                    </div>

                    <p className="text-slate-700">{g.description}</p>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        Area: <strong>{c ? `${c.name} (${c.code})` : g.constituencyId}</strong>
                      </span>
                      <span>·</span>
                      <span>Booth: {g.boothName}</span>
                      <span>·</span>
                      <span className="font-mono">Voter ID: {g.epicNumber}</span>
                    </div>

                    {g.officerRemark && (
                      <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-950">
                        <strong>Officer Reply:</strong> {g.officerRemark}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

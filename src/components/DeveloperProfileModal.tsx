import React from 'react';
import { Language } from '../types/election';
import { abhinandanPhoto } from '../data/imageAssets';
import {
  Mail,
  Building2,
  Calendar,
  CheckCircle2,
  X,
  Code2,
  ShieldCheck,
  Award,
} from 'lucide-react';

interface DeveloperProfileModalProps {
  lang: Language;
  onClose: () => void;
}

export const DeveloperProfileModal: React.FC<DeveloperProfileModalProps> = ({
  lang,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-2xl border border-slate-200 shadow-xl overflow-hidden my-2 sm:my-6">
        {/* Header */}
        <div className="bg-[#0A192F] text-white p-4 sm:p-6 flex items-start justify-between gap-3 sm:gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <img
              src={abhinandanPhoto}
              alt="Abhinandan Kumar"
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl object-cover border-2 border-amber-400/70 shrink-0"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-amber-300">
                {lang === 'en' ? 'About This Project & Developer' : 'प्रोजेक्ट एवं डेवलपर परिचय'}
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight mt-0.5 truncate">
                Abhinandan Kumar
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                BCA Final Year Student · GL Bajaj Institute of Technology &amp; Management
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Details */}
        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-slate-500 font-medium">Project Name</div>
              <div className="font-bold text-slate-900 text-sm">
                Digital e-Vote Online Indian Voting System
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-slate-500 font-medium">Developed By</div>
              <div className="font-bold text-slate-900 text-sm">Abhinandan Kumar</div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-slate-500 font-medium flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span>College / Institute</span>
              </div>
              <div className="font-semibold text-slate-900">
                GL Bajaj Institute of Technology &amp; Management
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-slate-500 font-medium flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span>Course &amp; Academic Year</span>
              </div>
              <div className="font-semibold text-slate-900 font-mono tabular-nums">
                BCA Final Year · 2024–2027
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-slate-500 font-medium flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Email Address</span>
                </div>
                <a
                  href="mailto:abhinandan1450@gmail.com"
                  className="font-mono font-semibold text-blue-700 hover:underline text-sm break-all"
                >
                  abhinandan1450@gmail.com
                </a>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-slate-500 font-medium flex items-center sm:justify-end gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Technologies Used</span>
                </div>
                <div className="font-mono text-slate-800 font-semibold">
                  React · TypeScript · Tailwind CSS · Python FastAPI · SQL · SHA-256
                </div>
              </div>
            </div>
          </div>

          {/* Phase 1 & Phase 2 Summary in Simple Words */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600 shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Key Features Built in This Project
                </h3>
              </div>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="p-4 space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Core Voting System (Phase 1)</span>
                </div>
                <p className="text-slate-600 pl-6 leading-relaxed">
                  3-step voter identity check (Voter ID + Aadhaar last 4 + dynamic 6-digit OTP with 60s expiry &amp; 3-attempt limit + 5-step Live Face &amp; Blink check), Electronic Voting Machine (EVM) with NOTA option, 7-second VVPAT paper slip preview, and printable PNG digital vote receipt.
                </p>
              </div>

              <div className="p-4 space-y-2 bg-emerald-50/40">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Voter Services, Security &amp; All-India Modules (Phase 2)</span>
                </div>
                <ul className="pl-6 space-y-1.5 text-slate-700 list-disc list-inside">
                  <li>
                    <strong>All-India 543 Lok Sabha Seats (28 States + 8 UTs):</strong> Cascading State and Constituency dropdowns across Form-6, Candidate Comparison, Complaints, and Results &amp; Admin.
                  </li>
                  <li>
                    <strong>Form-6 with 4-Pass Aadhaar &amp; PAN OCR:</strong> Validates official Verhoeff checksum &amp; Individual PAN format, scans uploaded cards/PDFs (adaptive binarization + digit-band OCR), and blocks resumes or mismatched documents.
                  </li>
                  <li>
                    <strong>5-Step Guided Live Selfie &amp; Liveness Check:</strong> Enforces Center Hold → Turn Left → Turn Right → Blink Eyes → 2.2s Final Hold via MediaPipe FaceLandmarker and crops a 3:4 Voter ID portrait.
                  </li>
                  <li>
                    <strong>Printable PNG Voter ID Card &amp; Vote Receipt:</strong> Generates high-resolution PNG downloads directly in the browser so saving/printing works even inside embedded previews.
                  </li>
                  <li>
                    <strong>Compare Candidates &amp; Booth Complaints:</strong> Voters compare age, education, assets, and manifesto promises, report booth problems, and track officer replies.
                  </li>
                  <li>
                    <strong>EVM vs Paper Slip Match, Tamper Check &amp; Secret Ballot:</strong> Matches EVM counts with VVPAT slips, declares final winners, verifies SHA-256 receipt integrity, and prevents double voting or duplicate Aadhaar/PAN registration.
                  </li>
                </ul>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">
            GL Bajaj Institute of Technology &amp; Management · Greater Noida
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer shrink-0"
          >
            {lang === 'en' ? 'Close' : 'बंद करें'}
          </button>
        </div>
      </div>
    </div>
  );
};

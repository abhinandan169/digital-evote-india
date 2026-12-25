import React from 'react';
import { AppTab, Language, Voter } from '../types/election';
import { Languages, UserCheck, RotateCcw, GraduationCap } from 'lucide-react';
import sealImg from '../assets/images/vote_india_seal_1792680836206.jpg';

interface HeaderProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  lang: Language;
  onToggleLang: () => void;
  activeVoter: Voter | null;
  onOpenDeveloperModal: () => void;
  onResetDemo: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  lang,
  onToggleLang,
  activeVoter,
  onOpenDeveloperModal,
  onResetDemo,
}) => {
  const navItems: { id: AppTab; labelEn: string; labelHi: string }[] = [
    { id: 'booth', labelEn: 'Voting Booth', labelHi: 'मतदान केंद्र' },
    { id: 'services', labelEn: 'Voter Services', labelHi: 'मतदाता सेवाएं' },
    { id: 'verify', labelEn: 'Check Receipt', labelHi: 'रसीद जांचें' },
    { id: 'admin', labelEn: 'Results & Admin', labelHi: 'परिणाम एवं एडमिन' },
    { id: 'security', labelEn: 'Security Check', labelHi: 'सुरक्षा जांच' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#0A192F] border-b border-slate-800 text-white shadow-sm">
      {/* Tricolor top bar */}
      <div className="h-1 w-full flex">
        <div className="h-full w-1/3 bg-[#FF9933]" />
        <div className="h-full w-1/3 bg-white" />
        <div className="h-full w-1/3 bg-[#138808]" />
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14 sm:h-16">
          {/* App title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <img
              src={sealImg}
              alt="National Emblem"
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-amber-400/40 shrink-0"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <button
              type="button"
              onClick={() => onSelectTab('booth')}
              className="text-left group cursor-pointer focus:outline-none min-w-0"
            >
              <div className="text-sm sm:text-base font-bold tracking-tight text-white group-hover:text-amber-300 transition-colors whitespace-nowrap">
                {lang === 'en' ? 'Digital e-Vote' : 'डिजिटल ई-वोट'}
              </div>
              <div className="hidden sm:block text-[10px] lg:text-[11px] text-slate-300 tracking-wider uppercase font-medium whitespace-nowrap">
                {lang === 'en' ? 'Online Indian Voting System' : 'ऑनलाइन भारतीय मतदान प्रणाली'}
              </div>
            </button>
          </div>

          {/* Main navigation */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-6 text-xs xl:text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
                  currentTab === item.id
                    ? 'text-amber-400 border-b-2 border-amber-400 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {lang === 'en' ? item.labelEn : item.labelHi}
              </button>
            ))}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDeveloperModal}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border border-amber-500/40 hover:border-amber-400 bg-amber-500/10 text-amber-300 transition-colors whitespace-nowrap cursor-pointer"
              title="About Project & Developer"
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {lang === 'en' ? 'About Project' : 'प्रोजेक्ट जानकारी'}
              </span>
              <span className="sm:hidden">{lang === 'en' ? 'About' : 'परिचय'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md border border-slate-700 hover:border-slate-500 bg-slate-800/80 text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              title="Switch English / Hindi"
            >
              <Languages className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            {activeVoter ? (
              <div
                className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-md bg-slate-800/90 border border-slate-600 text-white whitespace-nowrap"
                title={`${activeVoter.name} (${activeVoter.epicNumber})`}
              >
                {activeVoter.avatarUrl ? (
                  <img
                    src={activeVoter.avatarUrl}
                    alt={activeVoter.name}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 sm:w-5 sm:h-5 rounded-full object-cover object-top border border-amber-400/60 shrink-0"
                  />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                <span className="hidden md:inline">{activeVoter.name.split(' ')[0]}</span>
                <span className="text-[10px] text-amber-300 font-mono">
                  {activeVoter.hasVoted
                    ? lang === 'en'
                      ? 'Voted'
                      : 'मतदान पूर्ण'
                    : activeVoter.epicNumber}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSelectTab('services')}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md bg-emerald-700 hover:bg-emerald-600 text-white whitespace-nowrap cursor-pointer transition-colors"
                title="Create your Voter ID via Form-6"
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {lang === 'en' ? 'Register Voter ID' : 'पंजीकरण करें'}
                </span>
                <span className="sm:hidden">{lang === 'en' ? 'Form-6' : 'फॉर्म-6'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetDemo}
              title="Reset Demo"
              aria-label="Reset Demo"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-slate-300 hover:text-white hover:bg-slate-800 rounded-md border border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{lang === 'en' ? 'Reset' : 'रीसेट'}</span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet navigation */}
        <div className="flex lg:hidden items-center gap-4 sm:gap-6 overflow-x-auto py-2 border-t border-slate-800 text-xs font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 px-1 transition-colors cursor-pointer ${
                currentTab === item.id
                  ? 'text-amber-400 border-b-2 border-amber-400 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {lang === 'en' ? item.labelEn : item.labelHi}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};

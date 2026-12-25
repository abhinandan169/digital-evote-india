import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { VoterAuth } from './components/VoterAuth';
import { EVMUnit } from './components/EVMUnit';
import { VoteConfirmation } from './components/VoteConfirmation';
import { VoterServicesPortal } from './components/VoterServicesPortal';
import { AdminDashboard } from './components/AdminDashboard';
import { ReceiptVerifier } from './components/ReceiptVerifier';
import { SecurityLedger } from './components/SecurityLedger';
import { DeveloperProfileModal } from './components/DeveloperProfileModal';
import {
  CONSTITUENCIES,
  CANDIDATES,
  INITIAL_VOTERS,
  INITIAL_POLLING_BOOTHS,
  INITIAL_GRIEVANCES,
  getCandidatesForConstituency,
} from './data/electionData';
import {
  AppTab,
  AuditEventType,
  AuditLog,
  Candidate,
  CitizenGrievance,
  Constituency,
  ElectionPollStatus,
  Language,
  VoteRecord,
  Voter,
} from './types/election';
import { computeMerkleRoot, GENESIS_BLOCK_HASH } from './utils/crypto';
import { clearDocumentLocks } from './utils/documentValidation';
import { evoteApi } from './utils/api';
import fingerImg from './assets/images/india_evote_finger_1792680836976.jpg';
import sealImg from './assets/images/vote_india_seal_1792680836206.jpg';
import { Lock, Award, ArrowRight } from 'lucide-react';

const ACTIVE_VOTER_STORAGE_KEY = 'evote_active_voter_v1';

function loadSavedVoter(): Voter | null {
  try {
    const raw = localStorage.getItem(ACTIVE_VOTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Voter;
    if (
      parsed &&
      parsed.id !== INITIAL_VOTERS[0].id &&
      parsed.epicNumber &&
      parsed.constituencyId
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [currentTab, setCurrentTab] = useState<AppTab>('booth');
  const [votingStage, setVotingStage] = useState<'auth' | 'evm' | 'receipt'>('auth');
  const [hasCustomVoter, setHasCustomVoter] = useState<boolean>(() => Boolean(loadSavedVoter()));
  const [activeVoter, setActiveVoter] = useState<Voter>(
    () => loadSavedVoter() || { ...INITIAL_VOTERS[0] }
  );
  const [isDeveloperModalOpen, setIsDeveloperModalOpen] = useState(false);
  const [verificationQueryId, setVerificationQueryId] = useState('');

  const [pollStatus, setPollStatus] = useState<ElectionPollStatus>('LIVE');
  const [reconciledBoothIds, setReconciledBoothIds] = useState<string[]>(['booth_gbn_052']);
  const [grievances, setGrievances] = useState<CitizenGrievance[]>(INITIAL_GRIEVANCES);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([
    {
      id: 'log_01',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      eventType: 'TAMPER_CHECK',
      actor: 'Booth Officer 1',
      details: 'EVM machine BU-01 and VVPAT paper slip box checked and ready for voting.',
      checksum: 'e3b0c44298fc1c14',
      status: 'Nominal',
    },
    {
      id: 'log_02',
      timestamp: new Date(Date.now() - 2400000).toISOString(),
      eventType: 'LEDGER_SYNC',
      actor: 'Security Monitor',
      details: 'All 4 election servers (Delhi, Hyderabad, Mumbai, Kolkata) connected and synced.',
      checksum: GENESIS_BLOCK_HASH.slice(0, 16),
      status: 'Nominal',
    },
  ]);

  const [voteRecords, setVoteRecords] = useState<VoteRecord[]>([]);
  const [lastReceipt, setLastReceipt] = useState<{
    receiptId: string;
    timestamp: string;
    candidate: Candidate;
    constituency: Constituency;
    voteHash: string;
    vvpatSlipNumber: string;
  } | null>(null);

  const currentConstituency =
    CONSTITUENCIES.find((c) => c.id === activeVoter.constituencyId) || CONSTITUENCIES[0];
  const currentCandidates = getCandidatesForConstituency(currentConstituency.id);

  // If the selected voter already voted, show their receipt screen directly
  useEffect(() => {
    if (activeVoter?.hasVoted && activeVoter.receiptId && currentConstituency) {
      const existing = voteRecords.find((r) => r.receiptId === activeVoter.receiptId);
      if (existing) {
        const cand =
          currentCandidates.find((c) => c.id === existing.candidateId) ||
          CANDIDATES.find((c) => c.id === existing.candidateId) ||
          currentCandidates[0];
        setLastReceipt({
          receiptId: existing.receiptId,
          timestamp: existing.timestamp,
          candidate: cand,
          constituency: currentConstituency,
          voteHash: existing.voteHash,
          vvpatSlipNumber: existing.vvpatSlipNumber,
        });
        setVotingStage('receipt');
        return;
      }
    }
    setVotingStage('auth');
  }, [activeVoter]);

  // Keep user's own created voter saved locally in their browser
  useEffect(() => {
    if (!hasCustomVoter) return;
    try {
      localStorage.setItem(ACTIVE_VOTER_STORAGE_KEY, JSON.stringify(activeVoter));
    } catch {
      // ignore storage quota errors
    }
  }, [activeVoter, hasCustomVoter]);

  // Connect to FastAPI backend when available (Vercel serverless or local uvicorn)
  useEffect(() => {
    let active = true;
    void (async () => {
      const healthy = await evoteApi.checkHealth();
      if (!healthy || !active) return;

      const [remoteGrievances, remoteLogs, remoteBallots] = await Promise.all([
        evoteApi.listGrievances(),
        evoteApi.listAuditLogs(),
        evoteApi.listPublicBallots(),
      ]);
      if (!active) return;
      if (remoteGrievances && remoteGrievances.length > 0) setGrievances(remoteGrievances);
      if (remoteLogs && remoteLogs.length > 0) setAuditLogs(remoteLogs);
      if (remoteBallots && remoteBallots.length > 0) setVoteRecords(remoteBallots);
    })();
    return () => {
      active = false;
    };
  }, []);

  const appendAuditLog = (
    eventType: AuditEventType,
    actor: string,
    details: string,
    checksum: string,
    status: 'Nominal' | 'Alert' = 'Nominal'
  ) => {
    const entry: AuditLog = {
      id: `log_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      eventType,
      actor,
      details,
      checksum,
      status,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const handleAuthenticated = () => {
    if (!activeVoter) return;
    appendAuditLog(
      'BIOMETRIC_PASS',
      activeVoter.name,
      `Voter ID, OTP, and live camera verified for ${activeVoter.epicNumber}. EVM machine unlocked.`,
      Math.random().toString(16).slice(2, 10)
    );
    setVotingStage('evm');
  };

  const handleVoteCast = async (receipt: {
    receiptId: string;
    timestamp: string;
    candidate: Candidate;
    constituency: Constituency;
    voteHash: string;
    vvpatSlipNumber: string;
  }) => {
    let finalReceipt = receipt;
    let nextHeight = 1001 + voteRecords.length;
    const prevHash = voteRecords[0]?.voteHash || GENESIS_BLOCK_HASH;
    let merkleRoot = await computeMerkleRoot([receipt.voteHash, ...voteRecords.map((r) => r.voteHash)]);

    // Persist vote to FastAPI + SQL database when backend is live
    const apiRes = await evoteApi.castBallot({
      epic_number: activeVoter.epicNumber,
      constituency_id: receipt.constituency.id,
      constituency_name: receipt.constituency.name,
      constituency_code: receipt.constituency.code,
      candidate_id: receipt.candidate.id,
      candidate_name: receipt.candidate.name,
      booth_id: activeVoter.pollingStation || receipt.constituency.name,
    });
    if (apiRes.ok) {
      finalReceipt = {
        ...receipt,
        receiptId: apiRes.data.receipt_id,
        timestamp: apiRes.data.timestamp,
        voteHash: apiRes.data.vote_hash,
        vvpatSlipNumber: apiRes.data.vvpat_slip_number,
      };
      nextHeight = apiRes.data.block_height;
      merkleRoot = apiRes.data.merkle_root || merkleRoot;
    }

    // Lock this single voter ID as voted so it cannot vote twice
    setActiveVoter((prev) => ({
      ...prev,
      hasVoted: true,
      votedAt: finalReceipt.timestamp,
      receiptId: finalReceipt.receiptId,
    }));

    const record: VoteRecord = {
      receiptId: finalReceipt.receiptId,
      timestamp: finalReceipt.timestamp,
      constituencyId: finalReceipt.constituency.id,
      candidateId: finalReceipt.candidate.id,
      voteHash: finalReceipt.voteHash,
      vvpatSlipNumber: finalReceipt.vvpatSlipNumber,
      boothId: activeVoter.pollingStation || finalReceipt.constituency.name,
      verificationStatus: 'Secured & Counted',
      blockHeight: nextHeight,
      prevBlockHash: prevHash,
      merkleRoot,
    };
    setVoteRecords((prev) => [record, ...prev]);

    appendAuditLog(
      'VOTE_CAST',
      `Voter (${finalReceipt.voteHash.slice(0, 8)})`,
      `Paper slip ${finalReceipt.vvpatSlipNumber} printed and vote saved in ${finalReceipt.constituency.name}.`,
      finalReceipt.voteHash.slice(0, 16)
    );

    setLastReceipt(finalReceipt);
    setVotingStage('receipt');
  };

  const handleRegisterVoter = (newVoter: Voter) => {
    setHasCustomVoter(true);
    setActiveVoter(newVoter);
    setLastReceipt(null);
    appendAuditLog(
      'FORM6_ENROLLED',
      'Document Verification Desk',
      `New 18+ voter ${newVoter.name} verified (Aadhaar, PAN, Mobile OTP). Single Voter ID ${newVoter.epicNumber} issued.`,
      newVoter.epicNumber.toLowerCase()
    );
  };

  const handleGoToBooth = () => {
    setCurrentTab('booth');
  };

  const handleSubmitGrievance = (grievance: CitizenGrievance) => {
    setGrievances((prev) => [grievance, ...prev]);
    appendAuditLog(
      'GRIEVANCE_UPDATE',
      grievance.epicNumber,
      `Booth complaint ${grievance.trackingId} submitted under "${grievance.category}".`,
      grievance.trackingId.toLowerCase()
    );
    void evoteApi.submitGrievance({
      reporter_name: grievance.reporterName,
      epic_number: grievance.epicNumber,
      constituency_id: grievance.constituencyId,
      booth_name: grievance.boothName,
      category: grievance.category,
      description: grievance.description,
    }).then((res) => {
      if (res.ok) {
        setGrievances((prev) =>
          prev.map((item) =>
            item.id === grievance.id
              ? { ...item, id: res.id, trackingId: res.trackingId }
              : item
          )
        );
      }
    });
  };

  const handleResolveGrievance = (grievanceId: string, remark: string) => {
    const target = grievances.find((g) => g.id === grievanceId);
    setGrievances((prev) =>
      prev.map((g) =>
        g.id === grievanceId
          ? {
              ...g,
              status: 'Resolved',
              officerRemark: remark,
              resolvedAt: new Date().toISOString(),
            }
          : g
      )
    );
    if (target) {
      void evoteApi.resolveGrievance(target.trackingId, remark);
      appendAuditLog(
        'GRIEVANCE_UPDATE',
        'Election Officer',
        `Complaint ${target.trackingId} solved: ${remark}`,
        target.trackingId.toLowerCase()
      );
    }
  };

  const handleTogglePollStatus = () => {
    const nextStatus: ElectionPollStatus =
      pollStatus === 'LIVE' ? 'CLOSED_DECLARED' : 'LIVE';
    setPollStatus(nextStatus);
    appendAuditLog(
      'POLL_STATUS',
      'Election Officer',
      nextStatus === 'CLOSED_DECLARED'
        ? 'Voting stopped and final winner declared.'
        : 'Voting opened again by Election Officer.',
      Math.random().toString(16).slice(2, 12)
    );
  };

  const handleReconcileBooth = (boothId: string) => {
    if (reconciledBoothIds.includes(boothId)) return;
    setReconciledBoothIds((prev) => [...prev, boothId]);
    const booth = INITIAL_POLLING_BOOTHS.find((b) => b.id === boothId);
    appendAuditLog(
      'VVPAT_RECONCILED',
      'Counting Hall',
      `Paper slips matched 100% with EVM votes at ${booth?.name || boothId} (0 difference).`,
      Math.random().toString(16).slice(2, 12)
    );
  };

  const handleReconcileAllBooths = () => {
    setReconciledBoothIds(INITIAL_POLLING_BOOTHS.map((b) => b.id));
    appendAuditLog(
      'VVPAT_RECONCILED',
      'Counting Hall',
      `EVM votes and paper slips matched 100% across all ${INITIAL_POLLING_BOOTHS.length} polling booths.`,
      Math.random().toString(16).slice(2, 12)
    );
  };

  const handleResetDemo = () => {
    setHasCustomVoter(false);
    setActiveVoter({
      ...INITIAL_VOTERS[0],
      hasVoted: false,
      votedAt: undefined,
      receiptId: undefined,
    });
    try {
      localStorage.removeItem(ACTIVE_VOTER_STORAGE_KEY);
    } catch {
      // ignore
    }
    clearDocumentLocks();
    void evoteApi.resetDemo();
    setVoteRecords([]);
    setLastReceipt(null);
    setPollStatus('LIVE');
    setVotingStage('auth');
  };

  const handleNavigateToVerify = (receiptId: string) => {
    setVerificationQueryId(receiptId);
    setCurrentTab('verify');
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8FAFC] text-slate-900 flex flex-col font-sans selection:bg-amber-100 selection:text-amber-900">
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          if (tab === 'booth' && activeVoter?.hasVoted && lastReceipt) {
            setVotingStage('receipt');
          }
        }}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
        activeVoter={activeVoter}
        onOpenDeveloperModal={() => setIsDeveloperModalOpen(true)}
        onResetDemo={handleResetDemo}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
        {/* Voting Booth */}
        {currentTab === 'booth' && (
          <div className="space-y-5 sm:space-y-6">
            {votingStage === 'auth' && (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
                  <div className="md:col-span-7 p-4 sm:p-6 md:p-8 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-700">
                        <span>
                          {lang === 'en' ? 'INDIAN GENERAL ELECTIONS' : 'भारतीय आम चुनाव'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600 font-mono">LOK SABHA</span>
                      </div>
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2540] tracking-tight leading-tight">
                        {lang === 'en'
                          ? 'Digital e-Vote Online Indian Voting System'
                          : 'डिजिटल ई-वोट ऑनलाइन भारतीय मतदान प्रणाली'}
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-xl">
                        {lang === 'en'
                          ? 'Simple and safe online voting system with 3-step voter identity check, EVM machine with 7-second VVPAT paper slip, digital vote receipt, and live election counting.'
                          : 'सुरक्षित और सरल ऑनलाइन मतदान प्रणाली — 3-स्तरीय मतदाता पहचान जांच, 7-सेकंड VVPAT पेपर पर्ची और डिजिटल वोट रसीद के साथ।'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-600 border-t border-slate-100">
                      <div>
                        <span className="text-slate-400">
                          {lang === 'en' ? 'Selected Voter: ' : 'चयनित मतदाता: '}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {hasCustomVoter
                            ? activeVoter.name
                            : lang === 'en'
                              ? 'Not set yet'
                              : 'अभी सेट नहीं'}
                        </span>
                      </div>
                      <span className="text-slate-300">·</span>
                      <div>
                        <span className="text-slate-400">
                          {lang === 'en' ? 'Voting Area: ' : 'मतदान क्षेत्र: '}
                        </span>
                        {hasCustomVoter ? (
                          <span className="font-semibold text-blue-900">
                            {currentConstituency.name} ({currentConstituency.code})
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCurrentTab('services')}
                            className="font-semibold text-blue-900 hover:underline cursor-pointer"
                          >
                            {lang === 'en' ? 'Set in Form-6' : 'फॉर्म-6 में चुनें'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Banner Image */}
                  <div className="md:col-span-5 relative min-h-[180px] bg-slate-900 overflow-hidden">
                    <img
                      src={fingerImg}
                      alt="Indian Voter Finger with Ink"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center filter brightness-95"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end p-4">
                      <div className="text-white text-xs">
                        <div className="font-bold">Every Vote Matters · हर वोट महत्वपूर्ण है</div>
                        <div className="text-[11px] text-slate-300">
                          Private Vote · 7s Paper Slip · Instant Receipt
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Voting Closed Notice */}
            {pollStatus === 'CLOSED_DECLARED' && votingStage !== 'receipt' ? (
              <div className="bg-white rounded-xl border border-amber-300 p-6 sm:p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-xl mx-auto">
                  <h2 className="text-lg font-bold text-slate-900">
                    Voting Closed — Final Winner Declared
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    The Election Officer has stopped voting and declared the final election results. New votes cannot be cast right now.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setCurrentTab('admin')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-amber-400" />
                    <span>See Election Winner</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePollStatus}
                    className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    Start Voting Again
                  </button>
                </div>
              </div>
            ) : (
              <>
                {votingStage === 'auth' && (
                  <VoterAuth
                    voter={activeVoter}
                    constituency={currentConstituency}
                    lang={lang}
                    onAuthenticated={handleAuthenticated}
                  />
                )}

                {votingStage === 'evm' && (
                  <EVMUnit
                    candidates={currentCandidates}
                    constituency={currentConstituency}
                    voter={activeVoter}
                    lang={lang}
                    onVoteCast={handleVoteCast}
                    onCancel={() => setVotingStage('auth')}
                  />
                )}

                {votingStage === 'receipt' && lastReceipt && (
                  <VoteConfirmation
                    receipt={lastReceipt}
                    voter={activeVoter}
                    lang={lang}
                    onNavigateToVerify={handleNavigateToVerify}
                    onDone={() => setCurrentTab('services')}
                  />
                )}

                {votingStage === 'receipt' && !lastReceipt && (
                  <VoterAuth
                    voter={activeVoter}
                    constituency={currentConstituency}
                    lang={lang}
                    onAuthenticated={handleAuthenticated}
                  />
                )}
              </>
            )}
          </div>
        )}

        {/* Voter Services */}
        {currentTab === 'services' && (
          <VoterServicesPortal
            constituencies={CONSTITUENCIES}
            candidates={CANDIDATES}
            grievances={grievances}
            activeVoter={activeVoter}
            lang={lang}
            onRegisterVoter={handleRegisterVoter}
            onGoToBooth={handleGoToBooth}
            onSubmitGrievance={handleSubmitGrievance}
          />
        )}

        {/* Check Receipt */}
        {currentTab === 'verify' && (
          <ReceiptVerifier
            records={voteRecords}
            constituencies={CONSTITUENCIES}
            initialReceiptId={verificationQueryId}
            lang={lang}
          />
        )}

        {/* Results & Admin */}
        {currentTab === 'admin' && (
          <AdminDashboard
            constituencies={CONSTITUENCIES}
            candidates={CANDIDATES}
            voteRecords={voteRecords}
            booths={INITIAL_POLLING_BOOTHS}
            auditLogs={auditLogs}
            grievances={grievances}
            pollStatus={pollStatus}
            reconciledBoothIds={reconciledBoothIds}
            lang={lang}
            onTogglePollStatus={handleTogglePollStatus}
            onReconcileBooth={handleReconcileBooth}
            onReconcileAllBooths={handleReconcileAllBooths}
            onResolveGrievance={handleResolveGrievance}
          />
        )}

        {/* Security Check */}
        {currentTab === 'security' && (
          <SecurityLedger
            voters={[activeVoter]}
            voteRecords={voteRecords}
            lang={lang}
            onAppendAuditLog={appendAuditLog}
          />
        )}
      </main>

      {/* About Project & Developer Modal */}
      {isDeveloperModalOpen && (
        <DeveloperProfileModal
          lang={lang}
          onClose={() => setIsDeveloperModalOpen(false)}
        />
      )}

      {/* Footer */}
      <footer className="bg-[#0A192F] text-slate-400 text-xs border-t border-slate-800 mt-8 py-6 sm:py-8">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="flex items-start sm:items-center gap-3">
              <img
                src={sealImg}
                alt="Emblem"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-amber-500/30 shrink-0"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <div className="min-w-0">
                <div className="text-white font-bold text-sm">
                  Digital e-Vote Online Indian Voting System
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  Developed by <span className="text-white font-semibold">Abhinandan Kumar</span> · BCA Final Year Student (2024–2027) · GL Bajaj Institute of Technology &amp; Management
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
              <button
                type="button"
                onClick={() => setIsDeveloperModalOpen(true)}
                className="text-amber-300 hover:text-amber-200 font-medium transition-colors cursor-pointer"
              >
                {lang === 'en' ? 'About Project & Developer' : 'प्रोजेक्ट व डेवलपर जानकारी'}
              </button>
              <a
                href="mailto:abhinandan1450@gmail.com"
                className="font-mono text-slate-300 hover:text-white break-all"
              >
                abhinandan1450@gmail.com
              </a>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-[11px] text-slate-500">
            <div>
              Safe Online Voting · One Person One Vote · 7-Second VVPAT Paper Slip · Secret Receipt Check
            </div>
            <div className="font-mono shrink-0">
              Abhinandan Kumar · GLBITM BCA (2024–2027)
            </div>
          </div>

          <div className="text-center text-[11px] text-slate-400 bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2">
            {lang === 'en'
              ? 'Disclaimer: This project is developed strictly for educational and academic demonstration purposes only. It is not an official Election Commission of India or government voting portal.'
              : 'अस्वीकरण: यह प्रोजेक्ट केवल शैक्षणिक एवं अकादमिक प्रदर्शन के उद्देश्य से बनाया गया है। यह भारत निर्वाचन आयोग या किसी सरकारी संस्था का आधिकारिक पोर्टल नहीं है।'}
          </div>
        </div>
      </footer>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Handshake,
  Play,
  RefreshCw,
  ShieldAlert,
  Upload,
  Video,
  X,
  Trash2,
} from 'lucide-react';
import { Application, Job, Quiz, RoleDefinition, User } from '../types';
import { hasPermission } from '../utils/rbac';
import { evaluateResumeAgainstJob } from '../utils/ats';
import { buildApplicationStepProgress, canCompleteInterview, inferInterviewMode, isAtsQualified } from '../utils/workflow';
import { formatShortDate, getApplicationStageBadge } from '../utils/datatable';
import { isPlayableVideoUrl } from '../utils/video';

interface ApplicationProgressViewProps {
  application: Application;
  job?: Job;
  quiz?: Quiz;
  currentUser: User;
  roles: RoleDefinition[];
  onBack: () => void;
  onStartQuiz: () => void;
  onStartVideo: (mode?: 'record' | 'upload') => void;
  onManualAtsDecision: (proceed: boolean, reason: string) => Promise<void>;
  onTaReview: (approved: boolean, notes: string) => Promise<void>;
  onOpenScheduleInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onConfirmInterview: (stage: 'TA' | 'HiringDepartment') => Promise<void>;
  onOpenNegotiateInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onOpenCompleteInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onForwardToHr: () => Promise<void>;
  onOpenOfferComposer: () => void;
  onOpenOfferViewer: () => void;
  onRespondOffer: (payload: { accepted?: boolean; negotiate?: boolean; requestedSalary?: string; note?: string }) => Promise<void>;
  onRecalculateAts: () => Promise<void>;
  onOpenOverride: () => void;
  onAddInternalNote: (text: string) => Promise<void>;
  onOpenLms?: () => void;
  onDeleteVideo?: () => Promise<void>;
  focusSection?: 'interviews' | null;
  onFocusHandled?: () => void;
}

export const ApplicationProgressView: React.FC<ApplicationProgressViewProps> = ({
  application,
  job,
  quiz,
  currentUser,
  roles,
  onBack,
  onStartQuiz,
  onStartVideo,
  onManualAtsDecision,
  onTaReview,
  onOpenScheduleInterview,
  onConfirmInterview,
  onOpenNegotiateInterview,
  onOpenCompleteInterview,
  onForwardToHr,
  onOpenOfferComposer,
  onOpenOfferViewer,
  onRecalculateAts,
  onOpenOverride,
  onAddInternalNote,
  onOpenLms,
  onDeleteVideo,
  focusSection,
  onFocusHandled,
}) => {
  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [manualReason, setManualReason] = useState('');
  const [showResumeText, setShowResumeText] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [confirmDeleteVideo, setConfirmDeleteVideo] = useState(false);
  const [deletingVideo, setDeletingVideo] = useState(false);
  const [interviewsExpanded, setInterviewsExpanded] = useState(true);
  const [highlightInterviews, setHighlightInterviews] = useState(false);
  const interviewsSectionRef = useRef<HTMLDivElement | null>(null);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({
    TA: true,
    HiringDepartment: true,
  });

  useEffect(() => {
    if (focusSection !== 'interviews') return;
    setInterviewsExpanded(true);
    setExpandedStages({ TA: true, HiringDepartment: true });
    setHighlightInterviews(true);
    const scrollTimer = window.setTimeout(() => {
      interviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    const clearTimer = window.setTimeout(() => {
      setHighlightInterviews(false);
      onFocusHandled?.();
    }, 2400);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusSection, application.id]);

  const steps = buildApplicationStepProgress(application, job, quiz ?? null);
  const canReview = hasPermission(currentUser, roles, 'review_applications');
  const canIssueOffer = hasPermission(currentUser, roles, 'issue_offers');
  const canOverride = hasPermission(currentUser, roles, 'override_ats');
  const isCandidate = currentUser.role === 'Candidate';

  const quizAssigned = Boolean(quiz) && application.status !== 'QuizSkipped';
  const stageBadge = getApplicationStageBadge(application.status, application.currentStep, quizAssigned);
  const minRequired = job?.minAiScore ?? 70;
  const atsQualified = isAtsQualified(application, job);
  const readyForQuiz =
    application.currentStep === 4 && atsQualified && quizAssigned && application.quizScore === null;
  const readyForVideo =
    !application.videoUrl &&
    ((application.currentStep === 5 &&
      (application.status === 'QuizPassed' || application.status === 'QuizSkipped')) ||
      (application.currentStep === 4 && atsQualified && !quizAssigned));

  // Compute live ATS breakdown if stored breakdown is missing (e.g., seeded record)
  const fallbackEval = evaluateResumeAgainstJob(
    application.resumeText || '',
    job || { title: 'Job Opening', requirements: '', skills: [], minAiScore: minRequired },
    'ATS Engine'
  );
  const breakdown = application.aiBreakdown || fallbackEval.breakdown;

  const badgeToneClass =
    stageBadge.tone === 'green'
      ? 'bg-emerald-600 text-white'
      : stageBadge.tone === 'red'
      ? 'bg-rose-600 text-white'
      : stageBadge.tone === 'amber'
      ? 'bg-amber-600 text-white'
      : stageBadge.tone === 'blue'
      ? 'bg-[#262467] text-white'
      : 'bg-slate-600 text-white';

  const handleRecalc = async () => {
    setRecalculating(true);
    try {
      await onRecalculateAts();
    } finally {
      setRecalculating(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setAddingNote(true);
    try {
      await onAddInternalNote(noteInput.trim());
      setNoteInput('');
    } finally {
      setAddingNote(false);
    }
  };

  const renderInterviewRow = (
    heading: string,
    stage: 'TA' | 'HiringDepartment',
    iv: any,
    canManageStage: boolean
  ) => {
    const isExpanded = expandedStages[stage] ?? true;
    const toggleExpanded = () =>
      setExpandedStages((prev) => ({ ...prev, [stage]: !isExpanded }));

    const hasDetails = Boolean(iv && (iv.date || iv.location));
    const statusLabel = iv?.status || 'Not scheduled';
    const statusBadgeClass =
      iv?.status === 'Completed' || iv?.status === 'Confirmed'
        ? 'bg-emerald-600 text-white'
        : iv?.status === 'RescheduleRequested'
        ? 'bg-amber-600 text-white'
        : iv?.status === 'Scheduled'
        ? 'bg-[#262467] text-white'
        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

    const resolvedMode = inferInterviewMode(iv);
    const isLink = typeof iv?.location === 'string' && /^https?:\/\//i.test(iv.location.trim());

    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 transition-all">
        {/* Clickable Header for Dropdown */}
        <button
          type="button"
          onClick={toggleExpanded}
          className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <Calendar className="w-4 h-4 text-[#0b7d7c] dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#262467] dark:text-slate-100 flex items-center gap-2">
                <span>{heading}</span>
                <span className="text-xs font-semibold text-[#0b7d7c] dark:text-teal-400 bg-[#0b7d7c]/10 dark:bg-teal-950/60 px-2 py-0.5 rounded">
                  {resolvedMode}
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {hasDetails ? `${formatShortDate(iv.date)} ${iv.time || ''} · ${iv.location}` : 'Click to view & schedule interview'}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 shrink-0">
            <span className={`px-2.5 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${statusBadgeClass}`}>
              {statusLabel}
            </span>
            <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {/* Drop-down expanded body */}
        {isExpanded && (
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 text-xs">
            {hasDetails ? (
              <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-100 dark:border-slate-700">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400 font-normal">Date & Time:</span>
                  <span className="tabular-nums">{formatShortDate(iv.date)} at {iv.time || 'TBD'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">Location / Meeting:</span>
                  {isLink ? (
                    <a
                      href={iv.location}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0b7d7c] dark:text-teal-400 font-semibold hover:underline"
                    >
                      <span>Join Online Meeting Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="font-medium text-slate-800 dark:text-slate-200">{iv.location}</span>
                  )}
                </div>
                {iv.interviewer && (
                  <div className="text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">Interviewer:</span> {iv.interviewer}
                  </div>
                )}
                {iv.notes && (
                  <div className="text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">Notes / Agenda:</span> {iv.notes}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                Interview has not been scheduled yet.
              </div>
            )}

            {iv?.status === 'Completed' && (
              <div className="bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {iv.reviewerName || iv.interviewer || 'Interviewer'} · rating {iv.rating || 4}/5 ·{' '}
                  <span className={(stage === 'TA' ? iv.recommended !== false : iv.approved !== false) ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                    {(stage === 'TA' ? iv.recommended !== false : iv.approved !== false) ? 'Recommended to advance' : 'Not recommended'}
                  </span>
                </div>
                {iv.feedback && <div className="text-slate-600 dark:text-slate-300">{iv.feedback}</div>}
              </div>
            )}

            {iv?.status === 'RescheduleRequested' && (
              <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold">Candidate Availability / Reschedule Proposal</div>
                <div>
                  Proposed: <strong>{iv.proposedDate || 'Flexible'}</strong> at <strong>{iv.proposedTime || 'Flexible'}</strong>
                </div>
                {iv.candidateNote && <div>Note: {iv.candidateNote}</div>}
              </div>
            )}

            {/* Action buttons inside interview dropdown */}
            <div className="flex flex-wrap gap-2 pt-1">
              {isCandidate && iv && (iv.status === 'Scheduled' || iv.status === 'Confirmed') && (
                <>
                  {iv.status !== 'Confirmed' && (
                    <button
                      type="button"
                      onClick={() => onConfirmInterview(stage)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                    >
                      Confirm Attendance
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNegotiateInterview(stage)}
                    className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Not Available — Propose New Time
                  </button>
                </>
              )}

              {canReview && canManageStage && iv?.status !== 'Completed' && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenScheduleInterview(stage)}
                    className="border border-[#0b7d7c] text-[#0b7d7c] dark:text-teal-300 dark:border-teal-600 hover:bg-[#0b7d7c]/10 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    {hasDetails ? 'Update Date / Time / Location' : `Schedule ${stage === 'TA' ? 'TA' : 'Hiring Dept'} Interview`}
                  </button>
                  {hasDetails && (
                    canCompleteInterview(iv) ? (
                      <button
                        type="button"
                        onClick={() => onOpenCompleteInterview(stage)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Complete &amp; Rate Interview
                      </button>
                    ) : (
                      <div className="inline-flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled
                          title="Interviewer cannot complete interview until candidate confirms attendance"
                          className="bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-not-allowed opacity-80"
                        >
                          Complete &amp; Rate Interview
                        </button>
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {iv?.status === 'RescheduleRequested'
                            ? 'Awaiting updated schedule & candidate confirmation'
                            : 'Locked until candidate confirms attendance'}
                        </span>
                      </div>
                    )
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const reversedHistory = [...application.history].reverse();

  const stepCircleColor = (stepNum: number, state: string) => {
    if (state === 'rejected') return 'bg-rose-600 text-white';
    if (state === 'completed') {
      const palette = [
        'bg-[#262467] text-white',
        'bg-[#0b7d7c] text-white',
        'bg-teal-600 text-white',
        'bg-purple-600 text-white',
        'bg-amber-600 text-white',
        'bg-orange-600 text-white',
        'bg-slate-800 text-white',
        'bg-[#262467] text-white',
        'bg-emerald-600 text-white',
        'bg-[#0b7d7c] text-white',
        'bg-amber-700 text-white',
        'bg-teal-600 text-white',
        'bg-emerald-600 text-white',
      ];
      return palette[(stepNum - 1) % palette.length];
    }
    if (state === 'current') return 'bg-white border-2 border-[#0b7d7c] text-[#0b7d7c]';
    return 'bg-white border border-slate-300 text-slate-500';
  };

  return (
    <div className="space-y-5">
      {/* Top Application Breadcrumb / Summary Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3">
          <button
            type="button"
            onClick={onBack}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 p-2 rounded-lg mt-0.5 shrink-0"
            aria-label="Back to Applications"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{application.candidateName}</h2>
              <span className={`px-2.5 py-0.5 rounded text-xs font-semibold ${badgeToneClass}`}>
                {stageBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {application.candidateEmail} · {job?.title || 'Job Opening'} ({job?.department || 'Department'}) · Applied {formatShortDate(application.createdAt)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          Back to Applications
        </button>
      </div>

      {/* Main 2-Column Layout matching Reference Screenshots */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Actionable Cards & Detailed Records */}
        <div className="lg:col-span-8 space-y-5">
          {/* Candidate Next Step Card (Only shown to Candidates when they have an active next step!) */}
          {isCandidate && (
            <>
              {readyForQuiz && (
                <div className="bg-[#0b7d7c]/5 border border-[#0b7d7c]/25 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#262467]">Next Step: Online Quiz Assessment</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {application.status === 'AiPassed' && application.aiScore < minRequired
                        ? `Your application was approved to proceed (${application.aiScore}%). Complete the online quiz to advance to Step 6.`
                        : `Your CV passed ATS screening (${application.aiScore}%). Complete the online quiz to advance to Step 6.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onStartQuiz}
                    className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center space-x-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Online Quiz</span>
                  </button>
                </div>
              )}

              {application.currentStep === 4 && !atsQualified && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-5">
                  <div className="text-sm font-bold text-rose-900">Not Qualified at Resume Screening</div>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Your CV scored {application.aiScore}% (minimum required {minRequired}%). An administrator can review or override this decision.
                  </p>
                </div>
              )}

              {readyForVideo && (
                <div className="bg-[#262467]/5 border border-[#262467]/20 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#262467]">Next Step: Video Submission (Step 6)</div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {application.status === 'QuizPassed'
                        ? `You passed the online quiz (${application.quizScore}%). Record a live video or upload a pre-recorded introduction.`
                        : 'No online quiz is assigned for this role. Record a live video or upload a pre-recorded introduction to proceed.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartVideo('record')}
                      className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center space-x-1.5"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Record Live Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartVideo('upload')}
                      className="bg-white hover:bg-slate-50 text-[#0b7d7c] border border-[#0b7d7c] px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center space-x-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Video File</span>
                    </button>
                  </div>
                </div>
              )}

              {application.lmsEnrolled && onOpenLms && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-emerald-950">Pre-Onboarding Learning Portal Unlocked</div>
                    <p className="text-xs text-emerald-800">You have access to your onboarding training modules.</p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenLms}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Open LMS
                  </button>
                </div>
              )}
            </>
          )}

          {/* Staff Contextual Decision Bar (When Admin/Staff has a decision to take at Step 4 Rejection) */}
          {!isCandidate && canReview && application.currentStep === 4 && !atsQualified && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="text-sm font-bold text-slate-900">Manual TA Decision (ATS Below Threshold)</div>
              <p className="text-xs text-slate-600">
                Candidate scored {application.aiScore}% (required {minRequired}%).{' '}
                {quiz
                  ? 'You can manually allow this candidate to proceed to Step 5 Online Quiz.'
                  : 'No quiz is assigned for this role — approving moves this candidate directly to Step 6 Video Submission.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Optional decision note or referral..."
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => onManualAtsDecision(true, manualReason)}
                  className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {quiz ? 'Approve to Proceed (Online Quiz)' : 'Approve to Proceed (Video Submission)'}
                </button>
              </div>
            </div>
          )}

          {/* 1. Interviews Card with Drop-down system */}
          <div
            id="application-interviews-section"
            ref={interviewsSectionRef}
            className={`bg-white dark:bg-slate-900 border rounded-xl p-6 shadow-sm space-y-4 transition-all duration-300 ${
              highlightInterviews
                ? 'border-[#0b7d7c] ring-2 ring-[#0b7d7c]/35'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() => setInterviewsExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between text-left group cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <Calendar className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Interviews</h3>
                <span className="text-xs bg-[#0b7d7c]/10 text-[#0b7d7c] dark:text-teal-300 font-semibold px-2.5 py-0.5 rounded-full">
                  Step 8 &amp; 9
                </span>
              </div>
              <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{interviewsExpanded ? 'Click to collapse' : 'Click to drop open'}</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${interviewsExpanded ? 'rotate-180' : ''}`} />
              </div>
            </button>

            {interviewsExpanded && (
              <div className="space-y-4 pt-1">
                {renderInterviewRow(
                  'Talent Acquisition interview',
                  'TA',
                  application.taInterview,
                  application.currentStep >= 7
                )}

                {renderInterviewRow(
                  'Hiring department interview',
                  'HiringDepartment',
                  application.hiringInterview,
                  application.currentStep >= 8
                )}
              </div>
            )}
          </div>

          {/* 2. Resume & AI evaluation Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Resume & AI evaluation</h3>
              <a
                href={`/api/applications/${application.id}/cv`}
                download
                className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center space-x-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CV ({application.cvFileName || `${application.candidateName.replace(/\s+/g, '_')}_CV.txt`})</span>
              </a>
            </div>

            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-normal text-slate-900 dark:text-slate-100 tabular-nums">
                  {Number(application.aiScore).toFixed(2)}%
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  match · required {Number(minRequired).toFixed(2)}%
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{application.aiFeedback}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 text-xs">
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">Skills</div>
                <div className="text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                  {breakdown.skillsPct !== null ? `${breakdown.skillsPct}%` : '—%'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">Experience</div>
                <div className="text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                  {breakdown.experiencePct !== null ? `${breakdown.experiencePct}%` : '—%'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">Education</div>
                <div className="text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                  {breakdown.educationPct !== null ? `${breakdown.educationPct}%` : '—%'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">Job relevance</div>
                <div className="text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                  {breakdown.relevancePct !== null ? `${breakdown.relevancePct}%` : '—%'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs">
              <div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">Matched skills</div>
                <div className="text-slate-700 dark:text-slate-300 mt-0.5">
                  {breakdown.matchedSkills.length > 0 ? breakdown.matchedSkills.join(', ') : '—'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-amber-600 dark:text-amber-400">Missing or insufficient evidence</div>
                <div className="text-slate-700 dark:text-slate-300 mt-0.5">
                  {breakdown.missingSkills.length > 0 ? breakdown.missingSkills.join(', ') : 'None'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!isCandidate && (
                <button
                  type="button"
                  disabled={recalculating}
                  onClick={handleRecalc}
                  className="border border-[#0b7d7c] text-[#0b7d7c] dark:text-teal-400 dark:border-teal-500/60 hover:bg-[#0b7d7c]/10 px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center space-x-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
                  <span>{recalculating ? 'Recalculating...' : 'Recalculate ATS score'}</span>
                </button>
              )}

              {canOverride && (
                <button
                  type="button"
                  onClick={onOpenOverride}
                  className="border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center space-x-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Override ATS score</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowResumeText((prev) => !prev)}
                className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline ml-auto"
              >
                {showResumeText ? 'Hide CV text' : 'View extracted CV text'}
              </button>
            </div>

            {showResumeText && (
              <div className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 max-h-48 overflow-y-auto whitespace-pre-wrap">
                {application.resumeText}
              </div>
            )}
          </div>

          {/* 3. Online quiz Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Online quiz</h3>
              {isCandidate && readyForQuiz && (
                <button
                  type="button"
                  onClick={onStartQuiz}
                  className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Start Quiz
                </button>
              )}
            </div>

            {application.quizScore !== null ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
                <span>{quiz?.title || 'Assessment'}:</span>
                <span className="font-medium tabular-nums">{application.quizScore}%</span>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-semibold ${
                    application.quizScore >= (quiz?.passingScore || 70)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {application.quizScore >= (quiz?.passingScore || 70) ? 'Passed' : 'Failed'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  (pass mark {(quiz?.passingScore || 70).toFixed(2)}%)
                </span>
              </div>
            ) : !quizAssigned ? (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded font-semibold">
                  Not required
                </span>
                <span>No quiz assigned for this role — candidates move directly to Step 6 Video Submission.</span>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {quiz ? `${quiz.title} (pass mark ${quiz.passingScore.toFixed(2)}%) — Not attempted yet.` : 'Not attempted yet.'}
              </div>
            )}
          </div>

          {/* 4. Video Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Video {application.videoDurationSec ? `(${application.videoDurationSec} s)` : ''}
                </h3>
                {application.videoSubmissionMode && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                    {application.videoSubmissionMode === 'upload' ? 'Uploaded File' : 'Live Recording'}
                  </span>
                )}
              </div>
              {isCandidate && readyForVideo && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartVideo('record')}
                    className="bg-[#262467] hover:bg-[#1b194d] text-white px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Live Record</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartVideo('upload')}
                    className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#0b7d7c] dark:text-teal-400 border border-[#0b7d7c] dark:border-teal-500 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Video</span>
                  </button>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Instruction: Please introduce yourself and tell us why you are a good fit for this role.
            </p>

            {application.videoUrl ? (
              <div className="space-y-3">
                {isPlayableVideoUrl(application.videoUrl) ? (
                  <div className="space-y-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <span className="flex items-center gap-1.5 text-[#262467] dark:text-indigo-300">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>1. Play Video in Browser</span>
                      </span>
                      {application.videoSubmissionMode && (
                        <span className="px-2 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 capitalize">
                          {application.videoSubmissionMode === 'upload' ? 'Uploaded File' : 'Live Recording'}
                        </span>
                      )}
                    </div>

                    <video
                      controls
                      preload="metadata"
                      src={application.videoUrl}
                      className="w-full max-h-72 rounded-lg bg-black border border-slate-800 shadow-sm"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <div className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate max-w-[220px]">
                        {application.videoFileName || 'candidate_interview.webm'}
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={application.videoUrl}
                          download={application.videoFileName || "candidate_interview.webm"}
                          className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>2. Download Video</span>
                        </a>

                        {!isCandidate && !confirmDeleteVideo && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVideo(true)}
                            className="bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Video</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {!isCandidate && confirmDeleteVideo && (
                      <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
                        <span>Confirm deleting this candidate video submission?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingVideo}
                            onClick={() => setConfirmDeleteVideo(false)}
                            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingVideo}
                            onClick={async () => {
                              setDeletingVideo(true);
                              try {
                                if (onDeleteVideo) await onDeleteVideo();
                                setConfirmDeleteVideo(false);
                              } finally {
                                setDeletingVideo(false);
                              }
                            }}
                            className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-1 rounded font-semibold"
                          >
                            {deletingVideo ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                ) : (
                  <div className="bg-slate-900 text-slate-200 rounded-lg h-44 flex flex-col items-center justify-center space-y-2 border border-slate-800">
                    <Video className="w-8 h-8 text-slate-400" />
                    <div className="text-xs font-medium">{application.videoFileName || application.videoUrl}</div>
                    <div className="text-[11px] text-slate-400">Submitted candidate introduction</div>
                  </div>
                )}

                {application.videoReview ? (
                  <div className="bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {application.videoReview.reviewerName || 'Talent Acquisition'}:{' '}
                    </span>
                    <span className={application.videoReview.approved !== false ? 'text-emerald-700 dark:text-emerald-300 font-semibold' : 'text-rose-700 dark:text-rose-300 font-semibold'}>
                      {application.videoReview.approved !== false ? 'Approved' : 'Not Selected'}
                    </span>
                  </div>
                ) : (
                  !isCandidate && canReview && application.currentStep === 6 && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onTaReview(true, 'Video reviewed and approved for TA interview')}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Approve Video & Advance to TA Interview
                      </button>
                      <button
                        type="button"
                        onClick={() => onTaReview(false, 'Not selected after video review')}
                        className="bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">No video submitted yet.</div>
            )}
          </div>

          {/* 5. Final approval Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Final approval:</div>
              {!isCandidate && canReview && application.currentStep === 9 && !application.forwardToHr && (
                <button
                  type="button"
                  onClick={onForwardToHr}
                  className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Grant Final Approval & Forward to HR (LMS)
                </button>
              )}
            </div>
            <div className="text-sm text-slate-700 dark:text-slate-300">
              {application.finalApproval
                ? `Approved by ${application.finalApproval.approvedBy} on ${formatShortDate(application.finalApproval.approvedAt)}`
                : application.forwardToHr
                ? 'Approved and forwarded to HR & LMS'
                : 'Pending Hiring Department & Final Approval'}
            </div>
          </div>

          {/* 6. Offer letter Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#262467] dark:text-white">Offer letter</h3>
              {!isCandidate && canIssueOffer && application.forwardToHr && !application.offerIssued && (
                <button
                  type="button"
                  onClick={onOpenOfferComposer}
                  className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Prepare &amp; Issue Offer Letter
                </button>
              )}
              {!isCandidate && canIssueOffer && application.offerIssued && !application.offerAccepted && (
                <button
                  type="button"
                  onClick={onOpenOfferComposer}
                  className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Revise &amp; Re-issue Offer
                </button>
              )}
            </div>

            {application.offerIssued && application.offerLetter ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
                  <span className="font-semibold">{application.offerLetter.jobTitle}</span>
                  <span>·</span>
                  <span>{application.offerLetter.salary}</span>
                  <span>·</span>
                  <span>starts {formatShortDate(application.offerLetter.startDate)}</span>
                  <span>·</span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      application.offerAccepted
                        ? 'bg-emerald-600 text-white'
                        : application.status === 'OfferDeclined'
                        ? 'bg-rose-600 text-white'
                        : application.status === 'OfferNegotiating'
                        ? 'bg-amber-600 text-white'
                        : 'bg-[#0b7d7c] text-white'
                    }`}
                  >
                    {application.offerAccepted
                      ? 'Accepted'
                      : application.status === 'OfferDeclined'
                      ? 'Declined'
                      : application.status === 'OfferNegotiating'
                      ? 'Negotiating'
                      : 'Issued'}
                  </span>
                </div>
                {application.offerNegotiation && (
                  <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <Handshake className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Candidate Counter-Offer ({application.offerNegotiation.status})</span>
                    </div>
                    <div>
                      Requested Package: <strong>{application.offerNegotiation.requestedSalary}</strong>
                    </div>
                    {application.offerNegotiation.note && (
                      <div className="text-amber-900 dark:text-amber-300">{application.offerNegotiation.note}</div>
                    )}
                  </div>
                )}
                {application.offerLetter.validUntil && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Valid until {formatShortDate(application.offerLetter.validUntil)}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenOfferViewer}
                    className="border border-[#0b7d7c] text-[#0b7d7c] dark:text-teal-400 dark:border-teal-500/60 hover:bg-teal-50 dark:hover:bg-teal-950/40 px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    {isCandidate && !application.offerAccepted && application.status !== 'OfferDeclined'
                      ? 'Review, Negotiate or Respond'
                      : 'View letter'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {application.forwardToHr
                  ? 'Candidate is forwarded to HR. Offer letter can now be prepared.'
                  : 'Offer letter will be prepared after Final Approval & HR handoff.'}
              </div>
            )}
          </div>

          {/* 7. Internal notes Card (Admin/Staff ONLY — never shown to Candidate!) */}
          {!isCandidate && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Internal notes <span className="font-normal text-slate-500 dark:text-slate-400">(never shown to the candidate)</span>
              </div>

              <form onSubmit={handleSaveNote} className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add a note"
                  aria-label="Add internal note"
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0b7d7c]"
                />
                <button
                  type="submit"
                  disabled={addingNote || !noteInput.trim()}
                  className="border border-[#0b7d7c] text-[#0b7d7c] dark:text-teal-400 dark:border-teal-500/60 hover:bg-[#0b7d7c]/10 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  Add
                </button>
              </form>

              {Array.isArray(application.internalNotes) && application.internalNotes.length > 0 && (
                <div className="space-y-2 pt-1">
                  {application.internalNotes.map((note) => (
                    <div key={note.id} className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{note.authorName}</span>
                        <span>{formatShortDate(note.createdAt)}</span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">{note.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: Pipeline (13 Steps) & History */}
        <div className="lg:col-span-4 space-y-5">
          {/* Pipeline Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Pipeline</h3>
            <div className="relative space-y-4">
              {steps.map((s, idx) => {
                const isLast = idx === steps.length - 1;
                return (
                  <div key={s.step} className="relative flex items-start space-x-3">
                    {!isLast && (
                      <div className="absolute left-3.5 top-7 bottom-[-16px] w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                    )}
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold relative z-10 ${stepCircleColor(
                        s.step,
                        s.state
                      )}`}
                    >
                      {s.state === 'completed' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : s.state === 'rejected' ? (
                        <X className="w-3.5 h-3.5" />
                      ) : (
                        <span className="tabular-nums">{s.step}</span>
                      )}
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">{s.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{s.actor}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* History Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">History</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reversedHistory.map((h, i) => {
                const d = new Date(h.timestamp);
                const dateLabel = Number.isNaN(d.getTime())
                  ? ''
                  : `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}`;
                return (
                  <div key={i} className="py-2.5 first:pt-0 last:pb-0 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{h.stage || `Step ${h.step}`}</span>
                      <span className="text-slate-400 dark:text-slate-500 tabular-nums shrink-0">{dateLabel}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {h.actor ? `${h.actor} — ` : ''}
                      {h.title}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

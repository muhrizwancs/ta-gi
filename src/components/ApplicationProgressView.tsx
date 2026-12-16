import React from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  FileText,
  MapPin,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Application, Job, RoleDefinition, User } from '../types';
import { hasPermission } from '../utils/rbac';
import { buildApplicationStepProgress } from '../utils/workflow';

interface ApplicationProgressViewProps {
  application: Application;
  job?: Job;
  currentUser: User;
  roles: RoleDefinition[];
  onBack: () => void;
  onOpenScheduleInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onConfirmInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onOpenNegotiateInterview: (stage: 'TA' | 'HiringDepartment') => void;
  onCompleteInterview: (stage: 'TA' | 'HiringDepartment', approved: boolean) => void;
  onOpenOfferComposer: () => void;
  onRespondOffer: (accepted: boolean) => void;
  onOpenOverride: () => void;
}

export const ApplicationProgressView: React.FC<ApplicationProgressViewProps> = ({
  application,
  job,
  currentUser,
  roles,
  onBack,
  onOpenScheduleInterview,
  onConfirmInterview,
  onOpenNegotiateInterview,
  onCompleteInterview,
  onOpenOfferComposer,
  onRespondOffer,
  onOpenOverride,
}) => {
  const steps = buildApplicationStepProgress(application, job);
  const canReview = hasPermission(currentUser, roles, 'review_applications');
  const canIssueOffer = hasPermission(currentUser, roles, 'issue_offers');
  const canOverride = hasPermission(currentUser, roles, 'override_ats');
  const isCandidate = currentUser.role === 'Candidate';

  const renderInterviewCard = (
    title: string,
    stage: 'TA' | 'HiringDepartment',
    iv: any,
    canScheduleNow: boolean
  ) => {
    const hasDetails = iv && (iv.date || iv.location);
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-900 text-sm flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-blue-600" />
            <span>{title}</span>
          </div>
          {iv?.status && (
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                iv.status === 'Completed' || iv.status === 'Confirmed'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : iv.status === 'RescheduleRequested'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {iv.status}
            </span>
          )}
        </div>

        {hasDetails ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
            <div className="flex items-center space-x-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span><strong>Date:</strong> {iv.date}</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span><strong>Time:</strong> {iv.time || 'TBD'}</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span><strong>Location:</strong> {iv.location || 'Video / HQ'}</span>
            </div>
            {iv.interviewer && (
              <div className="sm:col-span-3 text-slate-600">
                <strong>Interviewer:</strong> {iv.interviewer} {iv.notes ? `• ${iv.notes}` : ''}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Not scheduled yet.</p>
        )}

        {iv?.status === 'RescheduleRequested' && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs space-y-1">
            <div className="font-bold">Candidate Availability / Reschedule Request:</div>
            <div>
              Proposed Slot: <strong>{iv.proposedDate || 'Flexible'}</strong> at{' '}
              <strong>{iv.proposedTime || 'Flexible'}</strong>
            </div>
            {iv.candidateNote && <div>Note: {iv.candidateNote}</div>}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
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
                className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                Not Available — Propose New Time
              </button>
            </>
          )}

          {canReview && canScheduleNow && iv?.status !== 'Completed' && (
            <>
              <button
                type="button"
                onClick={() => onOpenScheduleInterview(stage)}
                className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                {hasDetails ? 'Update Date / Time / Location' : `Schedule ${stage === 'TA' ? 'TA' : 'Hiring Dept'} Interview`}
              </button>
              {hasDetails && (
                <button
                  type="button"
                  onClick={() => onCompleteInterview(stage, true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Mark Completed & Approve
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start space-x-3">
          <button
            type="button"
            onClick={onBack}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 rounded-xl mt-0.5"
            aria-label="Back to Applications"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-slate-900">{application.candidateName}</h2>
              <span className="bg-blue-50 text-blue-700 border border-blue-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                {job?.title || 'Job Opening'}
              </span>
              <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                Step {application.currentStep} of 13 • {application.status}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {application.candidateEmail} • Applied {new Date(application.createdAt).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {canOverride && (
            <button
              type="button"
              onClick={onOpenOverride}
              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Override ATS Score</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-xl text-sm font-semibold"
          >
            Back to List
          </button>
        </div>
      </div>

      {/* 13-Step Visual Journey Checklist (Ticks & Crosses) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
          <UserCheck className="w-5 h-5 text-blue-600" />
          <span>Hiring Journey Progress (Steps 1–13)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {steps.map((s) => (
            <div
              key={s.step}
              className={`p-3.5 rounded-xl border flex items-start space-x-3 ${
                s.state === 'completed'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : s.state === 'rejected'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : s.state === 'current'
                  ? 'bg-blue-50 border-blue-300 text-blue-950 ring-1 ring-blue-200'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {s.state === 'completed' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : s.state === 'rejected' ? (
                  <XCircle className="w-5 h-5 text-rose-600" />
                ) : s.state === 'current' ? (
                  <Clock className="w-5 h-5 text-blue-600" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-slate-300" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold">
                  Step {s.step}: {s.label}
                </div>
                <div className="text-[11px] opacity-85 mt-0.5 break-words">{s.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CV & ATS Evaluation Details + Interviews */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <FileText className="w-5 h-5 text-purple-600" />
              <span>CV Upload & ATS Screening</span>
            </h3>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
              ATS Score: {application.aiScore}%
            </span>
          </div>

          {application.cvFileName && (
            <div className="flex items-center space-x-2 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-xl font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Uploaded CV File: {application.cvFileName}</span>
            </div>
          )}

          <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 p-3 rounded-xl">
            <strong>ATS Feedback:</strong> {application.aiFeedback}
          </div>

          <div>
            <div className="text-xs font-bold text-slate-700 uppercase mb-1">Extracted / Submitted CV Content</div>
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-40 overflow-y-auto whitespace-pre-wrap">
              {application.resumeText}
            </div>
          </div>
        </div>

        {/* Interview Scheduling & Negotiation Panel */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            <span>Interview Schedule & Availability</span>
          </h3>

          {renderInterviewCard(
            'Step 8: Talent Acquisition Interview',
            'TA',
            application.taInterview,
            application.currentStep >= 7
          )}

          {renderInterviewCard(
            'Step 9: Hiring Department Interview',
            'HiringDepartment',
            application.hiringInterview,
            application.currentStep >= 8
          )}
        </div>
      </div>

      {/* Formal Offer Letter Section */}
      {(application.forwardToHr || application.offerIssued) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <FileCheck className="w-5 h-5 text-emerald-600" />
              <span>Step 12–13: Formal Offer Letter</span>
            </h3>
            {application.forwardToHr && !application.offerIssued && canIssueOffer && (
              <button
                type="button"
                onClick={onOpenOfferComposer}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow"
              >
                Prepare & Issue Formal Offer Letter
              </button>
            )}
          </div>

          {application.offerLetter ? (
            <div className="bg-slate-50 border border-slate-300 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-700">Official Employment Offer</div>
                  <div className="text-lg font-extrabold text-slate-900">{application.offerLetter.jobTitle}</div>
                  <div className="text-xs text-slate-600">
                    Prepared for <strong>{application.offerLetter.candidateName}</strong> ({application.offerLetter.candidateEmail})
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div><strong>Issued By:</strong> {application.offerLetter.operatorName}</div>
                  <div><strong>Date:</strong> {new Date(application.offerLetter.issuedAt).toLocaleDateString()}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Department</div>
                  <div className="font-bold text-slate-900">{application.offerLetter.department}</div>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Compensation</div>
                  <div className="font-bold text-emerald-700">{application.offerLetter.salary}</div>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Start Date</div>
                  <div className="font-bold text-slate-900">{application.offerLetter.startDate}</div>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Work Location</div>
                  <div className="font-bold text-slate-900">{application.offerLetter.location}</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-serif">
                {application.offerLetter.body}
              </div>

              {application.offerIssued && !application.offerAccepted && application.status !== 'OfferDeclined' && isCandidate && (
                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onRespondOffer(false)}
                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-5 py-2.5 rounded-xl text-xs font-semibold"
                  >
                    Decline Offer
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondOffer(true)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow"
                  >
                    Accept Formal Offer & Complete Onboarding
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Candidate is forwarded to HR and enrolled in LMS. HR can now prepare and issue the formal offer letter.
            </p>
          )}
        </div>
      )}

      {/* Chronological Audit Timeline */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Audit History Log</h3>
        <div className="space-y-2">
          {application.history.map((h, i) => (
            <div key={i} className="flex items-start justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
              <div>
                <span className="font-bold text-blue-700 mr-2">Step {h.step}:</span>
                <span className="text-slate-800">{h.title}</span>
              </div>
              <span className="text-slate-400 shrink-0 ml-3">{new Date(h.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

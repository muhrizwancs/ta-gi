import React, { useState } from 'react';
import { AlertCircle, Building, Calendar, CheckCircle2, ExternalLink, FileCheck, Handshake, Lock, MapPin, Pencil, Star, Video, X } from 'lucide-react';
import { Application, Job, User, WorkMode } from '../types';
import { formatLongDate } from '../utils/datatable';
import {
  buildDefaultOfferLetterBody,
  getEmploymentTypeOptions,
  inferInterviewMode,
  inferWorkMode,
  isSameOfferCompensation,
} from '../utils/workflow';
import { FaysalLogo } from './FaysalLogo';

export const InterviewScheduleModal: React.FC<{
  app: Application;
  stage: 'TA' | 'HiringDepartment';
  currentUser: User;
  onClose: () => void;
  onSubmit: (payload: {
    mode: 'Onsite' | 'Online';
    date: string;
    time: string;
    location: string;
    interviewer: string;
    notes: string;
    isUpdate: boolean;
  }) => Promise<void>;
}> = ({ app, stage, currentUser, onClose, onSubmit }) => {
  const existing = stage === 'HiringDepartment' ? app.hiringInterview : app.taInterview;
  const isUpdate = Boolean(existing && existing.date);
  const [mode, setMode] = useState<'Onsite' | 'Online'>(
    existing ? inferInterviewMode(existing) : 'Onsite'
  );
  const [date, setDate] = useState(
    existing?.proposedDate || existing?.date || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [time, setTime] = useState(existing?.proposedTime || existing?.time || '14:00');
  const [location, setLocation] = useState(
    existing?.location || 'Faysal House HQ, Karachi'
  );
  const [interviewer, setInterviewer] = useState(existing?.interviewer || currentUser.name);
  const [notes, setNotes] = useState(existing?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleModeChange = (nextMode: 'Onsite' | 'Online') => {
    setMode(nextMode);
    if (nextMode === 'Online' && (!location.trim() || !/^https?:\/\//i.test(location.trim()))) {
      setLocation('https://zoom.us/j/faysalbank-interview');
    } else if (nextMode === 'Onsite' && (!location.trim() || /^https?:\/\//i.test(location.trim()))) {
      setLocation('Faysal House HQ, Shahrah-e-Faisal, Karachi');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ mode, date, time, location, interviewer, notes, isUpdate });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-lg font-bold text-[#262467] dark:text-white flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
            <span>
              {isUpdate ? 'Update' : 'Schedule'} {stage === 'TA' ? 'TA Interview' : 'Hiring Department Interview'}
            </span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300">
          Candidate: <strong>{app.candidateName}</strong> ({app.candidateEmail})
        </div>

        {existing?.status === 'RescheduleRequested' && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-xl p-3 text-xs space-y-1">
            <div className="font-bold">Candidate requested a reschedule:</div>
            <div>
              Proposed: <strong>{existing.proposedDate}</strong> at <strong>{existing.proposedTime}</strong>
            </div>
            {existing.candidateNote && <div>Reason: {existing.candidateNote}</div>}
          </div>
        )}

        <div>
          <label htmlFor="iv-mode" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Interview Mode *
          </label>
          <select
            id="iv-mode"
            value={mode}
            onChange={(e) => handleModeChange(e.target.value as 'Onsite' | 'Online')}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-[#0b7d7c] focus:outline-none"
          >
            <option value="Onsite">Onsite (In-Person Office / Building)</option>
            <option value="Online">Online (Zoom / Microsoft Teams Meeting)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="iv-date" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Interview Date *
            </label>
            <input
              id="iv-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="iv-time" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Interview Time *
            </label>
            <input
              id="iv-time"
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="iv-location" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
              {mode === 'Online' ? 'Online Meeting Link *' : 'Office Location / Building *'}
            </label>
            {mode === 'Onsite' && location.trim() && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#0b7d7c] dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                <MapPin className="w-3 h-3" />
                <span>Google Maps</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>

          <div className="space-y-2">
            <select
              aria-label="Preset Location or Meeting Link"
              onChange={(e) => {
                if (e.target.value !== 'custom') {
                  setLocation(e.target.value);
                }
              }}
              value={
                mode === 'Onsite'
                  ? [
                      'Faysal House HQ, Shahrah-e-Faisal, Karachi',
                      'Faysal Bank Commercial Center, Main Boulevard Gulberg, Lahore',
                      'Faysal Bank Regional Office, Blue Area, Islamabad',
                      'Faysal Bank Islamic Banking Hub, Saddar, Rawalpindi',
                    ].includes(location)
                    ? location
                    : 'custom'
                  : [
                      'https://zoom.us/j/faysalbank-interview',
                      'https://teams.microsoft.com/l/meetup-join/faysalbank',
                      'https://meet.google.com/fay-bank-meet',
                    ].includes(location)
                  ? location
                  : 'custom'
              }
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-medium"
            >
              {mode === 'Onsite' ? (
                <>
                  <option value="Faysal House HQ, Shahrah-e-Faisal, Karachi">🏢 Faysal House HQ, Shahrah-e-Faisal, Karachi</option>
                  <option value="Faysal Bank Commercial Center, Main Boulevard Gulberg, Lahore">🏢 Faysal Bank Commercial Center, Gulberg, Lahore</option>
                  <option value="Faysal Bank Regional Office, Blue Area, Islamabad">🏢 Faysal Bank Regional Office, Blue Area, Islamabad</option>
                  <option value="Faysal Bank Islamic Banking Hub, Saddar, Rawalpindi">🏢 Faysal Bank Islamic Banking Hub, Rawalpindi</option>
                  <option value="custom">✍️ Custom Address / Enter Manually...</option>
                </>
              ) : (
                <>
                  <option value="https://zoom.us/j/faysalbank-interview">🎥 Faysal Bank Virtual Room (Zoom)</option>
                  <option value="https://teams.microsoft.com/l/meetup-join/faysalbank">💻 Microsoft Teams Meeting</option>
                  <option value="https://meet.google.com/fay-bank-meet">🌐 Google Meet Link</option>
                  <option value="custom">✍️ Custom Meeting URL...</option>
                </>
              )}
            </select>

            <input
              id="iv-location"
              type={mode === 'Online' ? 'url' : 'text'}
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={
                mode === 'Online'
                  ? 'https://zoom.us/j/123456789 or Microsoft Teams URL'
                  : 'e.g. Faysal House HQ, Shahrah-e-Faisal, Karachi'
              }
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="iv-interviewer" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Interviewer Name
          </label>
          <input
            id="iv-interviewer"
            type="text"
            value={interviewer}
            onChange={(e) => setInterviewer(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="iv-notes" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Agenda / Instructions
          </label>
          <textarea
            id="iv-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional instructions or preparation notes..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-6 py-2 rounded-xl text-sm font-semibold"
          >
            {saving ? 'Saving...' : isUpdate ? 'Save Updated Schedule' : 'Send Interview Schedule'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const InterviewFeedbackModal: React.FC<{
  app: Application;
  stage: 'TA' | 'HiringDepartment';
  onClose: () => void;
  onSubmit: (payload: { rating: number; approved: boolean; feedback: string }) => Promise<void>;
}> = ({ app, stage, onClose, onSubmit }) => {
  const [rating, setRating] = useState(4);
  const [approved, setApproved] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        rating,
        approved,
        feedback: feedback.trim() || (approved ? 'Recommended to advance.' : 'Not recommended.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center space-x-2">
            <Star className="w-5 h-5 text-amber-500" />
            <span>Complete {stage === 'TA' ? 'TA' : 'Hiring Dept'} Interview</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300">
          Candidate: <strong>{app.candidateName}</strong>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="iv-rating" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Rating (1 to 5)
            </label>
            <select
              id="iv-rating"
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value={5}>5 / 5 — Exceptional</option>
              <option value={4}>4 / 5 — Strong</option>
              <option value={3}>3 / 5 — Meets Criteria</option>
              <option value={2}>2 / 5 — Below Criteria</option>
              <option value={1}>1 / 5 — Not a Fit</option>
            </select>
          </div>
          <div>
            <label htmlFor="iv-decision" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Recommendation
            </label>
            <select
              id="iv-decision"
              value={approved ? 'approve' : 'reject'}
              onChange={(e) => setApproved(e.target.value === 'approve')}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="approve">Recommends / Approve</option>
              <option value="reject">Do Not Advance / Reject</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="iv-feedback-note" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Interviewer Evaluation Notes *
          </label>
          <textarea
            id="iv-feedback-note"
            rows={3}
            required
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Summarize technical skills, communication, and overall impression..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`text-white px-6 py-2 rounded-xl text-sm font-semibold ${
              approved ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
            }`}
          >
            {saving ? 'Saving...' : approved ? 'Complete & Recommend' : 'Complete & Reject'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const InterviewNegotiateModal: React.FC<{
  app: Application;
  stage: 'TA' | 'HiringDepartment';
  onClose: () => void;
  onSubmit: (payload: { proposedDate: string; proposedTime: string; candidateNote: string }) => Promise<void>;
}> = ({ app, stage, onClose, onSubmit }) => {
  const existing = stage === 'HiringDepartment' ? app.hiringInterview : app.taInterview;
  const [proposedDate, setProposedDate] = useState(
    existing?.date || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [proposedTime, setProposedTime] = useState(existing?.time || '15:00');
  const [candidateNote, setCandidateNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        proposedDate,
        proposedTime,
        candidateNote: candidateNote.trim() || 'I am not available on the scheduled day.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Propose New Interview Time</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          Currently scheduled: <strong>{existing?.date}</strong> at <strong>{existing?.time}</strong> ({existing?.location}).
          Suggest a date and time that works for you.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="neg-date" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Preferred Date *
            </label>
            <input
              id="neg-date"
              type="date"
              required
              value={proposedDate}
              onChange={(e) => setProposedDate(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="neg-time" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Preferred Time *
            </label>
            <input
              id="neg-time"
              type="time"
              required
              value={proposedTime}
              onChange={(e) => setProposedTime(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="neg-note" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Availability Note / Reason *
          </label>
          <textarea
            id="neg-note"
            rows={3}
            required
            value={candidateNote}
            onChange={(e) => setCandidateNote(e.target.value)}
            placeholder="e.g. I am not available on that date due to a prior conflict; available anytime after 2 PM on the proposed day."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bg-amber-600 hover:bg-amber-500 text-white px-5 py-2 rounded-xl text-sm font-semibold"
          >
            {saving ? 'Sending...' : 'Send Availability Request'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const OfferLetterComposerModal: React.FC<{
  app: Application;
  job?: Job;
  currentUser: User;
  onClose: () => void;
  onIssue: (payload: {
    title: string;
    department: string;
    employmentType: string;
    salary: string;
    startDate: string;
    validUntil: string;
    location: string;
    operatorName: string;
    additionalTerms: string;
    body: string;
  }) => Promise<void>;
}> = ({ app, job, currentUser, onClose, onIssue }) => {
  const fixedTitle = job?.title || app.offerLetter?.jobTitle || 'Job Opening';
  const fixedDept = job?.department || app.offerLetter?.department || 'Engineering';
  const employmentTypeOptions = getEmploymentTypeOptions(job?.type || app.offerLetter?.employmentType);
  const isEmploymentTypeFixed = employmentTypeOptions.length === 1;

  const initialWorkMode: WorkMode = inferWorkMode(job);
  const officePresets = Array.from(
    new Set(
      [
        ...(job?.location && !/^(remote|remote\s*\/\s*hybrid)$/i.test(job.location.trim())
          ? [job.location.trim()]
          : []),
        'Faysal House HQ, Shahrah-e-Faisal, Karachi',
        'Gulberg Corporate Office, Lahore',
        'Blue Area Corporate Branch, Islamabad',
      ]
    )
  );

  const defaultSalary =
    app.offerNegotiation?.requestedSalary ||
    app.offerLetter?.salary ||
    job?.salaryRange ||
    '$135,000 / yr';
  const defaultStart =
    app.offerLetter?.startDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const defaultValidUntil =
    app.offerLetter?.validUntil || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const initialOffice = officePresets[0];
  const initialFormattedLocation =
    initialWorkMode === 'Remote' ? 'Remote' : `${initialWorkMode} · ${initialOffice}`;

  const [employmentType, setEmploymentType] = useState(employmentTypeOptions[0]);
  const [workMode, setWorkMode] = useState<WorkMode>(initialWorkMode);
  const [officeLocation, setOfficeLocation] = useState<string>(initialOffice);
  const [salary, setSalary] = useState(defaultSalary);
  const [startDate, setStartDate] = useState(defaultStart);
  const [validUntil, setValidUntil] = useState(defaultValidUntil);
  const [operatorName, setOperatorName] = useState(currentUser.name);
  const [additionalTerms, setAdditionalTerms] = useState(
    app.offerLetter?.additionalTerms ||
      'Standard company benefits, 90-day probation period, and LMS pre-onboarding completion.'
  );
  const [body, setBody] = useState(() =>
    buildDefaultOfferLetterBody({
      candidateName: app.candidateName,
      jobTitle: fixedTitle,
      department: fixedDept,
      salary: defaultSalary,
      startDate: defaultStart,
      location: initialFormattedLocation,
      operatorName: currentUser.name,
    })
  );
  const [isEditingBody, setIsEditingBody] = useState(false);
  const [saving, setSaving] = useState(false);

  const resolvedLocation = workMode === 'Remote' ? 'Remote' : `${workMode} · ${officeLocation}`;

  const regenerateTemplate = (next: {
    salary?: string;
    startDate?: string;
    location?: string;
    operatorName?: string;
  }) => {
    setBody(
      buildDefaultOfferLetterBody({
        candidateName: app.candidateName,
        jobTitle: fixedTitle,
        department: fixedDept,
        salary: next.salary ?? salary,
        startDate: next.startDate ?? startDate,
        location: next.location ?? resolvedLocation,
        operatorName: next.operatorName ?? operatorName,
      })
    );
  };

  const handleWorkModeChange = (nextMode: WorkMode) => {
    setWorkMode(nextMode);
    const nextLoc = nextMode === 'Remote' ? 'Remote' : `${nextMode} · ${officeLocation}`;
    regenerateTemplate({ location: nextLoc });
  };

  const handleOfficeChange = (nextOffice: string) => {
    setOfficeLocation(nextOffice);
    const nextLoc = workMode === 'Remote' ? 'Remote' : `${workMode} · ${nextOffice}`;
    regenerateTemplate({ location: nextLoc });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onIssue({
        title: fixedTitle,
        department: fixedDept,
        employmentType,
        salary,
        startDate,
        validUntil,
        location: resolvedLocation,
        operatorName,
        additionalTerms,
        body,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-xl font-bold text-[#262467] dark:text-white flex items-center space-x-2">
            <FileCheck className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
            <span>{app.offerIssued ? 'Revise & Re-issue Formal Offer Letter' : 'Prepare Formal Offer Letter'}</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200">
          Candidate Loaded: <strong>{app.candidateName}</strong> ({app.candidateEmail})
        </div>

        {app.offerNegotiation && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3 text-xs text-amber-950 dark:text-amber-200 space-y-1">
            <div className="font-bold">Candidate Counter-Offer Request ({app.offerNegotiation.status})</div>
            <div>Proposed Compensation: <strong>{app.offerNegotiation.requestedSalary}</strong></div>
            {app.offerNegotiation.note && <div>Candidate Note: {app.offerNegotiation.note}</div>}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="offer-title" className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              <span>Job Title</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 normal-case">
                <Lock className="w-3 h-3" /> Fixed
              </span>
            </label>
            <input
              id="offer-title"
              type="text"
              readOnly
              value={fixedTitle}
              className="w-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed font-medium"
            />
          </div>
          <div>
            <label htmlFor="offer-dept" className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              <span>Department</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 normal-case">
                <Lock className="w-3 h-3" /> Fixed
              </span>
            </label>
            <input
              id="offer-dept"
              type="text"
              readOnly
              value={fixedDept}
              className="w-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed font-medium"
            />
          </div>
          <div>
            <label htmlFor="offer-type" className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              <span>Employment Type</span>
              {isEmploymentTypeFixed && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 normal-case">
                  <Lock className="w-3 h-3" /> Fixed
                </span>
              )}
            </label>
            {isEmploymentTypeFixed ? (
              <input
                id="offer-type"
                type="text"
                readOnly
                value={employmentType}
                className="w-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed font-medium"
              />
            ) : (
              <select
                id="offer-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {employmentTypeOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label htmlFor="offer-salary" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Compensation
            </label>
            <input
              id="offer-salary"
              type="text"
              required
              value={salary}
              onChange={(e) => {
                setSalary(e.target.value);
                regenerateTemplate({ salary: e.target.value });
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="offer-work-mode" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Work Arrangement
            </label>
            <select
              id="offer-work-mode"
              value={workMode}
              onChange={(e) => handleWorkModeChange(e.target.value as WorkMode)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="Onsite">Onsite</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Remote">Remote</option>
            </select>
          </div>
          <div>
            <label htmlFor="offer-loc" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Work Location
            </label>
            {workMode === 'Remote' ? (
              <select
                id="offer-loc"
                value="Remote"
                disabled
                className="w-full bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed"
              >
                <option value="Remote">Remote</option>
              </select>
            ) : (
              <select
                id="offer-loc"
                value={officeLocation}
                onChange={(e) => handleOfficeChange(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {officePresets.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label htmlFor="offer-start" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Start Date
            </label>
            <input
              id="offer-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                regenerateTemplate({ startDate: e.target.value });
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="offer-valid-until" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Offer Valid Until
            </label>
            <input
              id="offer-valid-until"
              type="date"
              required
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="offer-operator" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Issuing HR / Operator Name
            </label>
            <input
              id="offer-operator"
              type="text"
              required
              value={operatorName}
              onChange={(e) => {
                setOperatorName(e.target.value);
                regenerateTemplate({ operatorName: e.target.value });
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="offer-terms" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Additional Terms
          </label>
          <textarea
            id="offer-terms"
            rows={2}
            value={additionalTerms}
            onChange={(e) => setAdditionalTerms(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="offer-body" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
              Offer Letter Content
            </label>
            <button
              type="button"
              onClick={() => setIsEditingBody((prev) => !prev)}
              aria-label={isEditingBody ? 'Finish customizing offer letter' : 'Customize offer letter text'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-[#0b7d7c] dark:text-teal-300 transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{isEditingBody ? 'Done' : 'Edit'}</span>
            </button>
          </div>
          {isEditingBody ? (
            <textarea
              id="offer-body"
              rows={6}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-[#0b7d7c] dark:border-teal-600 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none"
            />
          ) : (
            <div className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap max-h-44 overflow-y-auto">
              {body}
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-xl text-sm font-semibold flex items-center space-x-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Issuing...' : 'Issue Formal Offer Letter'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const OfferLetterViewerModal: React.FC<{
  app: Application;
  isCandidate: boolean;
  canReviseOffer?: boolean;
  onReviseOffer?: () => void;
  onClose: () => void;
  onRespond: (payload: {
    accepted?: boolean;
    negotiate?: boolean;
    requestedSalary?: string;
    note?: string;
  }) => Promise<void>;
}> = ({ app, isCandidate, canReviseOffer = false, onReviseOffer, onClose, onRespond }) => {
  const letter = app.offerLetter;
  const [negotiating, setNegotiating] = useState(false);
  const [requestedSalary, setRequestedSalary] = useState(() => {
    const prev = app.offerNegotiation?.requestedSalary || '';
    return prev && !isSameOfferCompensation(letter?.salary, prev) ? prev : '';
  });
  const [negotiationNote, setNegotiationNote] = useState(app.offerNegotiation?.note || '');
  const [negotiationError, setNegotiationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const issuedDateStr = letter?.issuedAt
    ? new Date(letter.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const validUntilStr = letter?.validUntil
    ? new Date(letter.validUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : '7 days from issuance';

  const handleAction = async (payload: {
    accepted?: boolean;
    negotiate?: boolean;
    requestedSalary?: string;
    note?: string;
  }) => {
    setSubmitting(true);
    try {
      await onRespond(payload);
    } catch (err: any) {
      if (payload.negotiate) {
        setNegotiationError(err?.message || 'Unable to submit counter-offer.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <FaysalLogo variant="auto" size="md" />
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{issuedDateStr}</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {letter ? (
          <div className="space-y-5 text-slate-900 dark:text-slate-100">
            <div>
              <h3 className="text-2xl font-bold text-[#262467] dark:text-white mb-2">Offer of Employment</h3>
              <p className="text-sm">
                Dear <strong>{letter.candidateName}</strong>,
              </p>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              We are delighted to offer you the position of <strong>{letter.jobTitle}</strong> in the{' '}
              <strong>{letter.department}</strong> department, following your successful interviews.
            </p>

            <div className="grid grid-cols-2 gap-y-3 gap-x-6 py-2 text-sm border-y border-slate-100 dark:border-slate-800">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Position</div>
              <div className="text-slate-700 dark:text-slate-300">{letter.jobTitle}</div>

              <div className="font-semibold text-slate-800 dark:text-slate-200">Employment type</div>
              <div className="text-slate-700 dark:text-slate-300">{letter.employmentType || 'Full-time'}</div>

              <div className="font-semibold text-slate-800 dark:text-slate-200">Location</div>
              <div className="text-slate-700 dark:text-slate-300">{letter.location}</div>

              <div className="font-semibold text-slate-800 dark:text-slate-200">Start date</div>
              <div className="text-slate-700 dark:text-slate-300">{formatLongDate(letter.startDate)}</div>

              <div className="font-semibold text-slate-800 dark:text-slate-200">Compensation</div>
              <div className="text-[#0b7d7c] dark:text-teal-400 font-bold">{letter.salary}</div>
            </div>

            {letter.additionalTerms && (
              <div className="space-y-1 text-sm">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Additional terms</div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{letter.additionalTerms}</p>
              </div>
            )}

            {app.offerNegotiation && (
              <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-4 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Handshake className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span>Counter-Offer Negotiation ({app.offerNegotiation.status})</span>
                </div>
                <div>
                  Proposed Compensation: <strong>{app.offerNegotiation.requestedSalary}</strong>
                </div>
                {app.offerNegotiation.note && <div>Note: {app.offerNegotiation.note}</div>}
              </div>
            )}

            <p className="text-sm text-slate-700 dark:text-slate-300">
              This offer is valid until <strong>{validUntilStr}</strong>. Please confirm your decision through the portal.
            </p>

            <div className="text-sm text-slate-800 dark:text-slate-200 space-y-0.5 pt-2">
              <div>Sincerely,</div>
              <div className="font-medium">{letter.operatorName}</div>
              <div className="text-slate-600 dark:text-slate-400">Faysal Bank Human Resources</div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300">Formal offer letter issued for {app.candidateName}.</p>
        )}

        {isCandidate && negotiating && !app.offerAccepted && app.status !== 'OfferDeclined' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setNegotiationError('');
              const proposed = requestedSalary.trim();
              if (!proposed) {
                setNegotiationError('Please enter a proposed compensation amount.');
                return;
              }
              if (isSameOfferCompensation(letter?.salary, proposed)) {
                setNegotiationError(
                  `Counter-offer cannot match the currently offered compensation (${letter?.salary}). Enter a different amount or accept the offer.`
                );
                return;
              }
              await handleAction({
                negotiate: true,
                requestedSalary: proposed,
                note: negotiationNote.trim(),
              });
            }}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[#262467] dark:text-teal-400">
                Submit Offer Negotiation / Counter-Proposal
              </div>
              {letter?.salary && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Current Offer: <strong>{letter.salary}</strong>
                </span>
              )}
            </div>

            {negotiationError && (
              <div
                role="alert"
                className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{negotiationError}</span>
              </div>
            )}

            <div>
              <label htmlFor="neg-offer-salary" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Proposed Compensation / Package *
              </label>
              <input
                id="neg-offer-salary"
                type="text"
                required
                value={requestedSalary}
                onChange={(e) => {
                  setRequestedSalary(e.target.value);
                  if (negotiationError) setNegotiationError('');
                }}
                placeholder="Enter a different amount (e.g. $155,000 / yr or PKR 420,000)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="neg-offer-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Expectations & Justification
              </label>
              <textarea
                id="neg-offer-note"
                rows={2}
                value={negotiationNote}
                onChange={(e) => setNegotiationNote(e.target.value)}
                placeholder="Share details on salary, joining bonus, start date, or benefits..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setNegotiationError('');
                  setNegotiating(false);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-1.5 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Counter-Offer'}
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          {app.offerAccepted ? (
            <span className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">
              Offer accepted
            </span>
          ) : app.status === 'OfferDeclined' ? (
            <span className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">
              Offer declined
            </span>
          ) : (
            <>
              {isCandidate && app.offerIssued && !negotiating && (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleAction({ accepted: false })}
                    className="bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-4 py-2 rounded-lg text-xs font-semibold"
                  >
                    Decline Offer
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setNegotiationError('');
                      setNegotiating(true);
                    }}
                    className="bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Handshake className="w-3.5 h-3.5" />
                    <span>Negotiate Offer</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleAction({ accepted: true })}
                    className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2 rounded-lg text-xs font-semibold shadow-sm"
                  >
                    Accept Offer &amp; Onboard
                  </button>
                </>
              )}
              {!isCandidate && canReviseOffer && onReviseOffer && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReviseOffer();
                  }}
                  className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-2 rounded-lg text-xs font-semibold"
                >
                  Revise &amp; Re-issue Offer
                </button>
              )}
            </>
          )}
          <button type="button" onClick={onClose} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold ml-auto">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

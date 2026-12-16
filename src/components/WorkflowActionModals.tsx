import React, { useState } from 'react';
import { Calendar, CheckCircle2, FileCheck, X } from 'lucide-react';
import { Application, Job, User } from '../types';
import { buildDefaultOfferLetterBody } from '../utils/workflow';

export const InterviewScheduleModal: React.FC<{
  app: Application;
  stage: 'TA' | 'HiringDepartment';
  currentUser: User;
  onClose: () => void;
  onSubmit: (payload: {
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
  const [date, setDate] = useState(
    existing?.proposedDate || existing?.date || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [time, setTime] = useState(existing?.proposedTime || existing?.time || '14:00');
  const [location, setLocation] = useState(existing?.location || 'Zoom Video Conference');
  const [interviewer, setInterviewer] = useState(existing?.interviewer || currentUser.name);
  const [notes, setNotes] = useState(existing?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ date, time, location, interviewer, notes, isUpdate });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            <span>
              {isUpdate ? 'Update' : 'Schedule'} {stage === 'TA' ? 'Step 8: TA Interview' : 'Step 9: Hiring Dept Interview'}
            </span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs text-slate-600">
          Candidate: <strong>{app.candidateName}</strong> ({app.candidateEmail})
        </div>

        {existing?.status === 'RescheduleRequested' && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-xs space-y-1">
            <div className="font-bold">Candidate requested a reschedule:</div>
            <div>
              Proposed: <strong>{existing.proposedDate}</strong> at <strong>{existing.proposedTime}</strong>
            </div>
            {existing.candidateNote && <div>Reason: {existing.candidateNote}</div>}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="iv-date" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Interview Date *
            </label>
            <input
              id="iv-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="iv-time" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Interview Time *
            </label>
            <input
              id="iv-time"
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="iv-location" className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Location / Meeting Link *
          </label>
          <input
            id="iv-location"
            type="text"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. HQ Room 3B or https://zoom.us/j/..."
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="iv-interviewer" className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Interviewer Name
          </label>
          <input
            id="iv-interviewer"
            type="text"
            value={interviewer}
            onChange={(e) => setInterviewer(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="iv-notes" className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Agenda / Instructions
          </label>
          <textarea
            id="iv-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional instructions or preparation notes..."
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-xl text-sm font-semibold"
          >
            {saving ? 'Saving...' : isUpdate ? 'Save Updated Schedule' : 'Send Interview Schedule'}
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
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-lg font-bold text-slate-900">Propose New Interview Time</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          Currently scheduled: <strong>{existing?.date}</strong> at <strong>{existing?.time}</strong> ({existing?.location}).
          Suggest a date and time that works for you.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="neg-date" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Preferred Date *
            </label>
            <input
              id="neg-date"
              type="date"
              required
              value={proposedDate}
              onChange={(e) => setProposedDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="neg-time" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Preferred Time *
            </label>
            <input
              id="neg-time"
              type="time"
              required
              value={proposedTime}
              onChange={(e) => setProposedTime(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="neg-note" className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Availability Note / Reason *
          </label>
          <textarea
            id="neg-note"
            rows={3}
            required
            value={candidateNote}
            onChange={(e) => setCandidateNote(e.target.value)}
            placeholder="e.g. I am not available on that date due to a prior conflict; available anytime after 2 PM on the proposed day."
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm">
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
    salary: string;
    startDate: string;
    location: string;
    operatorName: string;
    body: string;
  }) => Promise<void>;
}> = ({ app, job, currentUser, onClose, onIssue }) => {
  const defaultTitle = job?.title || 'Senior Engineer';
  const defaultDept = job?.department || 'Engineering';
  const defaultSalary = job?.salaryRange || '$135,000 / yr';
  const defaultStart = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const defaultLocation = job?.location || 'Remote / Hybrid';

  const [jobTitle, setJobTitle] = useState(defaultTitle);
  const [department, setDepartment] = useState(defaultDept);
  const [salary, setSalary] = useState(defaultSalary);
  const [startDate, setStartDate] = useState(defaultStart);
  const [location, setLocation] = useState(defaultLocation);
  const [operatorName, setOperatorName] = useState(currentUser.name);
  const [body, setBody] = useState(() =>
    buildDefaultOfferLetterBody({
      candidateName: app.candidateName,
      jobTitle: defaultTitle,
      department: defaultDept,
      salary: defaultSalary,
      startDate: defaultStart,
      location: defaultLocation,
      operatorName: currentUser.name,
    })
  );
  const [saving, setSaving] = useState(false);

  const regenerateTemplate = (next: {
    jobTitle?: string;
    department?: string;
    salary?: string;
    startDate?: string;
    location?: string;
    operatorName?: string;
  }) => {
    setBody(
      buildDefaultOfferLetterBody({
        candidateName: app.candidateName,
        jobTitle: next.jobTitle ?? jobTitle,
        department: next.department ?? department,
        salary: next.salary ?? salary,
        startDate: next.startDate ?? startDate,
        location: next.location ?? location,
        operatorName: next.operatorName ?? operatorName,
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onIssue({
        title: jobTitle,
        department,
        salary,
        startDate,
        location,
        operatorName,
        body,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
            <FileCheck className="w-5 h-5 text-emerald-600" />
            <span>Step 12: Prepare Formal Offer Letter</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-blue-900">
          Candidate Loaded: <strong>{app.candidateName}</strong> ({app.candidateEmail})
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="offer-title" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Job Title
            </label>
            <input
              id="offer-title"
              type="text"
              required
              value={jobTitle}
              onChange={(e) => {
                setJobTitle(e.target.value);
                regenerateTemplate({ jobTitle: e.target.value });
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="offer-dept" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Department
            </label>
            <input
              id="offer-dept"
              type="text"
              required
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                regenerateTemplate({ department: e.target.value });
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="offer-salary" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Offered Compensation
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
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="offer-start" className="block text-xs font-bold text-slate-700 uppercase mb-1">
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
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="offer-loc" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Work Location
            </label>
            <input
              id="offer-loc"
              type="text"
              required
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                regenerateTemplate({ location: e.target.value });
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="offer-operator" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              HR / Issuing Operator Name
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
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="offer-body" className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Formal Offer Letter Content
          </label>
          <textarea
            id="offer-body"
            rows={10}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900 font-serif leading-relaxed"
          />
        </div>

        <div className="flex justify-end space-x-3 pt-2">
          <button type="button" onClick={onClose} className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm">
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
  onClose: () => void;
  onRespond: (accepted: boolean) => Promise<void>;
}> = ({ app, isCandidate, onClose, onRespond }) => {
  const letter = app.offerLetter;
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">Official Offer Letter</div>
            <h3 className="text-xl font-bold text-slate-900">
              {letter?.jobTitle || 'Position Offer'} — {app.candidateName}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {letter ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500">Compensation</div>
                <div className="font-bold text-emerald-700">{letter.salary}</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500">Start Date</div>
                <div className="font-bold text-slate-900">{letter.startDate}</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500">Location</div>
                <div className="font-bold text-slate-900">{letter.location}</div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-slate-500">Issued By</div>
                <div className="font-bold text-slate-900">{letter.operatorName}</div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-serif">
              {letter.body}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-600">Formal offer letter issued for {app.candidateName}.</p>
        )}

        <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm">
            Close
          </button>
          {isCandidate && app.offerIssued && !app.offerAccepted && app.status !== 'OfferDeclined' && (
            <>
              <button
                type="button"
                onClick={() => onRespond(false)}
                className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-5 py-2 rounded-xl text-sm font-semibold"
              >
                Decline Offer
              </button>
              <button
                type="button"
                onClick={() => onRespond(true)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-xl text-sm font-semibold shadow"
              >
                Accept Offer & Onboard
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

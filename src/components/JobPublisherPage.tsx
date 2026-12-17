import React, { useState, useEffect } from 'react';
import { ArrowLeft, Briefcase, Calendar, CheckCircle2, HelpCircle, Plus, Sparkles, Trash2, Edit3 } from 'lucide-react';
import { Job, Quiz } from '../types';
import { parseSkillsInput, findQuizForJob } from '../utils/workflow';

interface DraftQuestion {
  id: string;
  text: string;
  options: [string, string, string, string];
  correct: number;
}

export interface JobPublishPayload {
  title: string;
  department: string;
  location: string;
  type: string;
  description: string;
  requirements: string;
  skills: string[];
  salaryRange: string;
  closingDate: string;
  minAiScore: number;
  status?: string;
  quizMode: 'none' | 'existing' | 'new';
  selectedQuizId?: string;
  newQuiz?: {
    title: string;
    passingScore: number;
    questions: DraftQuestion[];
  };
}

interface JobPublisherPageProps {
  existingQuizzes: Quiz[];
  initialJob?: Job | null;
  onCancel: () => void;
  onPublish: (payload: JobPublishPayload) => Promise<void>;
  onUpdate?: (jobId: string, payload: JobPublishPayload) => Promise<void>;
}

export const JobPublisherPage: React.FC<JobPublisherPageProps> = ({
  existingQuizzes,
  initialJob,
  onCancel,
  onPublish,
  onUpdate,
}) => {
  const isEditing = Boolean(initialJob);

  const [title, setTitle] = useState(initialJob?.title || '');
  const [department, setDepartment] = useState(initialJob?.department || 'Engineering');
  const [location, setLocation] = useState(initialJob?.location || 'Remote / Hybrid');
  const [type, setType] = useState(initialJob?.type || 'Full-time');
  const [status, setStatus] = useState(initialJob?.status || 'Published');
  const [salaryRange, setSalaryRange] = useState(initialJob?.salaryRange || '$110,000 - $140,000 / yr');
  const [closingDate, setClosingDate] = useState(
    initialJob?.closingDate || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [minAiScore, setMinAiScore] = useState(initialJob?.minAiScore ?? 70);
  const [description, setDescription] = useState(initialJob?.description || '');
  const [requirements, setRequirements] = useState(initialJob?.requirements || '');
  const [skillsText, setSkillsText] = useState((initialJob?.skills || []).join(', '));

  const initialLinkedQuiz = initialJob ? findQuizForJob(initialJob, existingQuizzes) : undefined;

  const [quizMode, setQuizMode] = useState<'existing' | 'new' | 'none'>(() => {
    if (initialJob) {
      if (initialJob.quizId === null) return 'none';
      if (initialJob.quizId || initialLinkedQuiz) return 'existing';
      return 'none';
    }
    return existingQuizzes.length > 0 ? 'existing' : 'new';
  });
  const [selectedQuizId, setSelectedQuizId] = useState(
    initialJob?.quizId || initialLinkedQuiz?.id || existingQuizzes[0]?.id || ''
  );
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizPassingScore, setNewQuizPassingScore] = useState(70);
  const [newQuizQuestions, setNewQuizQuestions] = useState<DraftQuestion[]>([
    {
      id: 'dq-1',
      text: '',
      options: ['', '', '', ''],
      correct: 0,
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const parsedSkills = parseSkillsInput(skillsText);

  const addQuestion = () => {
    setNewQuizQuestions((prev) => [
      ...prev,
      {
        id: 'dq-' + Date.now(),
        text: '',
        options: ['', '', '', ''],
        correct: 0,
      },
    ]);
  };

  const removeQuestion = (idx: number) => {
    setNewQuizQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateQuestion = (idx: number, patch: Partial<DraftQuestion>) => {
    setNewQuizQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const updateOption = (qIdx: number, oIdx: number, val: string) => {
    setNewQuizQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts: [string, string, string, string] = [...q.options] as [
          string,
          string,
          string,
          string
        ];
        nextOpts[oIdx] = val;
        return { ...q, options: nextOpts };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || !description.trim() || !requirements.trim()) {
      setError('Please complete Job Title, Description, and Requirements.');
      return;
    }
    if (quizMode === 'new') {
      const filledQuestions = newQuizQuestions.filter((q) => q.text.trim().length > 0);
      if (!newQuizTitle.trim() || filledQuestions.length === 0) {
        setError('Please enter a New Quiz Title and at least one question, or switch to Existing Quiz.');
        return;
      }
    }

    setSubmitting(true);
    const payload: JobPublishPayload = {
      title: title.trim(),
      department,
      location: location.trim(),
      type,
      status,
      description: description.trim(),
      requirements: requirements.trim(),
      skills: parsedSkills,
      salaryRange: salaryRange.trim(),
      closingDate,
      minAiScore,
      quizMode,
      selectedQuizId: quizMode === 'existing' ? selectedQuizId : undefined,
      newQuiz:
        quizMode === 'new'
          ? {
              title: newQuizTitle.trim(),
              passingScore: newQuizPassingScore,
              questions: newQuizQuestions.filter((q) => q.text.trim().length > 0),
            }
          : undefined,
    };

    try {
      if (isEditing && initialJob && onUpdate) {
        await onUpdate(initialJob.id, payload);
      } else {
        await onPublish(payload);
      }
    } catch (err: any) {
      setError(err?.message || (isEditing ? 'Failed to update job opening.' : 'Failed to publish job opening.'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedQuizObj = existingQuizzes.find((q) => q.id === selectedQuizId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-2xl shadow-sm">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onCancel}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 rounded-xl transition-colors"
            aria-label="Back to Jobs"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              {isEditing ? <Edit3 className="w-6 h-6 text-blue-600" /> : <Briefcase className="w-6 h-6 text-blue-600" />}
              <span>{isEditing ? `Edit Job Opening: ${initialJob?.title}` : 'Create & Publish Job Opening'}</span>
            </h2>
            <p className="text-slate-600 text-sm">
              {isEditing
                ? 'Update role details, ATS screening threshold, job status, and assign or configure assessment quizzes.'
                : 'Define role details, required skills, ATS screening threshold, closing date, and assessment quiz.'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Role Overview & Metadata */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Briefcase className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">1. Position Details & Schedule</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={isEditing ? 'md:col-span-1' : 'md:col-span-2'}>
              <label htmlFor="pub-job-title" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Job Title *
              </label>
              <input
                id="pub-job-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Cloud Backend Engineer"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              />
            </div>

            {isEditing && (
              <div>
                <label htmlFor="pub-job-status" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Job Status
                </label>
                <select
                  id="pub-job-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900 font-semibold"
                >
                  <option value="Published">Published (Active)</option>
                  <option value="Draft">Draft</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="pub-job-dept" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Department *
              </label>
              <select
                id="pub-job-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              >
                <option value="Engineering">Engineering</option>
                <option value="Product">Product</option>
                <option value="Design">Design</option>
                <option value="Talent Acquisition">Talent Acquisition</option>
                <option value="Human Resources">Human Resources</option>
                <option value="Sales & Marketing">Sales & Marketing</option>
                <option value="Finance & Operations">Finance & Operations</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-job-type" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Employment Type
              </label>
              <select
                id="pub-job-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-job-location" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Location
              </label>
              <input
                id="pub-job-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Remote / Hybrid / New York"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="pub-job-salary" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Compensation Range
              </label>
              <input
                id="pub-job-salary"
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="e.g. $120,000 - $150,000 / yr"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="pub-job-deadline" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                <span className="inline-flex items-center space-x-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Application Closing Date</span>
                </span>
              </label>
              <input
                id="pub-job-deadline"
                type="date"
                value={closingDate}
                onChange={(e) => setClosingDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="pub-job-minscore" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Minimum ATS / AI Passing Score (%)
              </label>
              <input
                id="pub-job-minscore"
                type="number"
                min={30}
                max={95}
                value={minAiScore}
                onChange={(e) => setMinAiScore(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Description, Requirements & Skills */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Sparkles className="w-5 h-5 text-purple-600" />
            <h3 className="text-lg font-bold text-slate-900">2. Description, Requirements & Skills</h3>
          </div>

          <div>
            <label htmlFor="pub-job-desc" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Job Description *
            </label>
            <textarea
              id="pub-job-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe day-to-day responsibilities, team structure, and mission..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="pub-job-req" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Qualifications & Requirements *
            </label>
            <textarea
              id="pub-job-req"
              rows={3}
              required
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="List years of experience, degree/certifications, and core qualifications..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="pub-job-skills" className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Required Skills (comma-separated)
            </label>
            <input
              id="pub-job-skills"
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g. C#, .NET Core, React, TypeScript, SQL Server, Azure"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
            />
            {parsedSkills.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {parsedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full text-xs font-semibold"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Assessment Quiz Assignment */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <HelpCircle className="w-5 h-5 text-emerald-600" />
            <h3 className="text-lg font-bold text-slate-900">3. Step 5 Online Quiz Configuration</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setQuizMode('existing')}
              className={`p-4 rounded-xl border text-left transition-all ${
                quizMode === 'existing'
                  ? 'border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-100'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-sm">Use Existing Quiz</div>
              <div className="text-xs opacity-80 mt-0.5">Select from {existingQuizzes.length} available quizzes</div>
            </button>

            <button
              type="button"
              onClick={() => setQuizMode('new')}
              className={`p-4 rounded-xl border text-left transition-all ${
                quizMode === 'new'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-100'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-sm">Create New Quiz</div>
              <div className="text-xs opacity-80 mt-0.5">Author custom questions for this job</div>
            </button>

            <button
              type="button"
              onClick={() => setQuizMode('none')}
              className={`p-4 rounded-xl border text-left transition-all ${
                quizMode === 'none'
                  ? 'border-slate-700 bg-slate-100 text-slate-900 ring-2 ring-slate-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="font-bold text-sm">No Quiz (Skip Step 5)</div>
              <div className="text-xs opacity-80 mt-0.5">Qualified candidates move straight to Video</div>
            </button>
          </div>

          {quizMode === 'existing' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <label htmlFor="pub-existing-quiz" className="block text-xs font-bold text-slate-700 uppercase">
                Select Available Quiz
              </label>
              <select
                id="pub-existing-quiz"
                value={selectedQuizId}
                onChange={(e) => setSelectedQuizId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl p-3 text-sm text-slate-900"
              >
                {existingQuizzes.length === 0 && <option value="">No existing quizzes available</option>}
                {existingQuizzes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title} ({q.questions.length} questions • Pass {q.passingScore}%)
                  </option>
                ))}
              </select>
              {selectedQuizObj && (
                <div className="text-xs text-slate-600 bg-white border border-slate-200 p-3 rounded-lg">
                  <strong>{selectedQuizObj.title}</strong> — {selectedQuizObj.questions.length} questions, minimum{' '}
                  {selectedQuizObj.passingScore}% required to pass Step 5.
                </div>
              )}
            </div>
          )}

          {quizMode === 'new' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label htmlFor="pub-new-quiz-title" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    New Quiz Title *
                  </label>
                  <input
                    id="pub-new-quiz-title"
                    type="text"
                    value={newQuizTitle}
                    onChange={(e) => setNewQuizTitle(e.target.value)}
                    placeholder="e.g. Cloud & Backend Architecture Quiz"
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="pub-new-quiz-pass" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Passing Score (%)
                  </label>
                  <input
                    id="pub-new-quiz-pass"
                    type="number"
                    min={40}
                    max={100}
                    value={newQuizPassingScore}
                    onChange={(e) => setNewQuizPassingScore(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {newQuizQuestions.map((q, qIdx) => (
                  <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 uppercase">Question {qIdx + 1}</span>
                      {newQuizQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeQuestion(qIdx)}
                          className="text-rose-600 hover:text-rose-700 text-xs flex items-center space-x-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={q.text}
                      onChange={(e) => updateQuestion(qIdx, { text: e.target.value })}
                      placeholder={`Enter question ${qIdx + 1}...`}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-900"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center space-x-2">
                          <input
                            type="radio"
                            name={`correct_${q.id}`}
                            checked={q.correct === oIdx}
                            onChange={() => updateQuestion(qIdx, { correct: oIdx })}
                            aria-label={`Mark option ${oIdx + 1} correct`}
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                            placeholder={`Option ${oIdx + 1}`}
                            className="flex-1 bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900"
                          />
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">Select the radio button next to the correct answer.</p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addQuestion}
                className="bg-white hover:bg-slate-100 text-blue-700 border border-blue-200 px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Question</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={onCancel}
            className="bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 px-6 py-3 rounded-xl text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white px-8 py-3 rounded-xl text-sm font-bold shadow-lg flex items-center space-x-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {submitting
                ? isEditing
                  ? 'Saving Changes...'
                  : 'Publishing...'
                : isEditing
                ? 'Save & Update Job'
                : 'Publish Job Opening'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

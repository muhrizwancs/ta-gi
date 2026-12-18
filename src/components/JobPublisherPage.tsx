import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  Edit3,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronRight,
  Check,
  AlertCircle,
} from 'lucide-react';
import { Job, Quiz, QuizDifficulty, QuizQuestion, QuizQuestionType, WorkMode } from '../types';
import { parseSkillsInput, findQuizForJob, inferWorkMode } from '../utils/workflow';
import { CSV_QUIZ_TEMPLATE, parseCsvQuestions, parsePdfQuestionsText } from '../utils/quizParser';

export interface JobPublishPayload {
  title: string;
  department: string;
  workMode: WorkMode;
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
    description?: string;
    instructions?: string;
    status?: 'Published' | 'Draft';
    durationMinutes?: number;
    passingScore: number;
    maxAttempts?: number;
    focusLossThreshold?: number;
    shuffleQuestions?: boolean;
    shuffleOptions?: boolean;
    showResultsImmediately?: boolean;
    questions: QuizQuestion[];
  };
}

interface JobPublisherPageProps {
  existingQuizzes: Quiz[];
  initialJob?: Job | null;
  onCancel: () => void;
  onPublish: (payload: JobPublishPayload) => Promise<void>;
  onUpdate?: (jobId: string, payload: JobPublishPayload) => Promise<void>;
  onRefreshQuizzes?: () => Promise<void>;
  onCreateQuiz?: (quizData: Omit<Quiz, 'id'>) => Promise<Quiz>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const JobPublisherPage: React.FC<JobPublisherPageProps> = ({
  existingQuizzes,
  initialJob,
  onCancel,
  onPublish,
  onUpdate,
  onRefreshQuizzes,
  onCreateQuiz,
}) => {
  const isEditing = Boolean(initialJob);

  const [title, setTitle] = useState(initialJob?.title || '');
  const [department, setDepartment] = useState(initialJob?.department || 'Engineering');
  const [workMode, setWorkMode] = useState<WorkMode>(
    initialJob ? inferWorkMode(initialJob) : 'Hybrid'
  );
  const [location, setLocation] = useState(
    initialJob?.location && initialJob.location !== 'Remote'
      ? initialJob.location
      : 'Faysal House HQ, Karachi'
  );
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

  const [assignSectionOpen, setAssignSectionOpen] = useState(true);
  const [assignTab, setAssignTab] = useState<'existing' | 'new'>('existing');
  const [quizSearch, setQuizSearch] = useState('');
  const [refreshingQuizzes, setRefreshingQuizzes] = useState(false);

  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    initialJob
      ? (initialJob.quizId === null ? '' : (initialJob.quizId || initialLinkedQuiz?.id || ''))
      : ''
  );

  // Inline "2. Create New Quiz" state
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizDesc, setNewQuizDesc] = useState('');
  const [newQuizInstructions, setNewQuizInstructions] = useState('');
  const [newQuizDuration, setNewQuizDuration] = useState(30);
  const [newQuizPassingScore, setNewQuizPassingScore] = useState(60);
  const [newQuizMaxAttempts, setNewQuizMaxAttempts] = useState(1);
  const [newQuizFocusThreshold, setNewQuizFocusThreshold] = useState(3);
  const [newQuizShuffleQuestions, setNewQuizShuffleQuestions] = useState(false);
  const [newQuizShuffleOptions, setNewQuizShuffleOptions] = useState(false);
  const [newQuizShowResults, setNewQuizShowResults] = useState(true);
  const [newQuizQuestions, setNewQuizQuestions] = useState<QuizQuestion[]>([]);

  // Inline Question Builder state
  const [qType, setQType] = useState<QuizQuestionType>('SingleChoice');
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIndices, setQCorrectIndices] = useState<number[]>([0]);
  const [qMarks, setQMarks] = useState(1);
  const [qDifficulty, setQDifficulty] = useState<QuizDifficulty>('Medium');
  const [qCategory, setQCategory] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [quizBuilderMsg, setQuizBuilderMsg] = useState('');
  const [savingInlineQuiz, setSavingInlineQuiz] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const parsedSkills = parseSkillsInput(skillsText);

  const handleRefreshList = async () => {
    if (!onRefreshQuizzes) return;
    setRefreshingQuizzes(true);
    try {
      await onRefreshQuizzes();
    } finally {
      setRefreshingQuizzes(false);
    }
  };

  const handleQTypeChange = (nextType: QuizQuestionType) => {
    setQType(nextType);
    if (nextType === 'TrueFalse') {
      setQOptions(['True', 'False', '', '']);
      setQCorrectIndices([0]);
    } else if (qOptions[0] === 'True' && qOptions[1] === 'False' && !qOptions[2]) {
      setQOptions(['', '', '', '']);
      setQCorrectIndices([0]);
    }
  };

  const toggleInlineCorrect = (idx: number) => {
    if (qType === 'MultipleChoice') {
      setQCorrectIndices((prev) => {
        if (prev.includes(idx)) {
          const next = prev.filter((i) => i !== idx);
          return next.length > 0 ? next : [idx];
        }
        return [...prev, idx].sort((a, b) => a - b);
      });
    } else {
      setQCorrectIndices([idx]);
    }
  };

  const addInlineQuestion = () => {
    setQuizBuilderMsg('');
    if (!qText.trim()) {
      setQuizBuilderMsg('Please enter question text.');
      return;
    }
    const activeOptions =
      qType === 'TrueFalse'
        ? [qOptions[0].trim() || 'True', qOptions[1].trim() || 'False']
        : qOptions.map((o) => o.trim()).filter((o) => o.length > 0);
    if (activeOptions.length < 2) {
      setQuizBuilderMsg('Please enter at least 2 answer options.');
      return;
    }

    const nonEmptyMap: number[] = [];
    if (qType === 'TrueFalse') {
      nonEmptyMap.push(0, 1);
    } else {
      qOptions.forEach((o, i) => {
        if (o.trim().length > 0) nonEmptyMap.push(i);
      });
    }
    const mapped = qCorrectIndices.map((idx) => nonEmptyMap.indexOf(idx)).filter((i) => i >= 0);
    const finalCorrect = mapped.length > 0 ? mapped : [0];

    const newQ: QuizQuestion = {
      id: `q_inline_${Date.now()}_${newQuizQuestions.length + 1}`,
      type: qType,
      text: qText.trim(),
      options: activeOptions,
      correct: finalCorrect[0],
      correctIndices: finalCorrect,
      marks: Math.max(1, Number(qMarks) || 1),
      difficulty: qDifficulty,
      category: qCategory.trim() || undefined,
      explanation: qExplanation.trim() || undefined,
    };

    setNewQuizQuestions((prev) => [...prev, newQ]);
    setQText('');
    setQOptions(qType === 'TrueFalse' ? ['True', 'False', '', ''] : ['', '', '', '']);
    setQCorrectIndices([0]);
    setQCategory('');
    setQExplanation('');
    setQuizBuilderMsg('Question added to draft quiz. Ready for the next question.');
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([CSV_QUIZ_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'quiz_questions_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportInlineCsv = async () => {
    if (!csvFile) {
      setQuizBuilderMsg('Please select a CSV file first.');
      return;
    }
    const txt = await csvFile.text();
    const parsed = parseCsvQuestions(txt);
    if (parsed.length === 0) {
      setQuizBuilderMsg('No valid questions found in CSV file.');
      return;
    }
    setNewQuizQuestions((prev) => [...prev, ...parsed]);
    setCsvFile(null);
    if (csvInputRef.current) csvInputRef.current.value = '';
    setQuizBuilderMsg(`Imported ${parsed.length} question(s) from CSV.`);
  };

  const handleExtractInlinePdf = async () => {
    if (!pdfFile) {
      setQuizBuilderMsg('Please choose a PDF file first.');
      return;
    }
    setExtractingPdf(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PDF'));
        reader.readAsDataURL(pdfFile);
      });
      const res = await fetch('/api/quizzes/parse-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: pdfFile.name, fileBase64: base64 }),
      });
      const data = await res.json();
      let parsed: QuizQuestion[] = Array.isArray(data.questions) ? data.questions : [];
      if (parsed.length === 0 && pdfFile.name.toLowerCase().endsWith('.txt')) {
        parsed = parsePdfQuestionsText(await pdfFile.text());
      }
      if (parsed.length === 0) {
        setQuizBuilderMsg('Could not detect numbered questions/options in PDF.');
      } else {
        setNewQuizQuestions((prev) => [...prev, ...parsed]);
        setPdfFile(null);
        if (pdfInputRef.current) pdfInputRef.current.value = '';
        setQuizBuilderMsg(`Extracted ${parsed.length} question(s) from PDF (awaiting approval).`);
      }
    } catch {
      setQuizBuilderMsg('Failed to extract PDF questions.');
    } finally {
      setExtractingPdf(false);
    }
  };

  const handleSaveInlineQuizAndSelect = async () => {
    if (!newQuizTitle.trim()) {
      setQuizBuilderMsg('Please enter a Quiz title first.');
      return;
    }
    if (newQuizQuestions.length === 0) {
      setQuizBuilderMsg('Add at least 1 question (manually or via CSV/PDF) before creating.');
      return;
    }
    if (!onCreateQuiz) return;

    setSavingInlineQuiz(true);
    try {
      const created = await onCreateQuiz({
        jobId: initialJob?.id || '',
        title: newQuizTitle.trim(),
        description: newQuizDesc.trim(),
        instructions: newQuizInstructions.trim(),
        status: 'Published',
        durationMinutes: Number(newQuizDuration) || 0,
        passingScore: Number(newQuizPassingScore) || 60,
        maxAttempts: Number(newQuizMaxAttempts) || 1,
        focusLossThreshold: Number(newQuizFocusThreshold) || 3,
        shuffleQuestions: newQuizShuffleQuestions,
        shuffleOptions: newQuizShuffleOptions,
        showResultsImmediately: newQuizShowResults,
        createdAt: new Date().toISOString(),
        questions: newQuizQuestions,
      });
      setSelectedQuizId(created.id);
      setAssignTab('existing');
      setNewQuizTitle('');
      setNewQuizDesc('');
      setNewQuizInstructions('');
      setNewQuizQuestions([]);
      setQuizBuilderMsg('');
    } catch (e: any) {
      setQuizBuilderMsg(e?.message || 'Failed to create quiz.');
    } finally {
      setSavingInlineQuiz(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || !description.trim() || !requirements.trim()) {
      setError('Please complete Job Title, Description, and Requirements.');
      return;
    }

    const hasUnsavedInlineQuiz =
      assignTab === 'new' && newQuizTitle.trim().length > 0 && newQuizQuestions.length > 0;

    if (assignTab === 'new' && newQuizTitle.trim().length > 0 && newQuizQuestions.length === 0) {
      setError('Please add at least one question to your new quiz, or switch to Select Existing Quiz.');
      return;
    }

    if (workMode !== 'Remote' && !location.trim()) {
      setError(`Please enter an office location for ${workMode} work mode.`);
      return;
    }

    const effectiveQuizMode: 'none' | 'existing' | 'new' = hasUnsavedInlineQuiz
      ? 'new'
      : selectedQuizId
      ? 'existing'
      : 'none';

    setSubmitting(true);
    const resolvedLocation = workMode === 'Remote' ? 'Remote' : location.trim();
    const payload: JobPublishPayload = {
      title: title.trim(),
      department,
      workMode,
      location: resolvedLocation,
      type,
      status,
      description: description.trim(),
      requirements: requirements.trim(),
      skills: parsedSkills,
      salaryRange: salaryRange.trim(),
      closingDate,
      minAiScore,
      quizMode: effectiveQuizMode,
      selectedQuizId: effectiveQuizMode === 'existing' ? selectedQuizId : undefined,
      newQuiz:
        effectiveQuizMode === 'new'
          ? {
              title: newQuizTitle.trim(),
              description: newQuizDesc.trim(),
              instructions: newQuizInstructions.trim(),
              status: 'Published',
              durationMinutes: Number(newQuizDuration) || 0,
              passingScore: Number(newQuizPassingScore) || 60,
              maxAttempts: Number(newQuizMaxAttempts) || 1,
              focusLossThreshold: Number(newQuizFocusThreshold) || 3,
              shuffleQuestions: newQuizShuffleQuestions,
              shuffleOptions: newQuizShuffleOptions,
              showResultsImmediately: newQuizShowResults,
              questions: newQuizQuestions,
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

  const filteredQuizzes = existingQuizzes.filter((q) => {
    const query = quizSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      q.title.toLowerCase().includes(query) ||
      (q.description || '').toLowerCase().includes(query)
    );
  });

  const selectedCount =
    assignTab === 'new' && newQuizTitle.trim() && newQuizQuestions.length > 0
      ? 1
      : selectedQuizId
      ? 1
      : 0;

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onCancel}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 p-2 rounded-xl transition-colors"
            aria-label="Back to Jobs"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-[#262467] dark:text-white flex items-center gap-2">
              {isEditing ? <Edit3 className="w-6 h-6 text-[#0b7d7c] dark:text-teal-400" /> : <Briefcase className="w-6 h-6 text-[#0b7d7c] dark:text-teal-400" />}
              <span>{isEditing ? `Edit Job Opening: ${initialJob?.title}` : 'Create & Publish Job Opening'}</span>
            </h2>
            <p className="text-slate-600 dark:text-slate-300 text-sm">
              {isEditing
                ? 'Update role details, ATS screening threshold, job status, and assign or configure assessment quizzes.'
                : 'Define role details, required skills, ATS screening threshold, closing date, and assessment quiz.'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-xl text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Role Overview & Metadata */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Briefcase className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
            <h3 className="text-lg font-bold text-[#262467] dark:text-white">1. Position Details & Schedule</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={isEditing ? 'md:col-span-1' : 'md:col-span-2'}>
              <label htmlFor="pub-job-title" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Job Title *
              </label>
              <input
                id="pub-job-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Cloud Backend Engineer"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {isEditing && (
              <div>
                <label htmlFor="pub-job-status" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Job Status
                </label>
                <select
                  id="pub-job-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-semibold"
                >
                  <option value="Published">Published (Active)</option>
                  <option value="Draft">Draft</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="pub-job-dept" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Department *
              </label>
              <select
                id="pub-job-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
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
              <label htmlFor="pub-job-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Employment Type
              </label>
              <select
                id="pub-job-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-job-workmode" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Work Mode *
              </label>
              <select
                id="pub-job-workmode"
                value={workMode}
                onChange={(e) => {
                  const nextMode = e.target.value as WorkMode;
                  setWorkMode(nextMode);
                  if (nextMode !== 'Remote' && (!location.trim() || location.trim() === 'Remote')) {
                    setLocation(nextMode === 'Onsite' ? 'Faysal House HQ, Karachi' : 'Karachi (Hybrid)');
                  }
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Onsite">Onsite (Office Required)</option>
                <option value="Hybrid">Hybrid (Office + Remote)</option>
                <option value="Remote">Remote (100% Work From Home)</option>
              </select>
            </div>

            {workMode !== 'Remote' && (
              <div>
                <label htmlFor="pub-job-location" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  {workMode === 'Onsite' ? 'Office Location *' : 'Hybrid Office Location *'}
                </label>
                <input
                  id="pub-job-location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={
                    workMode === 'Onsite'
                      ? 'e.g. Faysal House, Shahrah-e-Faisal, Karachi'
                      : 'e.g. Karachi Head Office / 3 days onsite'
                  }
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label htmlFor="pub-job-salary" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Compensation Range
              </label>
              <input
                id="pub-job-salary"
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="e.g. $120,000 - $150,000 / yr"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="pub-job-deadline" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                <span className="inline-flex items-center space-x-1">
                  <Calendar className="w-3.5 h-3.5 text-[#0b7d7c] dark:text-teal-400" />
                  <span>Application Closing Date</span>
                </span>
              </label>
              <input
                id="pub-job-deadline"
                type="date"
                value={closingDate}
                onChange={(e) => setClosingDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="pub-job-minscore" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Minimum ATS / AI Passing Score (%)
              </label>
              <input
                id="pub-job-minscore"
                type="number"
                min={30}
                max={95}
                value={minAiScore}
                onChange={(e) => setMinAiScore(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Description, Requirements & Skills */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">2. Description, Requirements & Skills</h3>
          </div>

          <div>
            <label htmlFor="pub-job-desc" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Job Description *
            </label>
            <textarea
              id="pub-job-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe day-to-day responsibilities, team structure, and mission..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pub-job-req" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Qualifications & Requirements *
            </label>
            <textarea
              id="pub-job-req"
              rows={3}
              required
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="List years of experience, degree/certifications, and core qualifications..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pub-job-skills" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Required Skills (comma-separated)
            </label>
            <input
              id="pub-job-skills"
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g. C#, .NET Core, React, TypeScript, SQL Server, Azure"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
            />
            {parsedSkills.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {parsedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="bg-[#262467]/10 dark:bg-indigo-900/50 text-[#262467] dark:text-indigo-200 border border-[#262467]/20 dark:border-indigo-700/50 px-3 py-1 rounded-full text-xs font-semibold"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Assign Quiz (Optional) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAssignSectionOpen((prev) => !prev)}
              className="flex items-center gap-2.5 text-left"
            >
              {assignSectionOpen ? (
                <ChevronDown className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              ) : (
                <ChevronRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              )}
              <span className="text-lg font-bold text-[#262467] dark:text-white">Assign Quiz (Optional)</span>
              <span className="bg-[#262467] text-white text-xs font-bold px-2.5 py-0.5 rounded-md">
                {selectedCount} selected
              </span>
            </button>

            {selectedQuizId && assignTab === 'existing' && (
              <button
                type="button"
                onClick={() => setSelectedQuizId('')}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                Clear quiz assignment
              </button>
            )}
          </div>

          {assignSectionOpen && (
            <div className="space-y-4">
              {/* Two Tabs: 1. Select Existing Quiz | 2. Create New Quiz */}
              <div className="flex border-b border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setAssignTab('existing')}
                  className={`px-4 py-2.5 text-sm font-medium rounded-t-xl border border-b-0 transition -mb-px ${
                    assignTab === 'existing'
                      ? 'bg-white dark:bg-slate-900 text-[#262467] dark:text-white border-slate-200 dark:border-slate-700 font-semibold'
                      : 'bg-transparent text-[#0b7d7c] dark:text-teal-400 border-transparent hover:text-[#096463] dark:hover:text-teal-300'
                  }`}
                >
                  1. Select Existing Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setAssignTab('new')}
                  className={`px-4 py-2.5 text-sm font-medium rounded-t-xl border border-b-0 transition -mb-px ${
                    assignTab === 'new'
                      ? 'bg-white dark:bg-slate-900 text-[#262467] dark:text-white border-slate-200 dark:border-slate-700 font-semibold'
                      : 'bg-transparent text-[#0b7d7c] dark:text-teal-400 border-transparent hover:text-[#096463] dark:hover:text-teal-300'
                  }`}
                >
                  2. Create New Quiz
                </button>
              </div>

              {assignTab === 'existing' && (
                <div className="space-y-4 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={quizSearch}
                        onChange={(e) => setQuizSearch(e.target.value)}
                        placeholder="Search published quizzes"
                        aria-label="Search published quizzes"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/30"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleRefreshList}
                      disabled={refreshingQuizzes}
                      className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition"
                    >
                      <RefreshCw className={`w-4 h-4 ${refreshingQuizzes ? 'animate-spin' : ''}`} />
                      <span>Refresh list</span>
                    </button>
                  </div>

                  {filteredQuizzes.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <div>No matching quizzes found.</div>
                      <button
                        type="button"
                        onClick={() => setAssignTab('new')}
                        className="text-[#0b7d7c] dark:text-teal-400 font-semibold hover:underline"
                      >
                        Switch to &ldquo;2. Create New Quiz&rdquo; to create one now
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {filteredQuizzes.map((q) => {
                        const isSelected = selectedQuizId === q.id;
                        const totalMarks = (q.questions || []).reduce(
                          (sum, item) => sum + (Number(item.marks) || 1),
                          0
                        );
                        return (
                          <div
                            key={q.id}
                            onClick={() => setSelectedQuizId(isSelected ? '' : q.id)}
                            className={`p-3.5 rounded-xl border cursor-pointer transition flex items-center justify-between gap-3 ${
                              isSelected
                                ? 'border-[#0b7d7c] bg-[#0b7d7c]/10 dark:bg-teal-900/30 ring-1 ring-[#0b7d7c]/30'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={`w-5 h-5 rounded-md border mt-0.5 flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? 'bg-[#0b7d7c] border-[#0b7d7c] text-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5" />}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{q.title}</span>
                                  <span
                                    className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                                      q.status === 'Draft'
                                        ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    {q.status === 'Draft' ? 'Draft' : 'Published'}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {q.questions?.length || 0} questions · {totalMarks} marks ·{' '}
                                  {q.durationMinutes === 0 ? 'No time limit' : `${q.durationMinutes ?? 15} min`} · Pass{' '}
                                  {q.passingScore}%
                                  {q.description ? ` — ${q.description}` : ''}
                                </div>
                              </div>
                            </div>

                            <span className="text-xs font-semibold text-[#0b7d7c] dark:text-teal-400 shrink-0">
                              {isSelected ? 'Selected' : 'Select'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {assignTab === 'new' && (
                <div className="space-y-5 pt-2">
                  {quizBuilderMsg && (
                    <div className="bg-[#0b7d7c]/10 dark:bg-teal-900/30 border border-[#0b7d7c]/30 dark:border-teal-700/60 text-[#262467] dark:text-teal-200 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{quizBuilderMsg}</span>
                    </div>
                  )}

                  {/* Quiz Metadata inside Job Creator */}
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="inline-quiz-title" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Quiz title *
                        </label>
                        <input
                          id="inline-quiz-title"
                          type="text"
                          value={newQuizTitle}
                          onChange={(e) => setNewQuizTitle(e.target.value)}
                          placeholder="e.g. Senior Backend Technical Assessment"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="inline-quiz-desc" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Description
                        </label>
                        <input
                          id="inline-quiz-desc"
                          type="text"
                          value={newQuizDesc}
                          onChange={(e) => setNewQuizDesc(e.target.value)}
                          placeholder="Brief overview shown in Quizzes Management"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="inline-quiz-inst" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Instructions shown to candidates
                      </label>
                      <textarea
                        id="inline-quiz-inst"
                        rows={2}
                        value={newQuizInstructions}
                        onChange={(e) => setNewQuizInstructions(e.target.value)}
                        placeholder="Optional instructions displayed before starting..."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Duration (min, 0 = none)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={newQuizDuration}
                          onChange={(e) => setNewQuizDuration(Number(e.target.value))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Passing score (%)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={newQuizPassingScore}
                          onChange={(e) => setNewQuizPassingScore(Number(e.target.value))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Maximum attempts
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={newQuizMaxAttempts}
                          onChange={(e) => setNewQuizMaxAttempts(Number(e.target.value))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Focus-loss threshold
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={newQuizFocusThreshold}
                          onChange={(e) => setNewQuizFocusThreshold(Number(e.target.value))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-5 text-xs text-slate-700 dark:text-slate-200 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQuizShuffleQuestions}
                          onChange={(e) => setNewQuizShuffleQuestions(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <span>Shuffle question order</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQuizShuffleOptions}
                          onChange={(e) => setNewQuizShuffleOptions(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <span>Shuffle answer options</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQuizShowResults}
                          onChange={(e) => setNewQuizShowResults(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <span>Show results immediately</span>
                      </label>
                    </div>
                  </div>

                  {/* Manual Add a question + Bulk import (CSV / PDF) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Add a question manually */}
                    <div className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">Add a question</h4>
                      <select
                        value={qType}
                        onChange={(e) => handleQTypeChange(e.target.value as QuizQuestionType)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="SingleChoice">Multiple choice – one correct answer</option>
                        <option value="MultipleChoice">Multiple choice – multiple answers</option>
                        <option value="TrueFalse">True / False</option>
                      </select>

                      <textarea
                        rows={2}
                        value={qText}
                        onChange={(e) => setQText(e.target.value)}
                        placeholder="Question text..."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                      />

                      <div className="space-y-1.5">
                        {OPTION_LETTERS.slice(0, qType === 'TrueFalse' ? 2 : 4).map((letter, idx) => (
                          <div key={letter} className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
                            <span className="w-8 flex items-center justify-center bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300">
                              {letter}
                            </span>
                            <input
                              type="text"
                              value={qOptions[idx]}
                              onChange={(e) => {
                                const next = [...qOptions] as [string, string, string, string];
                                next[idx] = e.target.value;
                                setQOptions(next);
                              }}
                              placeholder={`Answer option ${letter}`}
                              className="flex-1 px-2.5 py-1.5 text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                            <label className="w-9 flex items-center justify-center bg-slate-50 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700 cursor-pointer">
                              <input
                                type={qType === 'MultipleChoice' ? 'checkbox' : 'radio'}
                                name="inline_q_correct"
                                checked={qCorrectIndices.includes(idx)}
                                onChange={() => toggleInlineCorrect(idx)}
                                className="w-3.5 h-3.5 text-[#0b7d7c]"
                              />
                            </label>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={qMarks}
                          onChange={(e) => setQMarks(Number(e.target.value))}
                          placeholder="Marks"
                          className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={qDifficulty}
                          onChange={(e) => setQDifficulty(e.target.value as QuizDifficulty)}
                          className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        >
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                        <input
                          type="text"
                          value={qCategory}
                          onChange={(e) => setQCategory(e.target.value)}
                          placeholder="Category"
                          className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={addInlineQuestion}
                        className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-2 rounded-xl text-xs font-semibold"
                      >
                        Add question
                      </button>
                    </div>

                    {/* Bulk import CSV / PDF */}
                    <div className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-4">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">Bulk import</h4>

                      <div className="space-y-2">
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          CSV file, UTF-8 (
                          <button
                            type="button"
                            onClick={handleDownloadCsvTemplate}
                            className="text-[#0b7d7c] dark:text-teal-400 hover:underline font-medium"
                          >
                            download template
                          </button>
                          ). Types: SingleChoice, MultipleChoice (A|C), TrueFalse.
                        </p>
                        <div className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                          <input
                            ref={csvInputRef}
                            type="file"
                            accept=".csv,text/csv"
                            onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                            className="flex-1 text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-1.5 file:px-2.5 file:border-0 file:border-r file:border-slate-300 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 dark:file:text-slate-200 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={handleImportInlineCsv}
                            className="border-l border-[#0b7d7c] dark:border-teal-600 text-[#0b7d7c] dark:text-teal-400 hover:bg-[#0b7d7c]/10 px-3 py-1.5 text-xs font-semibold shrink-0"
                          >
                            Import CSV
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          Text-based PDF: numbered questions, options A. B. C. D., and &ldquo;Correct Answer: B&rdquo;.
                          Imported as &ldquo;awaiting approval&rdquo;.
                        </p>
                        <div className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                          <input
                            ref={pdfInputRef}
                            type="file"
                            accept=".pdf,application/pdf,.txt"
                            onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                            className="flex-1 text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-1.5 file:px-2.5 file:border-0 file:border-r file:border-slate-300 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 dark:file:text-slate-200 cursor-pointer"
                          />
                          <button
                            type="button"
                            disabled={extractingPdf}
                            onClick={handleExtractInlinePdf}
                            className="border-l border-[#0b7d7c] dark:border-teal-600 text-[#0b7d7c] dark:text-teal-400 hover:bg-[#0b7d7c]/10 px-3 py-1.5 text-xs font-semibold shrink-0"
                          >
                            {extractingPdf ? 'Extracting...' : 'Extract from PDF'}
                          </button>
                        </div>
                      </div>

                      {newQuizQuestions.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-2">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                            <span>Draft Questions ({newQuizQuestions.length})</span>
                            {onCreateQuiz && (
                              <button
                                type="button"
                                disabled={savingInlineQuiz}
                                onClick={handleSaveInlineQuizAndSelect}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1 rounded-lg text-[11px] font-semibold"
                              >
                                {savingInlineQuiz ? 'Saving...' : 'Save & Select Quiz'}
                              </button>
                            )}
                          </div>
                          <div className="max-h-36 overflow-y-auto space-y-1.5">
                            {newQuizQuestions.map((q, idx) => (
                              <div
                                key={q.id || idx}
                                className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                              >
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {idx + 1}. {q.text}
                                  {q.awaitingApproval && (
                                    <span className="ml-1.5 text-[10px] text-amber-700 dark:text-amber-400 font-bold">(Awaiting approval)</span>
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNewQuizQuestions((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-rose-600 dark:text-rose-400 hover:text-rose-700 shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={onCancel}
            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-6 py-3 rounded-xl text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#0b7d7c] hover:bg-[#096463] disabled:opacity-60 text-white px-8 py-3 rounded-xl text-sm font-bold shadow-lg flex items-center space-x-2"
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

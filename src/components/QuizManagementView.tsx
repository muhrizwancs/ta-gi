import React, { useState, useRef } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Upload,
  FileSpreadsheet,
  FileText,
  ArrowLeft,
  Clock,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';
import { Job, Quiz, QuizDifficulty, QuizQuestion, QuizQuestionType } from '../types';
import { CSV_QUIZ_TEMPLATE, parseCsvQuestions, parsePdfQuestionsText } from '../utils/quizParser';
import { findQuizForJob } from '../utils/workflow';

interface QuizManagementViewProps {
  quizzes: Quiz[];
  jobs: Job[];
  applicationsCountByQuiz?: Record<string, number>;
  canManage: boolean;
  onCreateQuiz: (quizData: Omit<Quiz, 'id'>) => Promise<Quiz>;
  onUpdateQuiz: (quizId: string, quizData: Partial<Quiz>) => Promise<Quiz>;
  onDeleteQuiz: (quizId: string) => Promise<void>;
  onRefreshQuizzes?: () => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizManagementView: React.FC<QuizManagementViewProps> = ({
  quizzes,
  jobs,
  applicationsCountByQuiz = {},
  canManage,
  onCreateQuiz,
  onUpdateQuiz,
  onDeleteQuiz,
  onRefreshQuizzes,
}) => {
  const [mode, setMode] = useState<'list' | 'metadata' | 'questions'>('list');
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [reviewingQuiz, setReviewingQuiz] = useState<Quiz | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [linkedJobsModalQuiz, setLinkedJobsModalQuiz] = useState<Quiz | null>(null);

  // Quiz Metadata state (matching screenshot 2 & 3)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [passingScore, setPassingScore] = useState<number>(60);
  const [maxAttempts, setMaxAttempts] = useState<number>(1);
  const [focusLossThreshold, setFocusLossThreshold] = useState<number>(3);
  const [availableFrom, setAvailableFrom] = useState('');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [showResultsImmediately, setShowResultsImmediately] = useState(true);
  const [quizStatus, setQuizStatus] = useState<'Published' | 'Draft'>('Draft');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);

  // Question Builder state (matching screenshot 5 & 6)
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [qType, setQType] = useState<QuizQuestionType>('SingleChoice');
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIndices, setQCorrectIndices] = useState<number[]>([0]);
  const [qMarks, setQMarks] = useState<number>(1);
  const [qDifficulty, setQDifficulty] = useState<QuizDifficulty>('Medium');
  const [qCategory, setQCategory] = useState('');
  const [qExplanation, setQExplanation] = useState('');

  // Bulk import state
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const resetQuestionForm = (nextType: QuizQuestionType = 'SingleChoice') => {
    setEditingQuestionIdx(null);
    setQType(nextType);
    setQText('');
    setQOptions(nextType === 'TrueFalse' ? ['True', 'False', '', ''] : ['', '', '', '']);
    setQCorrectIndices([0]);
    setQMarks(1);
    setQDifficulty('Medium');
    setQCategory('');
    setQExplanation('');
  };

  const openCreateFlow = () => {
    setEditingQuizId(null);
    setTitle('');
    setDescription('');
    setInstructions('');
    setDurationMinutes(30);
    setPassingScore(60);
    setMaxAttempts(1);
    setFocusLossThreshold(3);
    setAvailableFrom('');
    setShuffleQuestions(false);
    setShuffleOptions(false);
    setShowResultsImmediately(true);
    setQuizStatus('Draft');
    setQuestions([]);
    resetQuestionForm('SingleChoice');
    setFeedback(null);
    setMode('metadata');
  };

  const openEditFlow = (quiz: Quiz, startStep: 'metadata' | 'questions' = 'questions') => {
    setEditingQuizId(quiz.id);
    setTitle(quiz.title || '');
    setDescription(quiz.description || '');
    setInstructions(quiz.instructions || '');
    setDurationMinutes(quiz.durationMinutes ?? 30);
    setPassingScore(quiz.passingScore ?? 60);
    setMaxAttempts(quiz.maxAttempts ?? 1);
    setFocusLossThreshold(quiz.focusLossThreshold ?? 3);
    setAvailableFrom(quiz.availableFrom || '');
    setShuffleQuestions(Boolean(quiz.shuffleQuestions));
    setShuffleOptions(Boolean(quiz.shuffleOptions));
    setShowResultsImmediately(quiz.showResultsImmediately !== false);
    setQuizStatus(quiz.status === 'Draft' ? 'Draft' : 'Published');
    setQuestions(JSON.parse(JSON.stringify(quiz.questions || [])));
    resetQuestionForm('SingleChoice');
    setFeedback(null);
    setMode(startStep);
  };

  const handleQuestionTypeChange = (nextType: QuizQuestionType) => {
    setQType(nextType);
    if (nextType === 'TrueFalse') {
      setQOptions(['True', 'False', '', '']);
      setQCorrectIndices([0]);
    } else if (nextType === 'SingleChoice') {
      if (qOptions[0] === 'True' && qOptions[1] === 'False' && !qOptions[2] && !qOptions[3]) {
        setQOptions(['', '', '', '']);
      }
      setQCorrectIndices([qCorrectIndices[0] ?? 0]);
    }
  };

  const toggleCorrectOption = (idx: number) => {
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

  const handleSaveQuestion = () => {
    setFeedback(null);
    if (!qText.trim()) {
      setFeedback({ type: 'error', text: 'Please enter the question text.' });
      return;
    }

    const activeOptions =
      qType === 'TrueFalse'
        ? [qOptions[0].trim() || 'True', qOptions[1].trim() || 'False']
        : qOptions.map((o) => o.trim()).filter((o) => o.length > 0);

    if (activeOptions.length < 2) {
      setFeedback({ type: 'error', text: 'Please provide at least 2 answer options.' });
      return;
    }

    // Remap selected correct indices onto active non-empty options
    const nonEmptyMap: number[] = [];
    if (qType === 'TrueFalse') {
      nonEmptyMap.push(0, 1);
    } else {
      qOptions.forEach((o, i) => {
        if (o.trim().length > 0) nonEmptyMap.push(i);
      });
    }

    const mappedCorrectIndices = qCorrectIndices
      .map((origIdx) => nonEmptyMap.indexOf(origIdx))
      .filter((i) => i >= 0);

    const finalCorrectIndices = mappedCorrectIndices.length > 0 ? mappedCorrectIndices : [0];

    const builtQuestion: QuizQuestion = {
      id: editingQuestionIdx !== null ? questions[editingQuestionIdx].id : `q_${Date.now()}_${questions.length + 1}`,
      type: qType,
      text: qText.trim(),
      options: activeOptions,
      correct: finalCorrectIndices[0],
      correctIndices: finalCorrectIndices,
      marks: Math.max(1, Number(qMarks) || 1),
      difficulty: qDifficulty,
      category: qCategory.trim() || undefined,
      explanation: qExplanation.trim() || undefined,
      awaitingApproval: false,
    };

    if (editingQuestionIdx !== null) {
      setQuestions((prev) => prev.map((q, i) => (i === editingQuestionIdx ? builtQuestion : q)));
      setFeedback({ type: 'success', text: 'Question updated. Ready for the next question.' });
    } else {
      setQuestions((prev) => [...prev, builtQuestion]);
      setFeedback({ type: 'success', text: 'Question added! Form cleared for your next question.' });
    }

    resetQuestionForm(qType === 'TrueFalse' ? 'TrueFalse' : 'SingleChoice');
  };

  const handleEditExistingQuestion = (idx: number) => {
    const q = questions[idx];
    const resolvedType: QuizQuestionType = q.type || 'SingleChoice';
    setEditingQuestionIdx(idx);
    setQType(resolvedType);
    setQText(q.text);
    setQOptions([
      q.options[0] || '',
      q.options[1] || '',
      q.options[2] || '',
      q.options[3] || '',
    ]);
    setQCorrectIndices(
      q.correctIndices && q.correctIndices.length > 0 ? q.correctIndices : [q.correct ?? 0]
    );
    setQMarks(q.marks ?? 1);
    setQDifficulty(q.difficulty || 'Medium');
    setQCategory(q.category || '');
    setQExplanation(q.explanation || '');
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

  const handleImportCsv = async () => {
    if (!csvFile) {
      setFeedback({ type: 'error', text: 'Please select a UTF-8 CSV file first.' });
      return;
    }
    setImportingCsv(true);
    setFeedback(null);
    try {
      const text = await csvFile.text();
      const parsed = parseCsvQuestions(text);
      if (parsed.length === 0) {
        setFeedback({ type: 'error', text: 'No valid questions found in CSV. Check the template format.' });
      } else {
        setQuestions((prev) => [...prev, ...parsed]);
        setCsvFile(null);
        if (csvInputRef.current) csvInputRef.current.value = '';
        setFeedback({ type: 'success', text: `Imported ${parsed.length} question(s) from CSV.` });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Failed to read CSV file.' });
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExtractPdf = async () => {
    if (!pdfFile) {
      setFeedback({ type: 'error', text: 'Please choose a text-based PDF file first.' });
      return;
    }
    setExtractingPdf(true);
    setFeedback(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PDF file'));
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
        const txt = await pdfFile.text();
        parsed = parsePdfQuestionsText(txt);
      }

      if (parsed.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Could not detect numbered questions (e.g. "1. Question", "A. Option", "Correct Answer: B") in that PDF.',
        });
      } else {
        setQuestions((prev) => [...prev, ...parsed]);
        setPdfFile(null);
        if (pdfInputRef.current) pdfInputRef.current.value = '';
        setFeedback({
          type: 'success',
          text: `Extracted ${parsed.length} question(s) from PDF marked as "awaiting approval". Review and approve below.`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Failed to extract questions from PDF.' });
    } finally {
      setExtractingPdf(false);
    }
  };

  const handlePersistQuiz = async (targetStatus: 'Published' | 'Draft') => {
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Quiz title is required.' });
      setMode('metadata');
      return;
    }

    setSaving(true);
    setFeedback(null);
    const payload: Omit<Quiz, 'id'> = {
      jobId: '',
      title: title.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      status: targetStatus,
      durationMinutes: Number(durationMinutes) || 0,
      passingScore: Number(passingScore) || 60,
      maxAttempts: Math.max(1, Number(maxAttempts) || 1),
      focusLossThreshold: Math.max(0, Number(focusLossThreshold) || 0),
      availableFrom: availableFrom || '',
      shuffleQuestions,
      shuffleOptions,
      showResultsImmediately,
      createdAt: editingQuizId
        ? quizzes.find((q) => q.id === editingQuizId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
      questions,
    };

    try {
      if (editingQuizId) {
        const existingJobId = quizzes.find((q) => q.id === editingQuizId)?.jobId || '';
        await onUpdateQuiz(editingQuizId, { ...payload, jobId: existingJobId });
      } else {
        await onCreateQuiz(payload);
      }
      setMode('list');
      setEditingQuizId(null);
    } catch (e: any) {
      setFeedback({ type: 'error', text: e?.message || 'Failed to save quiz.' });
    } finally {
      setSaving(false);
    }
  };

  const pendingApprovalCount = questions.filter((q) => q.awaitingApproval).length;
  const totalMarksInEditor = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);

  // ==================== METADATA FORM ====================
  if (mode === 'metadata') {
    return (
      <div className="space-y-4 w-full">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#262467] dark:text-white">
            {editingQuizId ? `Edit Quiz Settings — ${title}` : 'Create New Quiz'}
          </h2>
          <button
            type="button"
            onClick={() => setMode('list')}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#262467] dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Quizzes</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) {
              setFeedback({ type: 'error', text: 'Please enter a Quiz title.' });
              return;
            }
            setFeedback(null);
            setMode('questions');
          }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4"
        >
          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                feedback.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="quiz-meta-title" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Quiz title
            </label>
            <input
              id="quiz-meta-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AI Engineer Quiz"
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/25 focus:border-[#0b7d7c]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="quiz-meta-desc" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Description
              </label>
              <textarea
                id="quiz-meta-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. For AI Engineer Role"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/25 focus:border-[#0b7d7c]"
              />
            </div>

            <div>
              <label htmlFor="quiz-meta-inst" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Instructions shown to candidates
              </label>
              <textarea
                id="quiz-meta-inst"
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Read each question carefully before submitting."
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/25 focus:border-[#0b7d7c]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="quiz-meta-duration" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Duration (min, 0 = none)
              </label>
              <input
                id="quiz-meta-duration"
                type="number"
                min={0}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="quiz-meta-passing" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Passing score (%)
              </label>
              <input
                id="quiz-meta-passing"
                type="number"
                min={1}
                max={100}
                step="0.01"
                value={passingScore}
                onChange={(e) => setPassingScore(Number(e.target.value))}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="quiz-meta-attempts" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Maximum attempts
              </label>
              <input
                id="quiz-meta-attempts"
                type="number"
                min={1}
                max={10}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="quiz-meta-focus" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Focus-loss threshold
              </label>
              <input
                id="quiz-meta-focus"
                type="number"
                min={0}
                max={20}
                value={focusLossThreshold}
                onChange={(e) => setFocusLossThreshold(Number(e.target.value))}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center pt-0.5">
            <div className="md:col-span-5">
              <label htmlFor="quiz-meta-available" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Available from (Pakistan time, optional)
              </label>
              <input
                id="quiz-meta-available"
                type="datetime-local"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-7 flex flex-wrap items-center gap-x-5 gap-y-2 md:pt-5">
              <label className="flex items-center space-x-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0b7d7c]"
                />
                <span>Shuffle question order</span>
              </label>

              <label className="flex items-center space-x-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0b7d7c]"
                />
                <span>Shuffle answer options</span>
              </label>

              <label className="flex items-center space-x-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showResultsImmediately}
                  onChange={(e) => setShowResultsImmediately(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0b7d7c]"
                />
                <span>Show results immediately</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
              Start time is stored as UTC. Published quizzes stay active until manually unpublished or archived.
            </p>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2 rounded-xl text-xs font-semibold shadow-sm transition whitespace-nowrap"
              >
                Next – Add Questions
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ==================== QUESTION BUILDER + BULK IMPORT ====================
  if (mode === 'questions') {
    return (
      <div className="space-y-6 w-full">
        {/* Top Quiz Builder Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => setMode('metadata')}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quiz Settings</span>
              </button>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title || 'Untitled Quiz'}</h2>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-md font-semibold ${
                  quizStatus === 'Published' ? 'bg-emerald-600 text-white' : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                }`}
              >
                {quizStatus}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {questions.length} question{questions.length === 1 ? '' : 's'} · {totalMarksInEditor} total marks ·{' '}
              {durationMinutes > 0 ? `${durationMinutes} min` : 'No time limit'} · Passing: {passingScore}%
              {pendingApprovalCount > 0 && (
                <span className="ml-2 text-amber-700 dark:text-amber-400 font-semibold">
                  ({pendingApprovalCount} awaiting approval)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Back to List
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handlePersistQuiz('Draft')}
              className="border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handlePersistQuiz('Published')}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : editingQuizId ? 'Save & Publish Quiz' : 'Publish Quiz'}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
              feedback.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{feedback.text}</span>
            </div>
            <button type="button" onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Add a Question + Bulk Import */}
          <div className="xl:col-span-5 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingQuestionIdx !== null ? `Edit question #${editingQuestionIdx + 1}` : 'Add a question'}
                </h3>
                {editingQuestionIdx !== null && (
                  <button
                    type="button"
                    onClick={() => resetQuestionForm('SingleChoice')}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="q-builder-type" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                  Question type
                </label>
                <select
                  id="q-builder-type"
                  value={qType}
                  onChange={(e) => handleQuestionTypeChange(e.target.value as QuizQuestionType)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="SingleChoice">Multiple choice – one correct answer</option>
                  <option value="MultipleChoice">Multiple choice – multiple answers</option>
                  <option value="TrueFalse">True / False</option>
                </select>
              </div>

              <div>
                <label htmlFor="q-builder-text" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                  Question text
                </label>
                <textarea
                  id="q-builder-text"
                  rows={3}
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Enter the question prompt..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                {OPTION_LETTERS.slice(0, qType === 'TrueFalse' ? 2 : 4).map((letter, idx) => {
                  const isChecked = qCorrectIndices.includes(idx);
                  return (
                    <div
                      key={letter}
                      className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-[#0b7d7c]/30"
                    >
                      <span className="w-10 flex items-center justify-center bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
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
                        aria-label={`Answer option ${letter}`}
                        className="flex-1 px-3 py-2 text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                      <label className="w-11 flex items-center justify-center bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 cursor-pointer shrink-0">
                        <input
                          type={qType === 'MultipleChoice' ? 'checkbox' : 'radio'}
                          name="builder_correct_option"
                          checked={isChecked}
                          onChange={() => toggleCorrectOption(idx)}
                          aria-label={`Mark option ${letter} as correct`}
                          className="w-4 h-4 text-[#0b7d7c] cursor-pointer"
                        />
                      </label>
                    </div>
                  );
                })}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select the correct answer on the right of the option. Leave unused options empty.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="q-builder-marks" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    Marks
                  </label>
                  <input
                    id="q-builder-marks"
                    type="number"
                    min={1}
                    max={50}
                    value={qMarks}
                    onChange={(e) => setQMarks(Number(e.target.value))}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="q-builder-diff" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    Difficulty
                  </label>
                  <select
                    id="q-builder-diff"
                    value={qDifficulty}
                    onChange={(e) => setQDifficulty(e.target.value as QuizDifficulty)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="q-builder-cat" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    Category
                  </label>
                  <input
                    id="q-builder-cat"
                    type="text"
                    value={qCategory}
                    onChange={(e) => setQCategory(e.target.value)}
                    placeholder="Optional"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="q-builder-exp" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                  Explanation (optional)
                </label>
                <textarea
                  id="q-builder-exp"
                  rows={2}
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Shown in answer review..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveQuestion}
                  className="bg-[#262467] hover:bg-[#1b194d] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition"
                >
                  {editingQuestionIdx !== null ? 'Update question' : 'Add question'}
                </button>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  After saving, the form is ready for the next question.
                </p>
              </div>
            </div>

            {/* Bulk Import Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Bulk import</h3>

              {/* CSV Bulk Import */}
              <div className="space-y-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  CSV file, UTF-8 (
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="text-[#0b7d7c] dark:text-teal-400 hover:underline font-medium"
                  >
                    download template
                  </button>
                  ). Types: SingleChoice, MultipleChoice (answers like A|C), TrueFalse.
                </p>
                <div className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800">
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                    aria-label="Choose CSV file"
                    className="flex-1 text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:border-0 file:border-r file:border-slate-300 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-900 file:text-slate-700 dark:file:text-slate-200 file:font-medium hover:file:bg-slate-100 cursor-pointer"
                  />
                  <button
                    type="button"
                    disabled={importingCsv}
                    onClick={handleImportCsv}
                    className="border-l border-[#0b7d7c] dark:border-teal-600 text-[#0b7d7c] dark:text-teal-400 hover:bg-[#0b7d7c]/10 px-4 py-2 text-xs font-semibold shrink-0 transition"
                  >
                    {importingCsv ? 'Importing...' : 'Import CSV'}
                  </button>
                </div>
              </div>

              {/* PDF Bulk Import */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  Text-based PDF: numbered questions, options A. B. C. D., and a &ldquo;Correct Answer: B&rdquo; line.
                  Imported as &ldquo;awaiting approval&rdquo;.
                </p>
                <div className="flex items-stretch border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf,application/pdf,.txt"
                    onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                    aria-label="Choose PDF file"
                    className="flex-1 text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:border-0 file:border-r file:border-slate-300 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-900 file:text-slate-700 dark:file:text-slate-200 file:font-medium hover:file:bg-slate-100 cursor-pointer"
                  />
                  <button
                    type="button"
                    disabled={extractingPdf}
                    onClick={handleExtractPdf}
                    className="border-l border-[#0b7d7c] dark:border-teal-600 text-[#0b7d7c] dark:text-teal-400 hover:bg-[#0b7d7c]/10 px-4 py-2 text-xs font-semibold shrink-0 transition"
                  >
                    {extractingPdf ? 'Extracting...' : 'Extract from PDF'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Question Bank & Approval Queue */}
          <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Questions ({questions.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Review added, CSV-imported, and PDF-extracted questions before publishing.
                </p>
              </div>
              {pendingApprovalCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setQuestions((prev) => prev.map((q) => ({ ...q, awaitingApproval: false })))
                  }
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve All ({pendingApprovalCount})</span>
                </button>
              )}
            </div>

            {questions.length === 0 ? (
              <div className="py-12 text-center space-y-2 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">No questions added yet</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Use the manual form on the left, import from a CSV template, or extract questions directly from a PDF.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q, idx) => {
                  const correctSet = new Set(
                    q.correctIndices && q.correctIndices.length > 0 ? q.correctIndices : [q.correct]
                  );
                  return (
                    <div
                      key={q.id || idx}
                      className={`border rounded-xl p-4 space-y-2.5 transition ${
                        q.awaitingApproval
                          ? 'bg-amber-50/40 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                          : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-bold text-slate-900 dark:text-white text-xs">#{idx + 1}</span>
                          <span className="bg-[#262467]/10 dark:bg-indigo-900/50 text-[#262467] dark:text-indigo-200 border border-[#262467]/20 dark:border-indigo-700/50 px-2 py-0.5 rounded font-semibold">
                            {q.type === 'MultipleChoice'
                              ? 'Multiple Choice'
                              : q.type === 'TrueFalse'
                              ? 'True / False'
                              : 'Single Choice'}
                          </span>
                          <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded font-medium">
                            {q.marks || 1} mark{(q.marks || 1) > 1 ? 's' : ''}
                          </span>
                          {q.difficulty && (
                            <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded">
                              {q.difficulty}
                            </span>
                          )}
                          {q.category && (
                            <span className="bg-[#0b7d7c]/10 dark:bg-teal-900/40 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/20 dark:border-teal-700/50 px-2 py-0.5 rounded">
                              {q.category}
                            </span>
                          )}
                          {q.awaitingApproval && (
                            <span className="bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded font-bold">
                              Awaiting approval
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {q.awaitingApproval && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, awaitingApproval: false } : item
                                  )
                                )
                              }
                              className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditExistingQuestion(idx)}
                            className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                            className="bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{q.text}</div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = correctSet.has(oIdx);
                          return (
                            <div
                              key={oIdx}
                              className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 ${
                                isCorrect
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-bold">{OPTION_LETTERS[oIdx] || oIdx + 1}.</span>
                              <span className="flex-1">{opt}</span>
                              {isCorrect && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      {q.explanation && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5">
                          <strong>Explanation:</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== QUIZZES LIST VIEW ====================
  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
        <div>
          <h2 className="text-2xl font-bold text-[#262467] dark:text-white">Quizzes Management</h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm">
            Create assessments, configure timings and shuffling, and import questions via CSV, PDF, or manual entry.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {onRefreshQuizzes && (
            <button
              type="button"
              onClick={onRefreshQuizzes}
              className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openCreateFlow}
              className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-sm transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create New Quiz</span>
            </button>
          )}
        </div>
      </div>

      {/* Horizontally Scrollable Quizzes Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[960px] w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Quiz</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Status</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Questions</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Marks</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Duration</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Passing</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Attempts</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Jobs</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">Created</th>
                <th className="py-3.5 px-4 text-left whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {quizzes.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                    No quizzes created yet. Click &ldquo;Create New Quiz&rdquo; to get started.
                  </td>
                </tr>
              ) : (
                quizzes.map((quiz) => {
                  const totalMarks = (quiz.questions || []).reduce(
                    (sum, q) => sum + (Number(q.marks) || 1),
                    0
                  );
                  const linkedJobs = jobs.filter(
                    (j) => findQuizForJob(j, quizzes)?.id === quiz.id
                  );
                  const statusLabel = quiz.status === 'Draft' ? 'Draft' : 'Published';
                  const durationLabel =
                    quiz.durationMinutes === 0
                      ? 'No limit'
                      : `${quiz.durationMinutes ?? 15} min`;
                  const createdStr = quiz.createdAt
                    ? new Date(quiz.createdAt).toLocaleDateString('en-US')
                    : new Date().toLocaleDateString('en-US');
                  const attempts = applicationsCountByQuiz[quiz.id] ?? quiz.attemptsCount ?? 0;

                  return (
                    <tr key={quiz.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors">
                      <td className="py-3.5 px-4 min-w-[190px]">
                        <div className="font-bold text-[#262467] dark:text-white">{quiz.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {quiz.description || linkedJobs[0]?.title || 'General Assessment'}
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            statusLabel === 'Published'
                              ? 'bg-[#0b7d7c] text-white'
                              : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>

                      <td className="py-3.5 px-2.5 text-center font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {quiz.questions?.length || 0}
                      </td>

                      <td className="py-3.5 px-2.5 text-center font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {totalMarks}
                      </td>

                      <td className="py-3.5 px-2.5 text-center text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {durationLabel}
                      </td>

                      <td className="py-3.5 px-2.5 text-center font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {quiz.passingScore}%
                      </td>

                      <td className="py-3.5 px-2.5 text-center text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {attempts}
                      </td>

                      <td className="py-3.5 px-2.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setLinkedJobsModalQuiz(quiz)}
                          className="text-[#0b7d7c] dark:text-teal-400 hover:underline font-semibold tabular-nums"
                          title="View linked jobs"
                        >
                          {linkedJobs.length}
                        </button>
                      </td>

                      <td className="py-3.5 px-2.5 text-center text-slate-600 dark:text-slate-400 whitespace-nowrap text-xs tabular-nums">
                        {createdStr}
                      </td>

                      <td className="py-3.5 px-4 text-left whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-start gap-1.5 whitespace-nowrap">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openEditFlow(quiz, 'questions')}
                              className="bg-[#262467] hover:bg-[#1b194d] text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap"
                            >
                              Edit questions
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReviewingQuiz(quiz)}
                            className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap"
                          >
                            Review
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(quiz.id)}
                              className="bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-800 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (() => {
        const target = quizzes.find((q) => q.id === confirmDeleteId);
        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Remove Quiz?</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Are you sure you want to remove <strong>{target?.title}</strong>? Any jobs linked to this quiz will be unassigned.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const id = confirmDeleteId;
                    setConfirmDeleteId(null);
                    await onDeleteQuiz(id);
                  }}
                  className="bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Confirm Remove
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Linked Jobs Modal */}
      {linkedJobsModalQuiz && (() => {
        const matchedJobs = jobs.filter(
          (j) => findQuizForJob(j, quizzes)?.id === linkedJobsModalQuiz.id
        );
        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Jobs Assigned: {linkedJobsModalQuiz.title}
                </h3>
                <button type="button" onClick={() => setLinkedJobsModalQuiz(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {matchedJobs.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  No jobs currently have this quiz assigned. You can assign it from Job Management or when creating/editing a job.
                </p>
              ) : (
                <div className="space-y-2">
                  {matchedJobs.map((j) => (
                    <div key={j.id} className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">{j.title}</div>
                      <div className="text-slate-500 dark:text-slate-400">{j.department} · {j.location} · {j.status}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setLinkedJobsModalQuiz(null)}
                  className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Review Quiz Modal */}
      {reviewingQuiz && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{reviewingQuiz.title}</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      reviewingQuiz.status === 'Draft' ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300' : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {reviewingQuiz.status === 'Draft' ? 'Draft' : 'Published'}
                  </span>
                </div>
                {reviewingQuiz.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{reviewingQuiz.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReviewingQuiz(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 dark:text-slate-400">Duration</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {reviewingQuiz.durationMinutes === 0 ? 'No limit' : `${reviewingQuiz.durationMinutes ?? 15} min`}
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 dark:text-slate-400">Passing Score</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">{reviewingQuiz.passingScore}%</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 dark:text-slate-400">Max Attempts</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">{reviewingQuiz.maxAttempts ?? 1}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 dark:text-slate-400">Shuffling</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {reviewingQuiz.shuffleQuestions ? 'Q' : ''}{reviewingQuiz.shuffleQuestions && reviewingQuiz.shuffleOptions ? ' + ' : ''}{reviewingQuiz.shuffleOptions ? 'Opts' : ''}
                  {!reviewingQuiz.shuffleQuestions && !reviewingQuiz.shuffleOptions ? 'Off' : ''}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                Questions ({reviewingQuiz.questions?.length || 0})
              </div>
              {(reviewingQuiz.questions || []).map((q, idx) => {
                const correctSet = new Set(
                  q.correctIndices && q.correctIndices.length > 0 ? q.correctIndices : [q.correct]
                );
                return (
                  <div key={q.id || idx} className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 text-xs space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {q.text} <span className="font-normal text-slate-500 dark:text-slate-400">({q.marks || 1} marks)</span>
                    </div>
                    <div className="space-y-1 pl-2">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className={correctSet.has(oIdx) ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                          {OPTION_LETTERS[oIdx] || oIdx + 1}. {opt} {correctSet.has(oIdx) ? '✓' : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const qTarget = reviewingQuiz;
                    setReviewingQuiz(null);
                    openEditFlow(qTarget, 'questions');
                  }}
                  className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  Edit Questions & Settings
                </button>
              )}
              <button
                type="button"
                onClick={() => setReviewingQuiz(null)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

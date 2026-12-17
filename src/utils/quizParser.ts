import { QuizQuestion, QuizQuestionType, QuizDifficulty } from '../types';

export const CSV_QUIZ_TEMPLATE = [
  'Type,Question,OptionA,OptionB,OptionC,OptionD,CorrectAnswer,Marks,Difficulty,Category,Explanation',
  'SingleChoice,"What does dependency injection improve in ASP.NET Core?",Tight coupling,Loose coupling and testability,Direct SQL execution,Browser rendering,B,1,Medium,Architecture,"DI decouples service consumers from concrete implementations."',
  'MultipleChoice,"Which of the following are valid HTTP methods? (Select all that apply)",GET,POST,PUSH,CONNECT,A|B|D,2,Easy,Web API,"GET, POST, and CONNECT are standard HTTP methods."',
  'TrueFalse,"TypeScript compiles directly to machine code in the browser.",True,False,,,B,1,Easy,TypeScript,"TypeScript compiles to JavaScript, not native machine code."'
].join('\n');

function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeQuestionType(raw: string): QuizQuestionType {
  const lower = (raw || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  if (lower.includes('multi')) return 'MultipleChoice';
  if (lower.includes('true') || lower.includes('false') || lower === 'tf') return 'TrueFalse';
  return 'SingleChoice';
}

function normalizeDifficulty(raw: string): QuizDifficulty {
  const lower = (raw || '').trim().toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'hard') return 'Hard';
  return 'Medium';
}

function parseCorrectAnswerIndices(raw: string, options: string[], type: QuizQuestionType): number[] {
  const clean = (raw || '').trim();
  if (!clean) return [0];

  if (type === 'TrueFalse') {
    const lower = clean.toLowerCase();
    if (lower === 'b' || lower === 'false' || lower === '1') return [1];
    return [0];
  }

  const tokens = clean
    .split(/[|;,\s]+/)
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);

  const indices: number[] = [];
  for (const token of tokens) {
    if (token === 'A') indices.push(0);
    else if (token === 'B') indices.push(1);
    else if (token === 'C') indices.push(2);
    else if (token === 'D') indices.push(3);
    else if (/^\d+$/.test(token)) {
      const idx = Number(token);
      if (idx >= 0 && idx < options.length) indices.push(idx);
    }
  }

  const unique = Array.from(new Set(indices)).filter((i) => i >= 0 && i < options.length);
  return unique.length > 0 ? unique : [0];
}

export function parseCsvQuestions(csvContent: string): QuizQuestion[] {
  const lines = (csvContent || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  const questions: QuizQuestion[] = [];
  const stamp = Date.now();

  lines.forEach((line, idx) => {
    const cols = splitCsvRow(line);
    if (idx === 0) {
      const firstLower = (cols[0] || '').toLowerCase();
      const secondLower = (cols[1] || '').toLowerCase();
      if (firstLower === 'type' || firstLower === 'question' || secondLower === 'question') {
        return; // skip header row
      }
    }

    // Standard 11-column template: Type, Question, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, Marks, Difficulty, Category, Explanation
    // Also support 7+ columns where col[0] is Type
    const firstIsType = ['singlechoice', 'multiplechoice', 'truefalse', 'single', 'multiple', 'tf'].includes(
      (cols[0] || '').toLowerCase().replace(/[^a-z]/g, '')
    );

    if (firstIsType && cols.length >= 4) {
      const type = normalizeQuestionType(cols[0]);
      const text = (cols[1] || '').trim();
      if (!text) return;

      let options =
        type === 'TrueFalse'
          ? [cols[2] || 'True', cols[3] || 'False']
          : [cols[2] || '', cols[3] || '', cols[4] || '', cols[5] || ''].filter((o, oIdx) => oIdx < 2 || o.length > 0);

      if (type === 'TrueFalse') {
        options = [options[0] || 'True', options[1] || 'False'];
      } else if (options.length < 2) {
        options = [cols[2] || 'Option A', cols[3] || 'Option B'];
      }

      const correctIndices = parseCorrectAnswerIndices(cols[6] || 'A', options, type);
      const marks = Math.max(1, Number(cols[7]) || 1);
      const difficulty = normalizeDifficulty(cols[8] || 'Medium');
      const category = (cols[9] || '').trim();
      const explanation = (cols[10] || '').trim();

      questions.push({
        id: `q_csv_${stamp}_${idx}`,
        type,
        text,
        options,
        correct: correctIndices[0] ?? 0,
        correctIndices,
        marks,
        difficulty,
        category: category || undefined,
        explanation: explanation || undefined,
      });
    } else if (cols.length >= 6) {
      // Legacy 6-column format: Question, OptA, OptB, OptC, OptD, CorrectIdx
      const text = (cols[0] || '').trim();
      if (!text) return;
      const options = [cols[1] || 'Option A', cols[2] || 'Option B', cols[3] || '', cols[4] || ''].filter(
        (o, oIdx) => oIdx < 2 || o.length > 0
      );
      const correctIndices = parseCorrectAnswerIndices(cols[5] || '0', options, 'SingleChoice');
      questions.push({
        id: `q_csv_${stamp}_${idx}`,
        type: 'SingleChoice',
        text,
        options,
        correct: correctIndices[0] ?? 0,
        correctIndices,
        marks: 1,
        difficulty: 'Medium',
      });
    }
  });

  return questions;
}

export function parsePdfQuestionsText(rawText: string): QuizQuestion[] {
  const normalized = (rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!normalized) return [];

  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const questions: QuizQuestion[] = [];
  const stamp = Date.now();

  let currentText = '';
  let currentOptions: Record<string, string> = {};
  let currentCorrectRaw = '';
  let currentExplanation = '';

  const flushCurrent = () => {
    if (!currentText) return;
    const optionKeys = ['A', 'B', 'C', 'D'].filter((k) => currentOptions[k] !== undefined);
    const options =
      optionKeys.length >= 2
        ? optionKeys.map((k) => currentOptions[k])
        : ['True', 'False'];

    const isTf =
      options.length === 2 &&
      options[0].toLowerCase() === 'true' &&
      options[1].toLowerCase() === 'false';

    const preliminaryCorrect = parseCorrectAnswerIndices(currentCorrectRaw || 'A', options, isTf ? 'TrueFalse' : 'SingleChoice');
    const qType: QuizQuestionType = isTf
      ? 'TrueFalse'
      : preliminaryCorrect.length > 1
      ? 'MultipleChoice'
      : 'SingleChoice';

    questions.push({
      id: `q_pdf_${stamp}_${questions.length + 1}`,
      type: qType,
      text: currentText.trim(),
      options,
      correct: preliminaryCorrect[0] ?? 0,
      correctIndices: preliminaryCorrect,
      marks: 1,
      difficulty: 'Medium',
      explanation: currentExplanation || undefined,
      awaitingApproval: true,
    });

    currentText = '';
    currentOptions = {};
    currentCorrectRaw = '';
    currentExplanation = '';
  };

  for (const line of lines) {
    const qMatch = line.match(/^(?:Q(?:uestion)?\s*)?(\d{1,3})[\.\)]\s+(.+)$/i);
    if (qMatch) {
      flushCurrent();
      currentText = qMatch[2].trim();
      continue;
    }

    const optMatch = line.match(/^([A-D])[\.\)\:]\s*(.+)$/i);
    if (optMatch && currentText) {
      currentOptions[optMatch[1].toUpperCase()] = optMatch[2].trim();
      continue;
    }

    const ansMatch = line.match(/^(?:Correct\s*Answer|Answer|Correct)\s*[:\-]\s*(.+)$/i);
    if (ansMatch && currentText) {
      currentCorrectRaw = ansMatch[1].trim();
      continue;
    }

    const expMatch = line.match(/^Explanation\s*[:\-]\s*(.+)$/i);
    if (expMatch && currentText) {
      currentExplanation = expMatch[1].trim();
      continue;
    }

    // Multi-line continuation for question text if options haven't started yet
    if (currentText && Object.keys(currentOptions).length === 0 && !currentCorrectRaw) {
      currentText += ' ' + line;
    }
  }

  flushCurrent();
  return questions;
}

export function calculateDetailedQuizScore(
  questions: QuizQuestion[],
  answers: Record<number, number | number[]>,
  passingScore = 70
): { score: number; earnedMarks: number; totalMarks: number; passed: boolean } {
  if (!questions || questions.length === 0) {
    return { score: 0, earnedMarks: 0, totalMarks: 0, passed: false };
  }

  let totalMarks = 0;
  let earnedMarks = 0;

  questions.forEach((q, idx) => {
    const qMarks = Math.max(1, Number(q.marks) || 1);
    totalMarks += qMarks;
    const ans = answers[idx];
    if (ans === undefined) return;

    if (q.type === 'MultipleChoice') {
      const expected = (q.correctIndices && q.correctIndices.length > 0 ? q.correctIndices : [q.correct])
        .slice()
        .sort((a, b) => a - b);
      const actual = (Array.isArray(ans) ? ans : [ans]).slice().sort((a, b) => a - b);
      if (expected.length === actual.length && expected.every((v, i) => v === actual[i])) {
        earnedMarks += qMarks;
      }
    } else {
      const selected = Array.isArray(ans) ? ans[0] : ans;
      if (selected === q.correct) {
        earnedMarks += qMarks;
      }
    }
  });

  const score = totalMarks > 0 ? Math.round((earnedMarks / totalMarks) * 100) : 0;
  return {
    score,
    earnedMarks,
    totalMarks,
    passed: score >= passingScore,
  };
}

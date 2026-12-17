import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSV_QUIZ_TEMPLATE,
  parseCsvQuestions,
  parsePdfQuestionsText,
  calculateDetailedQuizScore,
} from './quizParser';

test('parseCsvQuestions parses SingleChoice, MultipleChoice, and TrueFalse template rows', () => {
  const questions = parseCsvQuestions(CSV_QUIZ_TEMPLATE);
  assert.equal(questions.length, 3);

  assert.equal(questions[0].type, 'SingleChoice');
  assert.equal(questions[0].correct, 1);
  assert.equal(questions[0].marks, 1);
  assert.equal(questions[0].category, 'Architecture');

  assert.equal(questions[1].type, 'MultipleChoice');
  assert.deepEqual(questions[1].correctIndices, [0, 1, 3]);
  assert.equal(questions[1].marks, 2);

  assert.equal(questions[2].type, 'TrueFalse');
  assert.deepEqual(questions[2].options, ['True', 'False']);
  assert.equal(questions[2].correct, 1);
});

test('parsePdfQuestionsText extracts numbered questions, options A-D, and marks awaitingApproval', () => {
  const pdfText = `
1. What is the default lifetime for AddScoped in ASP.NET Core?
A. Singleton across the whole process
B. Once per client HTTP request
C. Created every time requested
D. Never disposed
Correct Answer: B
Explanation: Scoped services live for a single HTTP request.

2. Which HTTP status code indicates Created?
A. 200
B. 201
C. 404
Correct Answer: B
  `;

  const parsed = parsePdfQuestionsText(pdfText);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'What is the default lifetime for AddScoped in ASP.NET Core?');
  assert.deepEqual(parsed[0].options, [
    'Singleton across the whole process',
    'Once per client HTTP request',
    'Created every time requested',
    'Never disposed',
  ]);
  assert.equal(parsed[0].correct, 1);
  assert.equal(parsed[0].awaitingApproval, true);
  assert.equal(parsed[1].options.length, 3);
  assert.equal(parsed[1].correct, 1);
});

test('calculateDetailedQuizScore computes weighted marks and multiple-choice answers accurately', () => {
  const questions = parseCsvQuestions(CSV_QUIZ_TEMPLATE);
  // Q0: 1 mark (correct = 1), Q1: 2 marks (correct = [0, 1, 3]), Q2: 1 mark (correct = 1). Total = 4 marks.
  const fullResult = calculateDetailedQuizScore(
    questions,
    { 0: 1, 1: [0, 1, 3], 2: 1 },
    60
  );
  assert.equal(fullResult.score, 100);
  assert.equal(fullResult.earnedMarks, 4);
  assert.equal(fullResult.totalMarks, 4);
  assert.equal(fullResult.passed, true);

  const partialResult = calculateDetailedQuizScore(
    questions,
    { 0: 1, 1: [0, 1], 2: 0 }, // only Q0 right (1 / 4 = 25%)
    60
  );
  assert.equal(partialResult.score, 25);
  assert.equal(partialResult.passed, false);
});

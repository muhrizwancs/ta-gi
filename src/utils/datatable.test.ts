import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSortPaginate, getApplicationStageBadge, formatShortDate } from './datatable';

test('filterSortPaginate filters by search, sorts ascending/descending, and paginates accurately', () => {
  const rows = [
    { id: 1, name: 'Charlie', score: 82 },
    { id: 2, name: 'Alex', score: 95 },
    { id: 3, name: 'Bella', score: 65 },
    { id: 4, name: 'David', score: 70 },
  ];

  const page1 = filterSortPaginate({
    rows,
    search: '',
    getSearchText: (r) => r.name,
    sortKey: 'score',
    sortDir: 'desc',
    getSortValue: (r, key) => (key === 'score' ? r.score : r.name),
    page: 1,
    pageSize: 2,
  });

  assert.equal(page1.totalEntries, 4);
  assert.equal(page1.totalFiltered, 4);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 2);
  assert.deepEqual(page1.items.map((r) => r.name), ['Alex', 'Charlie']);

  const searched = filterSortPaginate({
    rows,
    search: 'bell',
    getSearchText: (r) => r.name,
    sortKey: 'name',
    sortDir: 'asc',
    getSortValue: (r, key) => (key === 'score' ? r.score : r.name),
    page: 1,
    pageSize: 10,
  });

  assert.equal(searched.totalFiltered, 1);
  assert.equal(searched.items[0].name, 'Bella');
});

test('getApplicationStageBadge maps workflow statuses to readable badges', () => {
  assert.deepEqual(getApplicationStageBadge('OnboardedEmployee', 13), { label: 'Onboarding', tone: 'green' });
  assert.deepEqual(getApplicationStageBadge('QuizFailed', 5), { label: 'Not qualified (quiz)', tone: 'red' });
  assert.deepEqual(getApplicationStageBadge('AiRejected', 4), { label: 'Not qualified (resume)', tone: 'red' });
  assert.deepEqual(getApplicationStageBadge('AiEvaluated', 4), { label: 'Online quiz', tone: 'blue' });
  assert.deepEqual(getApplicationStageBadge('AiPassed', 4, false), { label: 'Video submission', tone: 'blue' });
  assert.deepEqual(getApplicationStageBadge('QuizSkipped', 5, false), { label: 'Video submission', tone: 'blue' });
});

test('formatShortDate formats ISO strings cleanly', () => {
  const formatted = formatShortDate('2026-12-16T10:00:00.000Z');
  assert.ok(formatted.includes('2026'));
  assert.equal(formatShortDate(null), '—');
});

export interface TablePaginationResult<T> {
  items: T[];
  totalFiltered: number;
  totalEntries: number;
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export type SortDirection = 'asc' | 'desc';

export function filterSortPaginate<T>(params: {
  rows: T[];
  search: string;
  getSearchText: (row: T) => string;
  sortKey: string;
  sortDir: SortDirection;
  getSortValue: (row: T, key: string) => string | number;
  page: number;
  pageSize: number;
}): TablePaginationResult<T> {
  const { rows, search, getSearchText, sortKey, sortDir, getSortValue, page, pageSize } = params;
  const totalEntries = rows.length;
  const query = search.trim().toLowerCase();

  const filtered = query
    ? rows.filter((r) => getSearchText(r).toLowerCase().includes(query))
    : [...rows];

  const sorted = [...filtered].sort((a, b) => {
    const valA = getSortValue(a, sortKey);
    const valB = getSortValue(b, sortKey);
    if (typeof valA === 'number' && typeof valB === 'number') {
      return sortDir === 'asc' ? valA - valB : valB - valA;
    }
    const strA = String(valA).toLowerCase();
    const strB = String(valB).toLowerCase();
    if (strA < strB) return sortDir === 'asc' ? -1 : 1;
    if (strA > strB) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });

  const totalFiltered = sorted.length;
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalFiltered / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  const items = sorted.slice(start, start + safeSize);

  return {
    items,
    totalFiltered,
    totalEntries,
    currentPage,
    totalPages,
    startIndex: totalFiltered === 0 ? 0 : start + 1,
    endIndex: totalFiltered === 0 ? 0 : Math.min(start + safeSize, totalFiltered),
  };
}

export interface StageBadgeInfo {
  label: string;
  tone: 'green' | 'red' | 'blue' | 'amber' | 'slate';
}

export function getApplicationStageBadge(
  status: string,
  currentStep: number,
  hasQuiz: boolean = true
): StageBadgeInfo {
  switch (status) {
    case 'OnboardedEmployee':
      return { label: 'Onboarding', tone: 'green' };
    case 'OfferNegotiating':
      return { label: 'Offer negotiation', tone: 'amber' };
    case 'OfferIssued':
      return { label: 'Offer extended', tone: 'blue' };
    case 'OfferDeclined':
      return { label: 'Offer declined', tone: 'red' };
    case 'ForwardedToHr':
      return { label: 'LMS & HR', tone: 'blue' };
    case 'HiringDeptApproved':
      return { label: 'Final approval', tone: 'green' };
    case 'HiringInterviewScheduled':
    case 'HiringInterviewConfirmed':
    case 'HiringInterviewRescheduleRequested':
      return { label: 'Hiring dept. interview', tone: 'amber' };
    case 'TaInterviewCompleted':
      return { label: 'TA interview passed', tone: 'green' };
    case 'TaInterviewScheduled':
    case 'TaInterviewConfirmed':
    case 'TaInterviewRescheduleRequested':
      return { label: 'TA interview', tone: 'amber' };
    case 'TaApproved':
      return { label: 'TA review approved', tone: 'green' };
    case 'VideoSubmitted':
      return { label: 'TA review', tone: 'blue' };
    case 'QuizPassed':
    case 'QuizSkipped':
      return { label: 'Video submission', tone: 'blue' };
    case 'QuizFailed':
      return { label: 'Not qualified (quiz)', tone: 'red' };
    case 'AiPassed':
    case 'AiEvaluated':
      return { label: hasQuiz ? 'Online quiz' : 'Video submission', tone: 'blue' };
    case 'AiRejected':
      return { label: 'Not qualified (resume)', tone: 'red' };
    case 'Rejected':
      return { label: 'Not selected', tone: 'red' };
    default:
      return { label: `Step ${currentStep}`, tone: 'slate' };
  }
}

export function formatShortDate(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatLongDate(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

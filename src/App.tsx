import React, { Suspense, useState, useEffect, useRef } from 'react';
import { 
  Briefcase, Users, FileText, Award, Video, Calendar, CheckCircle2, 
  XCircle, Clock, ShieldCheck, ChevronRight, Play, Upload, Sparkles, 
  BookOpen, Home, LayoutDashboard, UserCheck, AlertCircle, Check, ArrowRight, Settings, Plus, Menu, X, LogOut, Bell, HelpCircle, Eye, EyeOff, Trash2, Lock, Unlock, MessageSquare, Send, Edit, ShieldAlert, Sliders, ChevronDown, Search, Cpu, Activity 
} from 'lucide-react';
import { User, Job, Application, LearningModule, RoleDefinition, NotificationItem, Quiz } from './types';
import {
  isSuperAdmin,
  hasPermission,
  getVisibleTabs,
  filterApplicationsForUser,
  isCandidateSelectedForLms,
  canAccessLearningModule,
  AppTab,
} from './utils/rbac';
import { calculateDetailedQuizScore } from './utils/quizParser';
import { getUnreadNotificationCount, resolveNotificationTarget } from './utils/ats';
import { DataTable, DataTableColumn } from './components/DataTable';
import { formatShortDate, getApplicationStageBadge } from './utils/datatable';
import { findQuizForJob, inferWorkMode } from './utils/workflow';
import { LandingPage } from './components/LandingPage';
import {
  InterviewFeedbackModal,
  InterviewNegotiateModal,
  InterviewScheduleModal,
  OfferLetterComposerModal,
  OfferLetterViewerModal,
} from './components/WorkflowActionModals';
import type { VideoSubmitPayload } from './components/VideoSubmissionModal';
import { FaysalLogo } from './components/FaysalLogo';
import { ThemeSwitcher } from './components/ThemeSwitcher';

const JobPublisherPage = React.lazy(() =>
  import('./components/JobPublisherPage').then((m) => ({ default: m.JobPublisherPage }))
);
const ApplicationProgressView = React.lazy(() =>
  import('./components/ApplicationProgressView').then((m) => ({ default: m.ApplicationProgressView }))
);
const VideoSubmissionModal = React.lazy(() =>
  import('./components/VideoSubmissionModal').then((m) => ({ default: m.VideoSubmissionModal }))
);
const CandidateProfileView = React.lazy(() =>
  import('./components/CandidateProfileView').then((m) => ({ default: m.CandidateProfileView }))
);
const JobManagementView = React.lazy(() =>
  import('./components/JobManagementView').then((m) => ({ default: m.JobManagementView }))
);
const QuizManagementView = React.lazy(() =>
  import('./components/QuizManagementView').then((m) => ({ default: m.QuizManagementView }))
);
const AiModelsView = React.lazy(() => import('./components/AiModelsView'));
const AiLogsView = React.lazy(() => import('./components/AiLogsView'));
import { THEME_STORAGE_KEY, ThemeMode, applyThemeToDocument, getStoredThemeMode } from './utils/theme';


export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());
  const [homeThemeMode, setHomeThemeMode] = useState<ThemeMode>('system');
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null); // null means showing Login/Register
  const [sessionChecking, setSessionChecking] = useState<boolean>(() => {
    const uidParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('uid') : null;
    return Boolean(localStorage.getItem('ta_session_user_id') || sessionStorage.getItem('ta_session_user_id') || uidParam);
  });
  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [loadingSlow, setLoadingSlow] = useState<boolean>(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [learningModules, setLearningModules] = useState<LearningModule[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [aiConfig, setAiConfig] = useState({ provider: 'Gemini', customProviderName: '', model: 'gemini-2.5-flash', apiUrl: '', apiKey: '' });
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const urlTab = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
    if (urlTab) return urlTab as AppTab;
    const saved = localStorage.getItem('ta_active_tab');
    return (saved as AppTab) || 'home';
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [jobViewMode, setJobViewMode] = useState<'board' | 'tabular'>('board');
  const [jobSearch, setJobSearch] = useState('');

  // Modal & Chat states
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applyMethod, setApplyMethod] = useState<'profile' | 'new'>('profile');
  const [applyResumeText, setApplyResumeText] = useState('');
  const [cvFile, setCvFile] = useState<{ name: string; base64: string } | null>(null);
  const [applyError, setApplyError] = useState('');
  const [isApplying, setIsApplying] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeQuizApp, setActiveQuizApp] = useState<Application | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number | number[]>>({});
  const [shuffledQuizData, setShuffledQuizData] = useState<{
    questions: any[];
    timerSec: number;
    passingScore: number;
    noLimit: boolean;
    instructions?: string;
  } | null>(null);
  const [currentQuizQuestionIndex, setCurrentQuizQuestionIndex] = useState(0);
  const [quizTimeRemaining, setQuizTimeRemaining] = useState(900); // 15 mins

  const formatQuizTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  const [activeVideoApp, setActiveVideoApp] = useState<Application | null>(null);
  const [videoModalMode, setVideoModalMode] = useState<'record' | 'upload'>('record');
  const [selectedAppDetail, setSelectedAppDetail] = useState<Application | null>(null);
  const [pendingAppFocusSection, setPendingAppFocusSection] = useState<'interviews' | null>(null);
  const [isCreatingJob, setIsCreatingJob] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [scheduleModalTarget, setScheduleModalTarget] = useState<{ app: Application; stage: 'TA' | 'HiringDepartment' } | null>(null);
  const [feedbackModalTarget, setFeedbackModalTarget] = useState<{ app: Application; stage: 'TA' | 'HiringDepartment' } | null>(null);
  const [negotiateModalTarget, setNegotiateModalTarget] = useState<{ app: Application; stage: 'TA' | 'HiringDepartment' } | null>(null);
  const [offerComposerApp, setOfferComposerApp] = useState<Application | null>(null);
  const [offerViewerApp, setOfferViewerApp] = useState<Application | null>(null);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState<User | null>(null);
  const [editUserForm, setEditUserForm] = useState({ name: '', role: '', department: '' });
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<any | null>(null);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideApp, setOverrideApp] = useState<Application | null>(null);
  const [overrideScoreVal, setOverrideScoreVal] = useState(85);
  const [overrideReason, setOverrideReason] = useState('');

  // AI Assistant ("Ask") Chat Widget states + movable pointer positioning + idle transparency
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPos, setChatPos] = useState<{ x: number; y: number } | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const chatDraggedRef = useRef(false);
  const [askIdle, setAskIdle] = useState(false);
  const askIdleTimerRef = useRef<number | null>(null);
  const [notifPageFilter, setNotifPageFilter] = useState<'all' | 'unread'>('all');
  const [notifVisibleCount, setNotifVisibleCount] = useState(4);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'user' | 'ai', text: string }>>([
    { sender: 'ai', text: 'Hi! I am the Faysal Bank Talent Assistant. Ask me anything about your status, jobs, quizzes, interviews, or offers!' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Password visibility toggle states
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  // Notification & confirmation states (avoid window.alert / window.confirm)
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [createUserError, setCreateUserError] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeleteRoleId, setConfirmDeleteRoleId] = useState<string | null>(null);

  // LMS Management Modal state
  const [showLmsModal, setShowLmsModal] = useState(false);
  const [editingLmsModule, setEditingLmsModule] = useState<LearningModule | null>(null);
  const [lmsForm, setLmsForm] = useState<{
    title: string;
    description: string;
    duration: string;
    dueDate: string;
    assignedRoles: string[];
  }>({
    title: '',
    description: '',
    duration: '15 mins',
    dueDate: '',
    assignedRoles: ['Candidate'],
  });
  const [confirmDeleteLmsId, setConfirmDeleteLmsId] = useState<string | null>(null);
  const [lmsSaving, setLmsSaving] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // New User form
  const [newUserForm, setNewUserForm] = useState({ name: '', email: '', password: '', role: 'TalentAcquisition', department: 'Talent Acquisition' });
  // Role Edit/Create form
  const [roleForm, setRoleForm] = useState({ name: '', description: '', permissions: [] as string[] });

  const activeThemeMode = currentUser ? themeMode : homeThemeMode;

  const handlePortalThemeChange = (mode: ThemeMode) => {
    setThemeMode(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {}
  };

  useEffect(() => {
    applyThemeToDocument(activeThemeMode);
    if (activeThemeMode !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [activeThemeMode]);

  const didInitRef = useRef(false);
  const isMountedRef = useRef(true);
  const slowTimerRef = useRef<number | null>(null);
  const lastSyncRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }
    };
  }, []);

  const fetchWithTimeout = async (url: string, options?: RequestInit, timeoutMs = 10000): Promise<Response> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  };

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    slowTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setLoadingSlow(true);
    }, 5000);

    const clearSplash = () => {
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }
      if (isMountedRef.current) {
        setSessionChecking(false);
        setInitialLoading(false);
        setLoadingSlow(false);
      }
    };

    const restoreSession = async () => {
      const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const uidParam = searchParams?.get('uid');
      const tabParam = searchParams?.get('tab');
      const savedUserId = localStorage.getItem('ta_session_user_id') || sessionStorage.getItem('ta_session_user_id') || uidParam;
      if (savedUserId) {
        try {
          // Run auth check and initial data fetches concurrently to avoid a serial waterfall
          const [meResult] = await Promise.all([
            fetchWithTimeout(`/api/auth/me?userId=${encodeURIComponent(savedUserId)}`)
              .then(async (res) => ({ res, data: await res.json().catch(() => ({})) }))
              .catch((e) => ({ error: e })),
            fetchDataByUserId(savedUserId),
          ]);
          if ('error' in meResult) {
            console.error('Session restore failed:', meResult.error);
          } else if (meResult.res.ok && meResult.data?.success && meResult.data?.user) {
            const resolvedUser: User = meResult.data.user;
            if (uidParam && !localStorage.getItem('ta_session_user_id')) {
              sessionStorage.setItem('ta_session_user_id', resolvedUser.id);
            }
            if (uidParam && typeof window !== 'undefined') {
              const cleanUrl = tabParam ? `/?tab=${encodeURIComponent(tabParam)}` : '/';
              window.history.replaceState({}, '', cleanUrl);
            }
            setCurrentUser(resolvedUser);
            lastSyncRef.current = Date.now();
          } else {
            localStorage.removeItem('ta_session_user_id');
            sessionStorage.removeItem('ta_session_user_id');
            localStorage.removeItem('ta_active_tab');
          }
        } catch (e) {
          console.error('Session restore failed:', e);
        } finally {
          clearSplash();
        }
      } else {
        try {
          await fetchData(null);
        } finally {
          clearSplash();
        }
      }
    };
    restoreSession();
  }, []);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('ta_active_tab', activeTab);
    }
  }, [activeTab, currentUser]);

  const clearAskIdle = () => {
    if (askIdleTimerRef.current !== null) {
      window.clearTimeout(askIdleTimerRef.current);
      askIdleTimerRef.current = null;
    }
    setAskIdle(false);
  };

  const scheduleAskIdle = () => {
    if (askIdleTimerRef.current !== null) {
      window.clearTimeout(askIdleTimerRef.current);
    }
    if (!chatOpen && currentUser) {
      askIdleTimerRef.current = window.setTimeout(() => {
        setAskIdle(true);
      }, 5500);
    }
  };

  useEffect(() => {
    if (!currentUser || chatOpen) {
      clearAskIdle();
      return;
    }
    setAskIdle(false);
    askIdleTimerRef.current = window.setTimeout(() => {
      setAskIdle(true);
    }, 5500);
    return () => {
      if (askIdleTimerRef.current !== null) {
        window.clearTimeout(askIdleTimerRef.current);
        askIdleTimerRef.current = null;
      }
    };
  }, [currentUser?.id, chatOpen]);

  useEffect(() => {
    if (activeQuizApp) {
      const matchedJob = jobs.find(j => j.id === activeQuizApp.jobId);
      const matchedQuiz = findQuizForJob(matchedJob, quizzes);
      if (matchedQuiz && matchedQuiz.questions) {
        const cloned = JSON.parse(JSON.stringify(matchedQuiz.questions));
        const shouldShuffleOptions = matchedQuiz.shuffleOptions !== false;
        const shouldShuffleQuestions = matchedQuiz.shuffleQuestions !== false;

        const preparedQuestions = cloned.map((q: any) => {
          const expectedSet = new Set<number>(
            Array.isArray(q.correctIndices) && q.correctIndices.length > 0
              ? q.correctIndices
              : [q.correct ?? 0]
          );
          const indexedOpts = (q.options || []).map((opt: string, idx: number) => ({
            opt,
            isCorrect: expectedSet.has(idx),
          }));

          if (shouldShuffleOptions) {
            for (let i = indexedOpts.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [indexedOpts[i], indexedOpts[j]] = [indexedOpts[j], indexedOpts[i]];
            }
          }

          const newCorrectIndices: number[] = [];
          indexedOpts.forEach((item: any, idx: number) => {
            if (item.isCorrect) newCorrectIndices.push(idx);
          });
          if (newCorrectIndices.length === 0) newCorrectIndices.push(0);

          return {
            ...q,
            options: indexedOpts.map((x: any) => x.opt),
            correct: newCorrectIndices[0],
            correctIndices: newCorrectIndices,
          };
        });

        if (shouldShuffleQuestions) {
          for (let i = preparedQuestions.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [preparedQuestions[i], preparedQuestions[j]] = [preparedQuestions[j], preparedQuestions[i]];
          }
        }

        const rawMinutes = matchedQuiz.durationMinutes;
        const noLimit = rawMinutes === 0;
        const timerSec = noLimit
          ? 0
          : (typeof rawMinutes === 'number' && rawMinutes > 0 ? rawMinutes : 15) * 60;
        const passingScore = matchedQuiz.passingScore ?? 70;

        setShuffledQuizData({
          questions: preparedQuestions,
          timerSec,
          passingScore,
          noLimit,
          instructions: matchedQuiz.instructions,
        });
        setQuizTimeRemaining(timerSec);
        setCurrentQuizQuestionIndex(0);
        setQuizAnswers({});
      }
    } else {
      setShuffledQuizData(null);
    }
  }, [activeQuizApp]);

  useEffect(() => {
    if (!activeQuizApp || !shuffledQuizData || shuffledQuizData.noLimit) return;
    const interval = setInterval(() => {
      setQuizTimeRemaining(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          if (shuffledQuizData && activeQuizApp) {
            const result = calculateDetailedQuizScore(
              shuffledQuizData.questions,
              quizAnswers,
              shuffledQuizData.passingScore
            );
            submitQuiz(activeQuizApp, result.passed, result.score, shuffledQuizData.passingScore);
            showToast('Quiz time expired! Automatically submitting answers.', 'error');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeQuizApp, shuffledQuizData, quizAnswers]);


  const fetchNotifications = async (userObj: User | null) => {
    if (!userObj) {
      setNotifications([]);
      return;
    }
    try {
      const res = await fetch(`/api/notifications?userId=${encodeURIComponent(userObj.id)}`);
      if (res.ok) {
        const list = await res.json();
        setNotifications(Array.isArray(list) ? list : []);
      }
    } catch (e) {
      console.error('Failed to fetch notifications:', e);
    }
  };

  const syncSelectedAppFromList = (freshApps: Application[]) => {
    setSelectedAppDetail(prev => {
      if (!prev) return null;
      const fresh = freshApps.find(a => a.id === prev.id);
      if (!fresh) return prev;
      return JSON.stringify(fresh) === JSON.stringify(prev) ? prev : fresh;
    });
    setOfferViewerApp(prev => {
      if (!prev) return null;
      const fresh = freshApps.find(a => a.id === prev.id);
      if (!fresh) return prev;
      return JSON.stringify(fresh) === JSON.stringify(prev) ? prev : fresh;
    });
  };

  const fetchJsonSafe = async (url: string) => {
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.json();
  };

  const fetchDataByUserId = async (userId: string, role?: string) => {
    const includeUsers = role !== 'Candidate';
    const [uRes, jRes, aRes, lRes, qRes, rRes, aiRes, nRes] = await Promise.allSettled([
      includeUsers ? fetchJsonSafe('/api/users') : Promise.resolve(null),
      fetchJsonSafe('/api/jobs'),
      fetchJsonSafe('/api/applications'),
      fetchJsonSafe('/api/learning'),
      fetchJsonSafe('/api/quizzes'),
      fetchJsonSafe('/api/roles'),
      fetchJsonSafe('/api/ai-settings'),
      fetchJsonSafe(`/api/notifications?userId=${encodeURIComponent(userId)}`),
    ]);

    if (uRes.status === 'fulfilled' && Array.isArray(uRes.value)) {
      setUsers(uRes.value);
      setCurrentUser(prev => {
        if (!prev) return prev;
        const fresh = uRes.value.find((u: User) => u.id === prev.id);
        if (!fresh) return prev;
        return JSON.stringify(fresh.assignedPermissions || []) === JSON.stringify(prev.assignedPermissions || []) &&
          fresh.role === prev.role
          ? prev
          : { ...prev, role: fresh.role, assignedPermissions: fresh.assignedPermissions || [] };
      });
    }
    if (jRes.status === 'fulfilled' && Array.isArray(jRes.value)) setJobs(jRes.value);
    if (aRes.status === 'fulfilled' && Array.isArray(aRes.value)) {
      setApplications(aRes.value);
      syncSelectedAppFromList(aRes.value);
    }
    if (lRes.status === 'fulfilled' && Array.isArray(lRes.value)) setLearningModules(lRes.value);
    if (qRes.status === 'fulfilled' && Array.isArray(qRes.value)) setQuizzes(qRes.value);
    if (rRes.status === 'fulfilled' && Array.isArray(rRes.value)) setRoles(rRes.value);
    if (aiRes.status === 'fulfilled' && aiRes.value && typeof aiRes.value === 'object') setAiConfig(aiRes.value);
    if (nRes.status === 'fulfilled' && Array.isArray(nRes.value)) setNotifications(nRes.value);
    lastSyncRef.current = Date.now();
  };

  const fetchData = async (userOverride?: User | null) => {
    try {
      const targetUser = userOverride !== undefined ? userOverride : currentUser;
      if (!targetUser) {
        const jRes = await fetchJsonSafe('/api/jobs');
        if (Array.isArray(jRes)) setJobs(jRes);
        return;
      }
      await fetchDataByUserId(targetUser.id, targetUser.role);
    } catch (e) {
      console.error('Failed to fetch data:', e);
    }
  };

  // Live auto-sync so approvals, overrides, interviews, and offers update directly without manual page refresh
  useEffect(() => {
    if (!currentUser || sessionChecking || initialLoading) return;
    let isDisposed = false;
    let inFlight = false;
    const includeUsers = currentUser.role !== 'Candidate';

    const syncLive = async (force = false) => {
      if (inFlight || isDisposed || document.visibilityState !== 'visible') return;
      if (!force && Date.now() - lastSyncRef.current < 8000) return;
      inFlight = true;
      try {
        const [aRes, jRes, qRes, lRes, uRes, nRes] = await Promise.allSettled([
          fetchJsonSafe('/api/applications'),
          fetchJsonSafe('/api/jobs'),
          fetchJsonSafe('/api/quizzes'),
          fetchJsonSafe('/api/learning'),
          includeUsers ? fetchJsonSafe('/api/users') : Promise.resolve(null),
          fetchJsonSafe(`/api/notifications?userId=${encodeURIComponent(currentUser.id)}`),
        ]);
        if (isDisposed) return;
        lastSyncRef.current = Date.now();
        if (aRes.status === 'fulfilled' && Array.isArray(aRes.value)) {
          const freshApps = aRes.value;
          setApplications(prev => (JSON.stringify(prev) === JSON.stringify(freshApps) ? prev : freshApps));
          syncSelectedAppFromList(freshApps);
        }
        if (jRes.status === 'fulfilled' && Array.isArray(jRes.value)) {
          const freshJobs = jRes.value;
          setJobs(prev => (JSON.stringify(prev) === JSON.stringify(freshJobs) ? prev : freshJobs));
        }
        if (qRes.status === 'fulfilled' && Array.isArray(qRes.value)) {
          const freshQuizzes = qRes.value;
          setQuizzes(prev => (JSON.stringify(prev) === JSON.stringify(freshQuizzes) ? prev : freshQuizzes));
        }
        if (lRes.status === 'fulfilled' && Array.isArray(lRes.value)) {
          const freshLearning = lRes.value;
          setLearningModules(prev => (JSON.stringify(prev) === JSON.stringify(freshLearning) ? prev : freshLearning));
        }
        if (uRes.status === 'fulfilled' && Array.isArray(uRes.value)) {
          const freshUsers = uRes.value;
          setUsers(prev => (JSON.stringify(prev) === JSON.stringify(freshUsers) ? prev : freshUsers));
        }
        if (nRes.status === 'fulfilled' && Array.isArray(nRes.value)) {
          const freshNotifs = nRes.value;
          setNotifications(prev => (JSON.stringify(prev) === JSON.stringify(freshNotifs) ? prev : freshNotifs));
        }
      } catch {
        // Ignore transient background poll errors
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => syncLive(false), 12000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncLive(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      isDisposed = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [currentUser?.id, currentUser?.role, sessionChecking, initialLoading]);

  const openNotificationsModal = () => {
    setNotifVisibleCount(4);
    setShowAlertsModal((prev) => !prev);
  };

  const markNotificationAsRead = async (notificationId?: string) => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/notifications/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          ...(notificationId ? { notificationId } : {}),
        }),
      });
      if (res.ok) {
        const updatedList = await res.json();
        setNotifications(Array.isArray(updatedList) ? updatedList : []);
      } else {
        setNotifications((prev) =>
          prev.map((n) => (!notificationId || n.id === notificationId ? { ...n, read: true } : n))
        );
      }
      if (!notificationId) {
        showToast('All notifications marked as read.');
      }
    } catch (e) {
      console.error('Mark read error:', e);
      setNotifications((prev) =>
        prev.map((n) => (!notificationId || n.id === notificationId ? { ...n, read: true } : n))
      );
    }
  };

  const deleteNotification = async (notificationId: string) => {
    if (!currentUser) return;
    try {
      const res = await fetch(
        `/api/notifications?userId=${encodeURIComponent(currentUser.id)}&id=${encodeURIComponent(notificationId)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        const updated = await res.json();
        const nextList = Array.isArray(updated)
          ? updated
          : Array.isArray(updated?.notifications)
          ? updated.notifications
          : notifications.filter((n) => n.id !== notificationId);
        setNotifications(nextList);
      } else {
        setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      }
    } catch (e) {
      console.error('Delete notification error:', e);
    }
  };

  const clearAllNotifications = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/notifications?userId=${encodeURIComponent(currentUser.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setNotifications([]);
        showToast('All notifications deleted.');
      }
    } catch (e) {
      console.error('Clear notifications error:', e);
    }
  };

  const handleNotificationClick = (n: NotificationItem) => {
    if (!currentUser) return;
    if (!n.read) {
      void markNotificationAsRead(n.id);
    }
    setShowAlertsModal(false);

    const accessibleApps = filterApplicationsForUser(applications, currentUser);
    const target = resolveNotificationTarget(n, {
      applications: accessibleApps,
      jobs,
    });

    if (target.tab === 'jobs') {
      setActiveTab('jobs');
      const matchedJob = target.targetId ? jobs.find((j) => j.id === target.targetId) : undefined;
      if (matchedJob) {
        setSelectedJob(matchedJob);
      } else {
        showToast('Opened Job Openings — this posting may have been closed or removed.', 'error');
      }
      return;
    }

    if (target.tab === 'learning') {
      const canSeeLms = getVisibleTabs(currentUser, roles, {
        candidateSelectedForLms: isCandidateSelectedForLms(currentUser, applications),
        modules: learningModules,
      }).includes('learning');
      if (canSeeLms) {
        setActiveTab('learning');
        return;
      }
    }

    setActiveTab('applications');
    const matchedApp = target.targetId
      ? accessibleApps.find((a) => a.id === target.targetId)
      : undefined;
    if (matchedApp) {
      setSelectedAppDetail(matchedApp);
      setPendingAppFocusSection(target.focusSection);
    } else {
      setSelectedAppDetail(null);
      setPendingAppFocusSection(null);
    }
  };

  const handleCvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setApplyError('');
    const file = e.target.files?.[0];
    if (!file) {
      setCvFile(null);
      return;
    }
    const lowerName = file.name.toLowerCase();
    const validExt = lowerName.endsWith('.pdf') || lowerName.endsWith('.doc') || lowerName.endsWith('.docx') || lowerName.endsWith('.txt');
    if (!validExt) {
      setApplyError('Please upload a valid PDF, DOC, DOCX, or TXT CV file.');
      setCvFile(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setCvFile({ name: file.name, base64 });
    };
    reader.onerror = () => {
      setApplyError('Failed to read the selected CV file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSignOut = () => {
    localStorage.removeItem('ta_session_user_id');
    localStorage.removeItem('ta_active_tab');
    sessionStorage.removeItem('ta_session_user_id');
    setCurrentUser(null);
    setHomeThemeMode('system');
    setSelectedAppDetail(null);
    setSelectedUserDetail(null);
    setNotifications([]);
    setShowAlertsModal(false);
    setShowProfileMenu(false);
    setAuthError('');
    setAuthSuccess('');
  };

  const handleLoginWithCreds = async (email: string, password: string, rememberMe = true): Promise<boolean> => {
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (rememberMe) {
          localStorage.setItem('ta_session_user_id', data.user.id);
          localStorage.setItem('ta_remember_email', email.trim());
          sessionStorage.removeItem('ta_session_user_id');
        } else {
          sessionStorage.setItem('ta_session_user_id', data.user.id);
          localStorage.removeItem('ta_session_user_id');
          localStorage.removeItem('ta_remember_email');
        }
        localStorage.setItem('ta_active_tab', 'home');
        setCurrentUser(data.user);
        setActiveTab('home');
        fetchData(data.user);
        return true;
      } else {
        setAuthError(data.error || 'Login failed');
        return false;
      }
    } catch (e) {
      setAuthError('Network error during login');
      return false;
    }
  };

  const handleRegisterWithCreds = async (name: string, email: string, password: string, rememberMe = true): Promise<boolean> => {
    setAuthError('');
    setAuthSuccess('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (rememberMe) {
          localStorage.setItem('ta_session_user_id', data.user.id);
          localStorage.setItem('ta_remember_email', email.trim());
          sessionStorage.removeItem('ta_session_user_id');
        } else {
          sessionStorage.setItem('ta_session_user_id', data.user.id);
          localStorage.removeItem('ta_session_user_id');
          localStorage.removeItem('ta_remember_email');
        }
        localStorage.setItem('ta_active_tab', 'dashboard');
        setCurrentUser(data.user);
        setActiveTab('dashboard');
        fetchData(data.user);
        return true;
      } else {
        setAuthError(data.error || 'Registration failed');
        return false;
      }
    } catch (e) {
      setAuthError('Network error during registration');
      return false;
    }
  };

  const handleApply = async () => {
    if (!selectedJob || !currentUser) return;
    if (!cvFile && !applyResumeText.trim()) {
      setApplyError('Please upload your CV (PDF, DOC, or DOCX) or enter resume details before submitting.');
      return;
    }
    setApplyError('');
    setIsApplying(true);
    try {
      const res = await fetch('/api/applications/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: selectedJob.id,
          candidateId: currentUser.id,
          candidateName: currentUser.name,
          candidateEmail: currentUser.email,
          resumeText: applyResumeText.trim(),
          cvFileName: cvFile?.name || null,
          cvFileBase64: cvFile?.base64 || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setApplyError(data.error || 'Failed to submit application');
        setIsApplying(false);
        return;
      }
      const createdApp: Application = data.application || data;
      setApplications(prev => [...prev, createdApp]);
      if (data.notification) {
        setNotifications(prev => [data.notification, ...prev]);
      } else {
        fetchNotifications(currentUser);
      }
      setSelectedJob(null);
      setApplyResumeText('');
      setCvFile(null);
      setActiveTab('applications');
      if (data.atsPassed) {
        showToast(
          data.quizAssigned === false
            ? `ATS Passed (${createdApp.aiScore}%)! No quiz assigned — proceed directly to Step 6: Video Submission.`
            : `ATS Passed (${createdApp.aiScore}%)! Notification sent — proceed to Step 5: Online Quiz.`
        );
      } else {
        showToast(`ATS Rejected (${createdApp.aiScore}%). Check Notifications for details.`, 'error');
      }
    } catch (e) {
      console.error('Apply error:', e);
      setApplyError('Network error while submitting application.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleApplyWithProfileCv = async () => {
    if (!selectedJob || !currentUser) return;
    if (!currentUser.cvFileName && !currentUser.cvText) {
      setApplyError('Please upload your CV in your Profile tab first or select "Upload New CV".');
      setActiveTab('profile');
      setSelectedJob(null);
      return;
    }
    setApplyError('');
    setIsApplying(true);
    try {
      const res = await fetch('/api/applications/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: selectedJob.id,
          candidateId: currentUser.id,
          candidateName: currentUser.name,
          candidateEmail: currentUser.email,
          resumeText: currentUser.cvText || currentUser.headline || currentUser.name,
          cvFileName: currentUser.cvFileName || 'Profile_CV.txt',
          cvFileBase64: currentUser.cvFileBase64 || ''
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setApplyError(data.error || 'Failed to submit application');
        setIsApplying(false);
        return;
      }
      const createdApp: Application = data.application || data;
      setApplications(prev => [...prev, createdApp]);
      if (data.notification) {
        setNotifications(prev => [data.notification, ...prev]);
      } else {
        fetchNotifications(currentUser);
      }
      setSelectedJob(null);
      setActiveTab('applications');
      if (data.atsPassed) {
        showToast(
          data.quizAssigned === false
            ? `ATS Passed (${createdApp.aiScore}%)! No quiz assigned — proceed directly to Step 6: Video Submission.`
            : `ATS Passed (${createdApp.aiScore}%)! Notification sent — proceed to Step 5: Online Quiz.`
        );
      } else {
        showToast(`ATS Rejected (${createdApp.aiScore}%). Check Notifications for details.`, 'error');
      }
    } catch (e) {
      console.error('Apply profile error:', e);
      setApplyError('Network error while submitting application.');
    } finally {
      setIsApplying(false);
    }
  };


  const submitQuiz = async (app: Application, passed: boolean, score: number, passingMark = 70) => {
    try {
      const res = await fetch(`/api/applications/${app.id}/workflow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit_quiz', payload: { score, passed } })
      });
      const updated = await res.json();
      setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
      setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
      setActiveQuizApp(null);
      setQuizAnswers({});
      fetchNotifications(currentUser);
      showToast(
        passed
          ? `Quiz Passed (${score}%)! Proceed to Step 6: Video Interview.`
          : `Quiz Score ${score}% — below ${passingMark}% passing score.`,
        passed ? 'success' : 'error'
      );
    } catch (e) {
      console.error('Submit quiz error:', e);
    }
  };

  const submitVideo = async (app: Application, payload: VideoSubmitPayload) => {
    const res = await fetch(`/api/applications/${app.id}/workflow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'submit_video', payload })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to submit video' }));
      throw new Error(err.error || 'Failed to submit video');
    }
    const updated = await res.json();
    setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
    setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
    setActiveVideoApp(null);
    fetchNotifications(currentUser);
    showToast('Step 6 Video Interview submitted! Awaiting Step 7 TA Review.');
  };

  const performWorkflowAction = async (
    appId: string,
    action: string,
    payload: any,
    options?: { throwOnError?: boolean }
  ): Promise<Application | null> => {
    try {
      const res = await fetch(`/api/applications/${appId}/workflow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          payload: { ...payload, actorName: payload?.actorName || currentUser?.name || 'System' },
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Workflow action could not be completed';
        showToast(msg, 'error');
        if (options?.throwOnError) {
          throw new Error(msg);
        }
        return null;
      }
      const updated: Application = data;
      setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
      setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
      fetchNotifications(currentUser);
      showToast(`Workflow updated: ${updated.status}`);
      return updated;
    } catch (e: any) {
      if (options?.throwOnError && e instanceof Error && e.message && e.message !== 'Failed to fetch') {
        throw e;
      }
      console.error('Workflow action error:', e);
      showToast('Network error updating workflow', 'error');
      if (options?.throwOnError) {
        throw new Error(e?.message || 'Network error updating workflow');
      }
      return null;
    }
  };

  const handleRecalculateAts = async (appId: string) => {
    try {
      const res = await fetch(`/api/applications/${appId}/recalculate-ats`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(currentUser ? { 'X-User-Id': currentUser.id } : {})
        },
        body: JSON.stringify({ actorName: currentUser?.name || 'System' })
      });
      if (res.ok) {
        const updated: Application = await res.json();
        setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
        setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
        showToast(`ATS score recalculated: ${updated.aiScore}%`);
      }
    } catch (e) {
      console.error('Recalculate ATS error:', e);
    }
  };

  const handleAddInternalNote = async (appId: string, text: string) => {
    try {
      const res = await fetch(`/api/applications/${appId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, authorName: currentUser?.name || 'Staff' })
      });
      if (res.ok) {
        const updated: Application = await res.json();
        setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
        setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
        showToast('Internal note saved.');
      }
    } catch (e) {
      console.error('Add note error:', e);
    }
  };

  const handleOverrideScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideApp) return;
    try {
      const res = await fetch(`/api/applications/${overrideApp.id}/override-score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newScore: overrideScoreVal, reason: overrideReason })
      });
      const updated = await res.json();
      setApplications(prev => prev.map(a => a.id === updated.id ? updated : a));
      setShowOverrideModal(false);
      setOverrideApp(null);
      setOverrideReason('');
      setSelectedAppDetail(prev => (prev?.id === updated.id ? updated : prev));
      fetchNotifications(currentUser);
      showToast('ATS score overridden successfully!');
    } catch (e) {
      console.error('Override score error:', e);
      showToast('Failed to override ATS score', 'error');
    }
  };

  const handlePublishJob = async (payload: any) => {
    const res = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to publish job opening');
    }
    const createdJob: Job = data.job || data;
    setJobs(prev => [...prev, createdJob]);
    if (data.createdQuiz) {
      setQuizzes(prev => [...prev, data.createdQuiz]);
    }
    setIsCreatingJob(false);
    showToast(`Job "${createdJob.title}" published${data.createdQuiz ? ' with new quiz!' : '!'}`);
  };

  const handleUpdateJob = async (jobId: string, payload: any) => {
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update job opening');
    }
    const updatedJob: Job = data.job || data;
    setJobs((prev) => prev.map((j) => (j.id === updatedJob.id ? updatedJob : j)));
    if (data.createdQuiz) {
      setQuizzes((prev) => {
        const exists = prev.some((q) => q.id === data.createdQuiz.id);
        return exists ? prev.map((q) => (q.id === data.createdQuiz.id ? data.createdQuiz : q)) : [...prev, data.createdQuiz];
      });
    }
    setEditingJob(null);
    setIsCreatingJob(false);
    showToast(`Job "${updatedJob.title}" updated successfully!`);
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to delete job', 'error');
        return;
      }
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      showToast('Job opening removed successfully!');
    } catch (e) {
      console.error('Delete job error:', e);
      showToast('Network error deleting job', 'error');
    }
  };

  const handleToggleJobStatus = async (job: Job, newStatus: string) => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to update job status', 'error');
        return;
      }
      const updatedJob: Job = data.job || { ...job, status: newStatus };
      setJobs((prev) => prev.map((j) => (j.id === updatedJob.id ? updatedJob : j)));
      showToast(`Job status changed to ${newStatus}!`);
    } catch (e) {
      console.error('Toggle status error:', e);
      showToast('Network error updating job status', 'error');
    }
  };


  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateUserError('');
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUserForm)
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateUserError(data.error || 'Failed to create user');
        return;
      }
      setUsers(prev => [...prev, data]);
      setShowCreateUserModal(false);
      setNewUserForm({ name: '', email: '', password: '', role: 'TalentAcquisition', department: 'Talent Acquisition' });
      showToast(`User ${data.name} (${data.role}) created and saved to SQL storage!`);
    } catch (e) {
      console.error('Create user error:', e);
      setCreateUserError('Network error while creating user');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      const res = await fetch(`/api/users/${userId}`, { method: 'DELETE' });
      if (res.ok) {
        setUsers(prev => prev.filter(u => u.id !== userId));
        setConfirmDeleteUserId(null);
        showToast('User deleted successfully');
      } else {
        const err = await res.json();
        showToast(err.error || 'Cannot delete user', 'error');
      }
    } catch (e) {
      console.error('Delete user error:', e);
    }
  };

  const handleToggleBlockUser = async (userId: string) => {
    try {
      const res = await fetch(`/api/users/${userId}/toggle-block`, { method: 'PATCH' });
      const updated = await res.json();
      if (res.ok) {
        setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
        setSelectedUserDetail(prev => (prev?.id === updated.id ? updated : prev));
        showToast(updated.isBlocked ? 'User blocked' : 'User unblocked');
      } else {
        showToast(updated.error || 'Failed to update user status', 'error');
      }
    } catch (e) {
      console.error('Toggle block error:', e);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserDetail) return;
    setSavingUserEdit(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(selectedUserDetail.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editUserForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to update user', 'error');
        return;
      }
      setUsers(prev => prev.map(u => (u.id === data.id ? data : u)));
      if (currentUser?.id === data.id) {
        setCurrentUser(data);
      }
      setSelectedUserDetail(null);
      showToast(`Updated ${data.name}`);
    } catch (err) {
      console.error('Update user error:', err);
      showToast('Network error updating user', 'error');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRole) {
        const res = await fetch(`/api/roles/${editingRole.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(roleForm)
        });
        const updated = await res.json();
        if (!res.ok) {
          showToast(updated.error || 'Failed to update role', 'error');
          return;
        }
        setRoles(prev => prev.map(r => r.id === updated.id ? updated : r));
      } else {
        const res = await fetch('/api/roles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(roleForm)
        });
        const created = await res.json();
        if (!res.ok) {
          showToast(created.error || 'Failed to create role', 'error');
          return;
        }
        setRoles(prev => [...prev, created]);
      }
      setShowRoleModal(false);
      setEditingRole(null);
      setRoleForm({ name: '', description: '', permissions: [] });
      showToast('Role saved successfully!');
    } catch (e) {
      console.error('Save role error:', e);
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    try {
      const res = await fetch(`/api/roles/${roleId}`, { method: 'DELETE' });
      if (res.ok) {
        setRoles(prev => prev.filter(r => r.id !== roleId));
        setConfirmDeleteRoleId(null);
        showToast('Role deleted');
      } else {
        const err = await res.json();
        showToast(err.error || 'Cannot delete role', 'error');
      }
    } catch (e) {
      console.error('Delete role error:', e);
    }
  };

  const handleRefreshQuizzes = async () => {
    const res = await fetch('/api/quizzes');
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) {
        setQuizzes(list);
      }
    }
  };

  const handleCreateQuiz = async (quizData: Omit<Quiz, 'id'>): Promise<Quiz> => {
    const res = await fetch('/api/quizzes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quizData),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create quiz');
    }
    const created: Quiz = data.quiz || data;
    setQuizzes((prev) => [...prev, created]);
    showToast(`Quiz "${created.title}" saved!`);
    return created;
  };

  const handleUpdateQuiz = async (quizId: string, quizData: Partial<Quiz>): Promise<Quiz> => {
    const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quizData),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update quiz');
    }
    const updated: Quiz = data.quiz || data;
    setQuizzes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    showToast(`Quiz "${updated.title}" updated!`);
    return updated;
  };

  const handleDeleteQuiz = async (quizId: string): Promise<void> => {
    const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to delete quiz' }));
      showToast(err.error || 'Failed to delete quiz', 'error');
      return;
    }
    setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
    setJobs((prev) => prev.map((j) => (j.quizId === quizId ? { ...j, quizId: null } : j)));
    showToast('Quiz removed.');
  };

  const saveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/ai-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(aiConfig)
      });
      const data = await res.json();
      if (data.success) {
        showToast('AI API settings saved successfully!');
      }
    } catch (e) {
      console.error('Save AI settings error:', e);
    }
  };

  const submitChatMessage = async (rawMessage: string) => {
    const userMsg = rawMessage.trim();
    if (!userMsg || chatLoading) return;
    setChatMessages(prev => [...prev, { sender: 'user', text: userMsg }]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(currentUser ? { 'X-User-Id': currentUser.id } : {})
        },
        body: JSON.stringify({ message: userMsg, candidateId: currentUser?.id })
      });
      const data = await res.json();
      setChatMessages(prev => [...prev, { sender: 'ai', text: data.reply }]);
    } catch (e) {
      setChatMessages(prev => [...prev, { sender: 'ai', text: 'Error connecting to AI API.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const sendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitChatMessage(chatInput);
  };

  const completeLearningModule = async (id: string) => {
    try {
      const res = await fetch(`/api/learning/${id}/complete`, { method: 'POST' });
      const data = await res.json();
      setLearningModules(data);
    } catch (e) {
      console.error('Learning error:', e);
    }
  };

  const handleSaveLmsModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lmsForm.title.trim()) return;
    setLmsSaving(true);
    try {
      const endpoint = editingLmsModule ? `/api/learning/${encodeURIComponent(editingLmsModule.id)}` : '/api/learning';
      const method = editingLmsModule ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: lmsForm.title.trim(),
          description: lmsForm.description.trim(),
          duration: lmsForm.duration.trim() || '15 mins',
          dueDate: lmsForm.dueDate ? lmsForm.dueDate : null,
          assignedRoles: lmsForm.assignedRoles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to save LMS module', 'error');
        return;
      }
      if (Array.isArray(data)) {
        setLearningModules(data);
      } else {
        await fetchData();
      }
      setShowLmsModal(false);
      setEditingLmsModule(null);
      showToast(editingLmsModule ? 'LMS module updated!' : 'New LMS module added!');
    } catch (err) {
      console.error('Save LMS error:', err);
      showToast('Network error saving LMS module', 'error');
    } finally {
      setLmsSaving(false);
    }
  };

  const handleDeleteLmsModule = async (id: string) => {
    try {
      const res = await fetch(`/api/learning/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to delete LMS module', 'error');
        return;
      }
      if (Array.isArray(data)) {
        setLearningModules(data);
      } else {
        setLearningModules((prev) => prev.filter((m) => m.id !== id));
      }
      setConfirmDeleteLmsId(null);
      showToast('LMS module deleted.');
    } catch (err) {
      console.error('Delete LMS error:', err);
      showToast('Network error deleting LMS module', 'error');
    }
  };

  const stepTitles = [
    '1. Job Posted',
    '2. Apply & Register',
    '3. Secure CV Upload',
    '4. AI Resume Evaluation',
    '5. Online Quiz Assessment',
    '6. Video Interview (30-60s)',
    '7. TA Review & Approval',
    '8. TA Interview',
    '9. Hiring Dept Interview',
    '10. Forward to HR',
    '11. LMS Pre-Onboarding',
    '12. Issue Offer Letter',
    '13. Onboard & Employee'
  ];

  // ==================== SESSION RESTORATION & INITIAL LOADING PAGE ====================
  if (sessionChecking || initialLoading) {
    return (
      <div data-testid="app-loading-page" className="ta-splash-wrap">
        <div className="ta-splash-card">
          <div className="ta-splash-logo-wrap">
            <img
              src="/assets/aistudio/faisal-logo__1__24c29f5d.jpg"
              alt="Faysal Bank"
              className="ta-splash-logo"
            />
          </div>
          <h1 className="ta-splash-title">Faysal Bank Talent Acquisition</h1>
          <p className="ta-splash-sub">
            {loadingSlow
              ? 'Taking a bit longer than usual — preparing your workspace and latest openings...'
              : 'Loading your recruitment workspace...'}
          </p>

          <div role="status" aria-label="Loading workspace" className="ta-splash-dots">
            <span className="ta-splash-dot" style={{ background: '#262467', animationDelay: '0ms' }} />
            <span className="ta-splash-dot" style={{ background: '#0b7d7c', animationDelay: '150ms' }} />
            <span className="ta-splash-dot" style={{ background: '#262467', animationDelay: '300ms' }} />
          </div>

          {loadingSlow && (
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-xl text-xs font-semibold transition shadow-xs"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  setSessionChecking(false);
                  setInitialLoading(false);
                }}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold transition"
              >
                Continue
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== PUBLIC LANDING & AUTHENTICATION ====================
  if (!currentUser) {
    return (
      <LandingPage
        jobs={jobs}
        onLogin={handleLoginWithCreds}
        onRegister={handleRegisterWithCreds}
        authError={authError}
        setAuthError={setAuthError}
        authSuccess={authSuccess}
        setAuthSuccess={setAuthSuccess}
        themeMode={homeThemeMode}
        onChangeTheme={setHomeThemeMode}
        initialRememberedEmail={localStorage.getItem('ta_remember_email') || ''}
      />
    );
  }

  // ==================== MAIN APPLICATION VIEW ====================
  const userIsSuperAdmin = isSuperAdmin(currentUser);
  const visibleApplications = filterApplicationsForUser(applications, currentUser);
  const candidateSelectedForLms = isCandidateSelectedForLms(currentUser, applications);
  const visibleTabs = getVisibleTabs(currentUser, roles, {
    candidateSelectedForLms,
    modules: learningModules,
  });
  const currentTab: AppTab = visibleTabs.includes(activeTab) ? activeTab : 'home';
  const unreadNotificationCount = getUnreadNotificationCount(notifications, currentUser.id);
  const canManageLms = hasPermission(currentUser, roles, 'manage_lms');
  const displayedLearningModules = learningModules.filter((m) => canAccessLearningModule(m, currentUser, roles));
  const notificationsNewTabHref = `/?tab=notifications${
    typeof window !== 'undefined' && !localStorage.getItem('ta_session_user_id')
      ? `&uid=${encodeURIComponent(currentUser.id)}`
      : ''
  }`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans relative">
      {toastMessage && (
        <div
          role="status"
          className={`fixed top-22 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center space-x-2 ${
            toastMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {toastMessage.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 px-5 py-3.5 min-h-[76px] flex items-center justify-between shadow-xs sticky top-0 z-40">
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle Sidebar"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            title="Toggle Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            className="flex items-center space-x-3.5 cursor-pointer text-left"
            onClick={() => setActiveTab('home')}
          >
            <FaysalLogo size="md" variant="auto" />
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#262467] dark:text-teal-300 whitespace-nowrap">
              Talent Acquisition
            </span>
          </button>
        </div>

        <div className="flex items-center space-x-2.5 sm:space-x-3 relative">
          <button
            type="button"
            onClick={() => {
              setShowProfileMenu(false);
              openNotificationsModal();
            }}
            aria-label="Notifications"
            title="Notifications"
            data-testid="topbar-notifications-button"
            className="relative bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-all flex items-center justify-center"
          >
            <Bell className="w-4 h-4 text-amber-500" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-[#0b7d7c] text-white min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold tabular-nums flex items-center justify-center shadow-xs">
                {unreadNotificationCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAlertsModal(false);
              setShowProfileMenu((prev) => !prev);
            }}
            aria-expanded={showProfileMenu}
            aria-label="Open Profile Menu"
            data-testid="topbar-profile-button"
            className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition cursor-pointer whitespace-nowrap"
          >
            <span className="font-semibold truncate max-w-[160px] text-slate-900 dark:text-slate-100">{currentUser.name}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform ${showProfileMenu ? 'rotate-180' : ''}`} />
          </button>

          {/* Profile Expandable Popover Dropdown */}
          {showProfileMenu && (
            <div className="absolute right-0 top-12 z-50 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 space-y-4 text-slate-800 dark:text-slate-100">
              <div className="flex items-center space-x-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="w-10 h-10 rounded-full bg-[#0b7d7c] text-white flex items-center justify-center font-bold text-sm shrink-0">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-[#262467] dark:text-white truncate">{currentUser.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{currentUser.email}</div>
                  <span className="inline-block mt-0.5 bg-[#0b7d7c]/10 dark:bg-teal-950/60 text-[#0b7d7c] dark:text-teal-300 text-[10px] px-2 py-0.5 rounded font-semibold">
                    {currentUser.role}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setActiveTab('profile');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center space-x-2 transition"
                >
                  <UserCheck className="w-4 h-4 text-[#0b7d7c]" />
                  <span>{currentUser.role === 'Candidate' ? 'My Profile & CV' : 'My Profile & Info'}</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Appearance / Theme</div>
                <ThemeSwitcher themeMode={themeMode} onChangeTheme={handlePortalThemeChange} variant="full" />
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    handleSignOut();
                  }}
                  className="w-full bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center justify-center space-x-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'w-60' : 'w-18'} bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 flex flex-col z-30 shadow-sm shrink-0`}>
          <nav aria-label="Main navigation" className="p-3 space-y-1 flex-1 overflow-y-auto">
            {[
              { id: 'home' as AppTab, label: 'Home', icon: Home },
              { id: 'dashboard' as AppTab, label: 'Dashboard', icon: LayoutDashboard },
              { id: 'jobs' as AppTab, label: 'Job Openings', icon: Briefcase },
              { id: 'job-management' as AppTab, label: 'Job Management', icon: Sliders },
              { id: 'applications' as AppTab, label: currentUser.role === 'Candidate' ? 'My Applications' : 'Applications', icon: FileText },
              { id: 'profile' as AppTab, label: currentUser.role === 'Candidate' ? 'My Profile & CV' : 'My Profile & Info', icon: UserCheck },
              { id: 'quizzes' as AppTab, label: 'Quizzes Management', icon: HelpCircle },
              { id: 'learning' as AppTab, label: 'Learning Portal (LMS)', icon: BookOpen },
              { id: 'roles' as AppTab, label: 'Role Management', icon: ShieldCheck },
              { id: 'admin' as AppTab, label: 'User Management', icon: Users },
              { id: 'ai-models' as AppTab, label: 'AI Models', icon: Cpu },
              { id: 'ai-logs' as AppTab, label: 'Model Logs', icon: Activity },
              { id: 'settings' as AppTab, label: 'AI API & Custom Servers', icon: Settings },
            ]
              .filter(item => visibleTabs.includes(item.id) && item.id !== 'profile')
              .map(item => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsCreatingJob(false);
                      setEditingJob(null);
                      setSelectedAppDetail(null);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#0b7d7c]/10 dark:bg-teal-950/50 text-[#0b7d7c] dark:text-teal-300 font-semibold border border-[#0b7d7c]/20 dark:border-teal-800/60'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center space-x-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0b7d7c] dark:text-teal-300' : 'text-slate-400 dark:text-slate-500'}`} />
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </span>
                  </button>
                );
              })}
          </nav>
        </aside>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50 dark:bg-slate-950">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-20 text-sm font-medium text-slate-500 dark:text-slate-400">
                Loading view...
              </div>
            }
          >
          <div className="w-full">
            {/* ==================== HOME PAGE ==================== */}
            {currentTab === 'home' && (
              <div className="space-y-5">
                <div className="bg-gradient-to-br from-[#262467] via-[#1f1d58] to-[#0b7d7c] text-white rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[260px]">
                  <div className="absolute right-0 top-0 w-80 h-80 bg-white/5 rounded-full blur-3xl pointer-events-none"></div>

                  <div className="max-w-2xl relative z-10 space-y-3.5">
                    <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight leading-tight">
                      <span className="block">Faysal Bank Talent Acquisition</span>
                      <span className="block text-teal-200 mt-1 text-xl md:text-2xl font-bold">
                        Faster, fairer, fully tracked.
                      </span>
                    </h1>
                    <p className="text-slate-100 text-sm leading-relaxed">
                      From job posting to onboarding: smart CV screening, timed online quizzes, video answers, interviews, and offer negotiation in one transparent process.
                    </p>
                  </div>

                  <div className="relative z-10 pt-5 flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => setActiveTab('jobs')}
                      className="bg-white hover:bg-slate-100 text-[#262467] font-bold px-5 py-2.5 rounded-xl shadow-lg transition-all inline-flex items-center space-x-2 text-sm"
                    >
                      <span>Browse open roles</span>
                      <ArrowRight className="w-4 h-4 text-[#0b7d7c]" />
                    </button>
                    <button
                      onClick={() => setActiveTab('dashboard')}
                      className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold px-4 py-2.5 rounded-xl transition-all inline-flex items-center space-x-2 text-sm"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>Open Dashboard</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-[#262467]/10 dark:bg-indigo-950/60 text-[#262467] dark:text-indigo-300 rounded-xl flex items-center justify-center font-bold text-sm">
                      ATS
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Smart CV Evaluation</h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                      Instant ATS screening, CV-to-job matching, and clear feedback across the 13-step recruitment workflow.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-[#0b7d7c]/10 dark:bg-teal-950/60 text-[#0b7d7c] dark:text-teal-300 rounded-xl flex items-center justify-center">
                      <Sliders className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Role-Based Workflow</h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                      Tailored views for candidates, hiring departments, talent acquisition, and HR onboarding & offers.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Assigned Role: {currentUser.role}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                      Signed in as <strong>{currentUser.name}</strong> ({currentUser.email}).
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== DASHBOARD ==================== */}
            {currentTab === 'dashboard' && (
              <div className="space-y-8">
                <div className="flex justify-between items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                  <div>
                    <h2 className="text-2xl font-bold text-[#262467] dark:text-slate-100 mb-1">Dashboard & Recruitment Funnel</h2>
                    <p className="text-slate-600 dark:text-slate-400 text-sm">Overview of active vacancies, application metrics, and funnel progression.</p>
                  </div>
                  <button 
                    onClick={() => setActiveTab('jobs')}
                    className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow transition-all flex items-center space-x-2 whitespace-nowrap"
                  >
                    <Briefcase className="w-4 h-4" />
                    <span>View Jobs</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                    <div className="text-slate-500 dark:text-slate-400 text-sm font-medium mb-1">Published Jobs</div>
                    <div className="text-3xl font-extrabold text-[#262467] dark:text-slate-100 tabular-nums">{jobs.length}</div>
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1">Active openings</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                    <div className="text-slate-500 dark:text-slate-400 text-sm font-medium mb-1">
                      {currentUser.role === 'Candidate' ? 'My Applications' : 'Total Applications'}
                    </div>
                    <div className="text-3xl font-extrabold text-[#262467] dark:text-slate-100 tabular-nums">{visibleApplications.length}</div>
                    <div className="text-xs text-[#0b7d7c] dark:text-teal-400 font-medium mt-1">Across 13 steps</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                    <div className="text-slate-500 dark:text-slate-400 text-sm font-medium mb-1">AI API Provider</div>
                    <div className="text-xl font-extrabold text-[#262467] dark:text-slate-100 truncate">
                      {aiConfig.provider === 'Custom' ? aiConfig.customProviderName : aiConfig.provider}
                    </div>
                    <div className="text-xs text-[#0b7d7c] dark:text-teal-400 font-medium mt-1">Active screening & Ask engine</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                    <div className="text-slate-500 dark:text-slate-400 text-sm font-medium mb-1">Offers Accepted</div>
                    <div className="text-3xl font-extrabold text-[#262467] dark:text-slate-100 tabular-nums">
                      {visibleApplications.filter(a => a.offerAccepted).length}
                    </div>
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1">Onboarded employees</div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
                  <h3 className="text-lg font-bold text-[#262467] dark:text-slate-100 flex items-center space-x-2">
                    <ShieldCheck className="w-5 h-5 text-[#0b7d7c]" />
                    <span>Recruitment Funnel & 13-Step Process</span>
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                    {stepTitles.map((title, idx) => {
                      const stepNum = idx + 1;
                      const count = visibleApplications.filter(a => a.currentStep >= stepNum).length;
                      return (
                        <div key={stepNum} className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl flex flex-col justify-between">
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono font-bold">Step {stepNum}</div>
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 my-2">{title.split('. ')[1]}</div>
                          <div className="text-xs font-semibold text-[#0b7d7c] dark:text-teal-300 bg-[#0b7d7c]/10 dark:bg-teal-950/60 px-2 py-0.5 rounded w-fit tabular-nums">
                            {count} active
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== JOBS ==================== */}
            {currentTab === 'jobs' && (
              editingJob && hasPermission(currentUser, roles, 'manage_jobs') ? (
                <JobPublisherPage
                  existingQuizzes={quizzes}
                  initialJob={editingJob}
                  onCancel={() => setEditingJob(null)}
                  onPublish={handlePublishJob}
                  onUpdate={handleUpdateJob}
                  onRefreshQuizzes={handleRefreshQuizzes}
                  onCreateQuiz={handleCreateQuiz}
                />
              ) : isCreatingJob && hasPermission(currentUser, roles, 'manage_jobs') ? (
                <JobPublisherPage
                  existingQuizzes={quizzes}
                  onCancel={() => setIsCreatingJob(false)}
                  onPublish={handlePublishJob}
                  onUpdate={handleUpdateJob}
                  onRefreshQuizzes={handleRefreshQuizzes}
                  onCreateQuiz={handleCreateQuiz}
                />
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-wrap justify-between items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Job Openings</h2>
                      <p className="text-slate-600 dark:text-slate-400 text-sm">Explore open roles or publish new vacancies with skills, deadlines, and quizzes.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-300">
                        <label htmlFor="job-search-input" className="font-medium whitespace-nowrap">
                          Search:
                        </label>
                        <div className="relative w-48 sm:w-64">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                          <input
                            id="job-search-input"
                            type="search"
                            value={jobSearch}
                            onChange={(e) => setJobSearch(e.target.value)}
                            placeholder="Filter roles, skills, dept..."
                            className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 w-full focus:outline-none focus:border-[#0b7d7c]"
                          />
                        </div>
                      </div>

                      <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setJobViewMode('board')}
                          className={`px-3 py-1.5 rounded-lg transition ${
                            jobViewMode === 'board'
                              ? 'bg-white dark:bg-slate-700 text-[#262467] dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Board View
                        </button>
                        <button
                          type="button"
                          onClick={() => setJobViewMode('tabular')}
                          className={`px-3 py-1.5 rounded-lg transition ${
                            jobViewMode === 'tabular'
                              ? 'bg-white dark:bg-slate-700 text-[#262467] dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Tabular View
                        </button>
                      </div>

                      {hasPermission(currentUser, roles, 'manage_jobs') && (
                        <>
                          <button
                            onClick={() => setActiveTab('job-management')}
                            className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold transition flex items-center space-x-1.5"
                          >
                            <Sliders className="w-4 h-4" />
                            <span>Manage Jobs</span>
                          </button>
                          <button
                            onClick={() => setIsCreatingJob(true)}
                            className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow transition-all flex items-center space-x-2"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Post Job Opening</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const filteredBoardJobs = jobs.filter((job) => {
                      if (!jobSearch.trim()) return true;
                      const q = jobSearch.toLowerCase();
                      const linkedQuiz = findQuizForJob(job, quizzes);
                      return (
                        job.title.toLowerCase().includes(q) ||
                        job.department.toLowerCase().includes(q) ||
                        job.description.toLowerCase().includes(q) ||
                        job.type.toLowerCase().includes(q) ||
                        job.requirements.toLowerCase().includes(q) ||
                        inferWorkMode(job).toLowerCase().includes(q) ||
                        (job.location && job.location.toLowerCase().includes(q)) ||
                        (linkedQuiz && linkedQuiz.title.toLowerCase().includes(q)) ||
                        (Array.isArray(job.skills) && job.skills.some((s) => s.toLowerCase().includes(q)))
                      );
                    });

                    if (jobViewMode === 'tabular') {
                      return (
                        <DataTable
                          rows={filteredBoardJobs}
                          columns={[
                            {
                              key: 'title',
                              label: 'Job Title',
                              sortable: true,
                              sortValue: (j) => j.title,
                              render: (j) => (
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-slate-100">{j.title}</div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400">{j.department} · {j.type}</div>
                                </div>
                              ),
                            },
                            {
                              key: 'workMode',
                              label: 'Work Mode & Location',
                              sortable: true,
                              sortValue: (j) => inferWorkMode(j),
                              render: (j) => (
                                <span className="bg-[#0b7d7c]/10 dark:bg-teal-950/60 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/20 px-2.5 py-0.5 rounded text-xs font-semibold">
                                  {inferWorkMode(j)}{inferWorkMode(j) !== 'Remote' && j.location ? ` (${j.location})` : ''}
                                </span>
                              ),
                            },
                            {
                              key: 'minAiScore',
                              label: 'Min AI Score',
                              sortable: true,
                              align: 'right',
                              sortValue: (j) => j.minAiScore,
                              render: (j) => <span className="tabular-nums font-semibold">{j.minAiScore}%</span>,
                            },
                            {
                              key: 'status',
                              label: 'Status',
                              sortable: true,
                              sortValue: (j) => j.status,
                              render: (j) => (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-xs">{j.status}</span>
                              ),
                            },
                            {
                              key: 'actions',
                              label: 'Actions',
                              sortable: false,
                              align: 'right',
                              render: (j) => (
                                <div className="flex items-center justify-end space-x-2" onClick={(e) => e.stopPropagation()}>
                                  {hasPermission(currentUser, roles, 'manage_jobs') && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingJob(j)}
                                      className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedJob(j)}
                                    className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-1.5 rounded-lg text-xs font-semibold shadow"
                                  >
                                    Apply Now
                                  </button>
                                </div>
                              ),
                            },
                          ]}
                          getRowKey={(j) => j.id}
                          getSearchText={(j) => `${j.title} ${j.department} ${j.type} ${j.requirements} ${inferWorkMode(j)}`}
                          defaultSortKey="title"
                          tableLabel="Job Openings"
                          emptyMessage="No job openings available."
                        />
                      );
                    }

                    if (filteredBoardJobs.length === 0) {
                      return (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3 shadow-sm">
                          <Briefcase className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                          <div className="text-base font-bold text-slate-800 dark:text-slate-200">No matching job openings</div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                            No open roles matched &quot;{jobSearch}&quot;. Try searching for different skills, title, or department.
                          </p>
                          <button
                            type="button"
                            onClick={() => setJobSearch('')}
                            className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-xl text-xs font-semibold"
                          >
                            Clear Search
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {filteredBoardJobs.map(job => {
                          const linkedQuiz = findQuizForJob(job, quizzes);
                          return (
                            <div key={job.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
                              <div>
                                <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="bg-[#262467]/10 dark:bg-indigo-950/60 text-[#262467] dark:text-indigo-300 border border-[#262467]/20 dark:border-indigo-800/50 text-xs px-2.5 py-0.5 rounded-md font-semibold">
                                      {job.department}
                                    </span>
                                    <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs px-2.5 py-0.5 rounded-md font-medium">
                                      {job.type}
                                    </span>
                                    <span className="bg-[#0b7d7c]/10 dark:bg-teal-950/60 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/20 dark:border-teal-800/50 text-xs px-2.5 py-0.5 rounded-md font-semibold">
                                      {inferWorkMode(job)}
                                    </span>
                                  </div>
                                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">Min AI Score: {job.minAiScore}%</span>
                                </div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">{job.title}</h3>
                                <p className="text-slate-600 dark:text-slate-400 text-sm mb-4 line-clamp-3">{job.description}</p>
                                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 mb-4">
                                  <div><strong className="text-slate-700 dark:text-slate-300">Work Arrangement:</strong> {inferWorkMode(job)}{inferWorkMode(job) !== 'Remote' && job.location ? ` · ${job.location}` : ''}</div>
                                  {job.salaryRange && <div><strong className="text-slate-700 dark:text-slate-300">Compensation:</strong> {job.salaryRange}</div>}
                                  {job.closingDate && <div><strong className="text-slate-700 dark:text-slate-300">Deadline:</strong> {job.closingDate}</div>}
                                  <div><strong className="text-slate-700 dark:text-slate-300">Requirements:</strong> {job.requirements}</div>
                                  {linkedQuiz && (
                                    <div><strong className="text-slate-700 dark:text-slate-300">Assessment Quiz:</strong> {linkedQuiz.title} ({linkedQuiz.questions.length} Qs)</div>
                                  )}
                                </div>
                                {Array.isArray(job.skills) && job.skills.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mb-4">
                                    {job.skills.map(skill => (
                                      <span key={skill} className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] px-2.5 py-0.5 rounded-md font-medium">
                                        {skill}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center space-x-1">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{job.status}</span>
                                </span>
                                <div className="flex items-center space-x-2">
                                  {hasPermission(currentUser, roles, 'manage_jobs') && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingJob(job)}
                                      className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                      <span>Edit Job</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setSelectedJob(job)}
                                    className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2 rounded-xl text-sm font-semibold transition-all shadow"
                                  >
                                    Apply Now
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )
            )}

            {/* ==================== JOB MANAGEMENT TAB ==================== */}
            {currentTab === 'job-management' && (
              editingJob && hasPermission(currentUser, roles, 'manage_jobs') ? (
                <JobPublisherPage
                  existingQuizzes={quizzes}
                  initialJob={editingJob}
                  onCancel={() => setEditingJob(null)}
                  onPublish={handlePublishJob}
                  onUpdate={handleUpdateJob}
                  onRefreshQuizzes={handleRefreshQuizzes}
                  onCreateQuiz={handleCreateQuiz}
                />
              ) : isCreatingJob && hasPermission(currentUser, roles, 'manage_jobs') ? (
                <JobPublisherPage
                  existingQuizzes={quizzes}
                  onCancel={() => setIsCreatingJob(false)}
                  onPublish={handlePublishJob}
                  onUpdate={handleUpdateJob}
                  onRefreshQuizzes={handleRefreshQuizzes}
                  onCreateQuiz={handleCreateQuiz}
                />
              ) : (
                <JobManagementView
                  jobs={jobs}
                  quizzes={quizzes}
                  applications={applications}
                  currentUser={currentUser}
                  roles={roles}
                  onCreateJob={() => setIsCreatingJob(true)}
                  onEditJob={(job) => setEditingJob(job)}
                  onDeleteJob={handleDeleteJob}
                  onToggleStatus={handleToggleJobStatus}
                />
              )
            )}

            {/* ==================== APPLICATIONS ==================== */}
            {currentTab === 'applications' && (() => {
              const selectedJobForDetail = selectedAppDetail ? jobs.find(j => j.id === selectedAppDetail.jobId) : undefined;
              const selectedQuizForDetail = selectedAppDetail
                ? findQuizForJob(selectedJobForDetail, quizzes)
                : undefined;

              if (selectedAppDetail) {
                return (
                  <ApplicationProgressView
                    application={selectedAppDetail}
                    job={selectedJobForDetail}
                    quiz={selectedQuizForDetail}
                    currentUser={currentUser}
                    roles={roles}
                    onBack={() => setSelectedAppDetail(null)}
                    onStartQuiz={() => {
                      setQuizAnswers({});
                      setActiveQuizApp(selectedAppDetail);
                    }}
                    onStartVideo={(mode) => {
                      setVideoModalMode(mode || 'record');
                      setActiveVideoApp(selectedAppDetail);
                    }}
                    onManualAtsDecision={async (proceed, reason) => {
                      await performWorkflowAction(selectedAppDetail.id, 'manual_ats_decision', { proceed, reason });
                    }}
                    onTaReview={async (approved, notes) => {
                      await performWorkflowAction(selectedAppDetail.id, 'ta_review', { approved, notes });
                    }}
                    onOpenScheduleInterview={(stage) => setScheduleModalTarget({ app: selectedAppDetail, stage })}
                    onConfirmInterview={async (stage) => {
                      await performWorkflowAction(selectedAppDetail.id, 'respond_interview', { stage, response: 'confirm' });
                    }}
                    onOpenNegotiateInterview={(stage) => setNegotiateModalTarget({ app: selectedAppDetail, stage })}
                    onOpenCompleteInterview={(stage) => setFeedbackModalTarget({ app: selectedAppDetail, stage })}
                    onForwardToHr={async () => {
                      await performWorkflowAction(selectedAppDetail.id, 'forward_to_hr', {});
                    }}
                    onOpenOfferComposer={() => setOfferComposerApp(selectedAppDetail)}
                    onOpenOfferViewer={() => setOfferViewerApp(selectedAppDetail)}
                    onRespondOffer={async (payload) => {
                      await performWorkflowAction(selectedAppDetail.id, 'respond_offer', payload);
                    }}
                    onRecalculateAts={() => handleRecalculateAts(selectedAppDetail.id)}
                    onOpenOverride={() => {
                      setOverrideApp(selectedAppDetail);
                      setOverrideScoreVal(selectedAppDetail.aiScore);
                      setShowOverrideModal(true);
                    }}
                    onAddInternalNote={(text) => handleAddInternalNote(selectedAppDetail.id, text)}
                    onOpenLms={() => setActiveTab('learning')}
                    onDeleteVideo={async () => {
                      await performWorkflowAction(selectedAppDetail.id, 'delete_video', {});
                    }}
                    focusSection={pendingAppFocusSection}
                    onFocusHandled={() => setPendingAppFocusSection(null)}
                  />
                );
              }

              const applicationColumns: DataTableColumn<Application>[] = [
                {
                  key: 'candidate',
                  label: 'Candidate',
                  sortable: true,
                  sortValue: (app) => app.candidateName,
                  render: (app) => (
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{app.candidateName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{app.candidateEmail}</div>
                    </div>
                  ),
                },
                {
                  key: 'job',
                  label: 'Job',
                  sortable: true,
                  sortValue: (app) => jobs.find(j => j.id === app.jobId)?.title || 'Job Opening',
                  render: (app) => {
                    const job = jobs.find(j => j.id === app.jobId);
                    return (
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{job?.title || 'Job Opening'}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{job?.department || '—'}</div>
                      </div>
                    );
                  },
                },
                {
                  key: 'stage',
                  label: 'Stage',
                  sortable: true,
                  sortValue: (app) => {
                    const job = jobs.find(j => j.id === app.jobId);
                    const hasQuiz = Boolean(findQuizForJob(job, quizzes));
                    return getApplicationStageBadge(app.status, app.currentStep, hasQuiz).label;
                  },
                  render: (app) => {
                    const job = jobs.find(j => j.id === app.jobId);
                    const hasQuiz = Boolean(findQuizForJob(job, quizzes));
                    const badge = getApplicationStageBadge(app.status, app.currentStep, hasQuiz);
                    const tone =
                      badge.tone === 'green'
                        ? 'bg-emerald-600 text-white'
                        : badge.tone === 'red'
                        ? 'bg-rose-600 text-white'
                        : badge.tone === 'amber'
                        ? 'bg-amber-600 text-white'
                        : badge.tone === 'blue'
                        ? 'bg-[#262467] dark:bg-indigo-600 text-white'
                        : 'bg-slate-600 text-white';
                    return (
                      <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${tone}`}>
                        {badge.label}
                      </span>
                    );
                  },
                },
                {
                  key: 'cvMatch',
                  label: 'CV match',
                  sortable: true,
                  align: 'right',
                  sortValue: (app) => app.aiScore,
                  render: (app) => <span className="tabular-nums text-slate-900 dark:text-slate-100">{app.aiScore}%</span>,
                },
                {
                  key: 'quiz',
                  label: 'Quiz',
                  sortable: true,
                  align: 'right',
                  sortValue: (app) => (app.quizScore !== null ? app.quizScore : -1),
                  render: (app) => (
                    <span className="tabular-nums text-slate-900 dark:text-slate-100">
                      {app.quizScore !== null ? `${app.quizScore}%` : '—'}
                    </span>
                  ),
                },
                {
                  key: 'applied',
                  label: 'Applied',
                  sortable: true,
                  sortValue: (app) => new Date(app.createdAt).getTime(),
                  render: (app) => (
                    <span className="tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatShortDate(app.createdAt)}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  label: '',
                  sortable: false,
                  align: 'right',
                  render: () => (
                    <span className="inline-flex items-center justify-end text-slate-400 dark:text-slate-500">
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  ),
                },
              ];

              return (
                <div className="space-y-5">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-2xl font-bold text-[#262467] dark:text-white">
                        {currentUser.role === 'Candidate' ? 'My Applications' : 'Applications'}
                      </h2>
                      <p className="text-slate-600 dark:text-slate-300 text-sm">
                        {currentUser.role === 'Candidate'
                          ? 'Click any application row to continue your next hiring step or check progress.'
                          : 'Search, sort, and click any candidate row to review CVs, manage interviews, and issue offers.'}
                      </p>
                    </div>
                    {currentUser.role === 'Candidate' && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('jobs')}
                        className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Browse Job Openings
                      </button>
                    )}
                  </div>

                  <DataTable
                    rows={visibleApplications}
                    columns={applicationColumns}
                    getRowKey={(app) => app.id}
                    getSearchText={(app) => {
                      const job = jobs.find(j => j.id === app.jobId);
                      const hasQuiz = Boolean(findQuizForJob(job, quizzes));
                      const stage = getApplicationStageBadge(app.status, app.currentStep, hasQuiz).label;
                      return `${app.candidateName} ${app.candidateEmail} ${job?.title || ''} ${job?.department || ''} ${stage}`;
                    }}
                    onRowClick={(app) => setSelectedAppDetail(app)}
                    rowAriaLabel={(app) => `Open application for ${app.candidateName}`}
                    defaultSortKey="applied"
                    defaultSortDir="desc"
                    tableLabel="Applications"
                    tableMinWidthClass="w-full"
                    emptyMessage="No applications found yet."
                  />
                </div>
              );
            })()}

            {/* ==================== QUIZZES MANAGEMENT ==================== */}
            {currentTab === 'quizzes' && (() => {
              const attemptsByQuiz: Record<string, number> = {};
              applications.forEach((app) => {
                if (app.quizScore !== null) {
                  const j = jobs.find((item) => item.id === app.jobId);
                  const q = findQuizForJob(j, quizzes);
                  if (q) {
                    attemptsByQuiz[q.id] = (attemptsByQuiz[q.id] || 0) + 1;
                  }
                }
              });

              return (
                <QuizManagementView
                  quizzes={quizzes}
                  jobs={jobs}
                  applicationsCountByQuiz={attemptsByQuiz}
                  canManage={hasPermission(currentUser, roles, 'manage_quizzes')}
                  onCreateQuiz={handleCreateQuiz}
                  onUpdateQuiz={handleUpdateQuiz}
                  onDeleteQuiz={handleDeleteQuiz}
                  onRefreshQuizzes={handleRefreshQuizzes}
                />
              );
            })()}

            {/* ==================== NOTIFICATIONS FULL PAGE ==================== */}
            {currentTab === 'notifications' && (() => {
              const filteredNotifications =
                notifPageFilter === 'unread'
                  ? notifications.filter((n) => !n.read)
                  : notifications;

              return (
                <div className="space-y-5 w-full">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <Bell className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
                        <h2 className="text-2xl font-bold text-[#262467] dark:text-white">Notifications</h2>
                        {unreadNotificationCount > 0 && (
                          <span className="bg-[#0b7d7c]/10 dark:bg-teal-900/40 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/20 dark:border-teal-700/50 px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums">
                            {unreadNotificationCount} unread
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 text-sm mt-0.5">
                        Full history of application milestones, quiz alerts, interviews, and offer updates.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setNotifPageFilter('all')}
                          className={`px-3 py-1.5 rounded-lg transition ${
                            notifPageFilter === 'all'
                              ? 'bg-white dark:bg-slate-700 text-[#262467] dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          All ({notifications.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifPageFilter('unread')}
                          className={`px-3 py-1.5 rounded-lg transition ${
                            notifPageFilter === 'unread'
                              ? 'bg-white dark:bg-slate-700 text-[#262467] dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Unread ({unreadNotificationCount})
                        </button>
                      </div>

                      {unreadNotificationCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotificationAsRead()}
                          className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition"
                        >
                          Mark all as read
                        </button>
                      )}

                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAllNotifications}
                          className="bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3.5 py-2 rounded-xl text-xs font-semibold transition"
                        >
                          Delete all
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredNotifications.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2 shadow-sm">
                      <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <div className="text-sm font-bold text-[#262467] dark:text-white">
                        {notifPageFilter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        You will see step-by-step updates here as your hiring workflow progresses.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredNotifications.map((n) => {
                        const targetInfo = resolveNotificationTarget(n, {
                          applications: visibleApplications,
                          jobs,
                        });
                        return (
                          <div
                            key={n.id}
                            role="button"
                            tabIndex={0}
                            data-testid="notification-page-item"
                            onClick={() => handleNotificationClick(n)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleNotificationClick(n);
                              }
                            }}
                            className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm transition space-y-2 cursor-pointer hover:shadow-md hover:border-[#0b7d7c] dark:hover:border-teal-500 ${
                              n.type === 'rejected'
                                ? 'border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/30'
                                : n.type === 'success'
                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/30'
                                : n.read
                                ? 'border-slate-200 dark:border-slate-800 opacity-85'
                                : 'border-[#0b7d7c]/35 dark:border-teal-600/50 ring-1 ring-[#0b7d7c]/15'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-bold text-sm text-[#262467] dark:text-white flex items-center gap-2">
                                {!n.read && <span className="w-2 h-2 rounded-full bg-[#0b7d7c] dark:bg-teal-400 shrink-0" />}
                                {n.type === 'rejected' ? (
                                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                                ) : n.type === 'success' ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <AlertCircle className="w-4 h-4 text-[#0b7d7c] dark:text-teal-400 shrink-0" />
                                )}
                                <span>{n.title}</span>
                              </div>
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatShortDate(n.createdAt)} ·{' '}
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{n.message}</p>
                            <div className="flex items-center justify-between gap-3 pt-1">
                              <span className="text-xs font-semibold text-[#0b7d7c] dark:text-teal-400 inline-flex items-center gap-1">
                                <span>{targetInfo.label}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </span>
                              <div className="flex items-center gap-3">
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markNotificationAsRead(n.id);
                                    }}
                                    className="text-xs font-semibold text-[#0b7d7c] dark:text-teal-400 hover:underline"
                                  >
                                    Mark as read
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteNotification(n.id);
                                  }}
                                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ==================== LEARNING PORTAL ==================== */}
            {currentTab === 'learning' && (
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-[#262467] dark:text-white">Pre-Onboarding Learning Portal (LMS)</h2>
                    <p className="text-slate-600 dark:text-slate-300 text-sm">
                      Training modules, due dates, and role-assigned onboarding curriculum (Step 11).
                    </p>
                  </div>
                  {canManageLms && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLmsModule(null);
                        setLmsForm({
                          title: '',
                          description: '',
                          duration: '15 mins',
                          dueDate: '',
                          assignedRoles: ['Candidate'],
                        });
                        setShowLmsModal(true);
                      }}
                      className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow transition-all flex items-center space-x-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add LMS Module</span>
                    </button>
                  )}
                </div>

                {displayedLearningModules.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2 shadow-sm">
                    <BookOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <div className="text-sm font-bold text-[#262467] dark:text-white">No LMS modules assigned</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {canManageLms
                        ? 'Click "Add LMS Module" to create training content and assign it to roles.'
                        : 'Modules assigned to your role will appear here once added by an administrator.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {displayedLearningModules.map((mod) => (
                      <div key={mod.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono font-medium flex items-center space-x-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{mod.duration}</span>
                            </span>
                            {mod.completed ? (
                              <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs px-2.5 py-0.5 rounded-full flex items-center space-x-1 font-semibold">
                                <Check className="w-3 h-3" />
                                <span>Completed</span>
                              </span>
                            ) : (
                              <span className="bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                                Pending
                              </span>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-[#262467] dark:text-white">{mod.title}</h3>
                          <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">{mod.description}</p>

                          <div className="space-y-2 pt-1">
                            {mod.dueDate && (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
                                <Calendar className="w-3.5 h-3.5" />
                                <span>Due: {formatShortDate(mod.dueDate)}</span>
                              </div>
                            )}

                            {Array.isArray(mod.assignedRoles) && mod.assignedRoles.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {mod.assignedRoles.map((roleName) => (
                                  <span
                                    key={roleName}
                                    className="bg-[#262467]/10 dark:bg-indigo-950/60 text-[#262467] dark:text-indigo-200 border border-[#262467]/20 dark:border-indigo-700/50 text-[11px] px-2 py-0.5 rounded-md font-semibold"
                                  >
                                    {roleName}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          {canManageLms && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLmsModule(mod);
                                  setLmsForm({
                                    title: mod.title,
                                    description: mod.description,
                                    duration: mod.duration,
                                    dueDate: mod.dueDate ? String(mod.dueDate).slice(0, 10) : '',
                                    assignedRoles: Array.isArray(mod.assignedRoles) ? mod.assignedRoles : ['Candidate'],
                                  });
                                  setShowLmsModal(true);
                                }}
                                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-[#0b7d7c] dark:hover:text-teal-300 rounded-lg text-xs font-semibold flex items-center gap-1"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              {confirmDeleteLmsId === mod.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLmsModule(mod.id)}
                                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLmsId(mod.id)}
                                  aria-label={`Delete module ${mod.title}`}
                                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg text-xs font-semibold flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          )}

                          {!mod.completed && (
                            <button
                              type="button"
                              onClick={() => completeLearningModule(mod.id)}
                              className="w-full bg-[#0b7d7c] hover:bg-[#096463] text-white py-2.5 rounded-xl text-sm font-semibold shadow transition-all"
                            >
                              Complete Module
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== CANDIDATE PROFILE & CV TAB ==================== */}
            {currentTab === 'profile' && currentUser && (
              <CandidateProfileView
                currentUser={currentUser}
                publishedJobs={jobs.filter(j => j.status === 'Published')}
                onUpdateUser={(updated) => setCurrentUser(updated)}
                onApplyToJob={(job) => {
                  setSelectedJob(job);
                }}
                onSignOut={handleSignOut}
                appliedJobIds={new Set(visibleApplications.map(a => a.jobId))}
              />
            )}

            {/* ==================== SEPARATE ROLE MANAGEMENT TAB ==================== */}

            {currentTab === 'roles' && (
              <div className="space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                  <div>
                    <h2 className="text-2xl font-bold text-[#262467] dark:text-white">Role Management & Permissions</h2>
                    <p className="text-slate-600 dark:text-slate-300 text-sm">Create roles, edit permissions, and restrict/allow actions granularly.</p>
                  </div>
                  {hasPermission(currentUser, roles, 'manage_users') && (
                    <button
                      onClick={() => {
                        setEditingRole(null);
                        setRoleForm({ name: '', description: '', permissions: [] });
                        setShowRoleModal(true);
                      }}
                      className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow transition-all flex items-center space-x-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create New Role</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {roles.map(r => (
                    <div key={r.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="font-bold text-[#262467] dark:text-white text-lg">{r.name}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{r.description}</div>
                        </div>
                        {hasPermission(currentUser, roles, 'manage_users') && r.name !== 'SuperAdmin' && (
                          <div className="flex space-x-2">
                            <button
                              onClick={() => {
                                setEditingRole(r);
                                setRoleForm({ name: r.name, description: r.description, permissions: r.permissions || [] });
                                setShowRoleModal(true);
                              }}
                              className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0b7d7c] dark:hover:text-teal-400 rounded-xl shadow-sm"
                              title="Edit Role"
                              aria-label={`Edit role ${r.name}`}
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            {confirmDeleteRoleId === r.id ? (
                              <button
                                onClick={() => handleDeleteRole(r.id)}
                                className="px-2.5 py-1 bg-rose-600 text-white rounded-xl text-xs font-semibold"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                onClick={() => setConfirmDeleteRoleId(r.id)}
                                className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl shadow-sm"
                                title="Delete Role"
                                aria-label={`Delete role ${r.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Assigned Permissions:</div>
                        <div className="flex flex-wrap gap-1.5">
                          {r.permissions && r.permissions.length > 0 ? (
                            r.permissions.map((p: string) => (
                              <span key={p} className="bg-[#0b7d7c]/10 dark:bg-teal-900/40 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/20 dark:border-teal-700/50 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                                {p}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">No permissions assigned</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ==================== USER MANAGEMENT ==================== */}
            {currentTab === 'admin' && (() => {
              const userColumns: DataTableColumn<User>[] = [
                {
                  key: 'name',
                  label: 'Name',
                  sortable: true,
                  sortValue: (u) => u.name,
                  render: (u) => (
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {u.name}
                    </div>
                  ),
                },
                {
                  key: 'email',
                  label: 'Email',
                  sortable: true,
                  sortValue: (u) => u.email,
                  render: (u) => <span className="text-slate-600 dark:text-slate-300">{u.email}</span>,
                },
                {
                  key: 'role',
                  label: 'Role',
                  sortable: true,
                  sortValue: (u) => u.role,
                  render: (u) => (
                    <span className="bg-[#262467]/10 dark:bg-indigo-900/50 text-[#262467] dark:text-indigo-200 border border-[#262467]/20 dark:border-indigo-700/50 px-2.5 py-0.5 rounded text-xs font-semibold">
                      {u.role}
                    </span>
                  ),
                },
                {
                  key: 'department',
                  label: 'Department',
                  sortable: true,
                  sortValue: (u) => u.department,
                  render: (u) => <span className="text-slate-600 dark:text-slate-300">{u.department}</span>,
                },
                {
                  key: 'status',
                  label: 'Status',
                  sortable: true,
                  sortValue: (u) => (u.isBlocked ? 'Blocked' : 'Active'),
                  render: (u) =>
                    u.isBlocked ? (
                      <span className="text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center space-x-1">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Blocked</span>
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold inline-flex items-center space-x-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Active</span>
                      </span>
                    ),
                },
                {
                  key: 'actions',
                  label: 'Actions',
                  sortable: false,
                  align: 'left',
                  render: (u) => (
                    <div
                      className="inline-flex flex-nowrap items-center gap-2 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isSuperAdmin(u) ? (
                        <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg text-xs font-semibold">
                          Super Admin · Protected
                        </span>
                      ) : hasPermission(currentUser, roles, 'manage_users') ? (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleBlockUser(u.id);
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                              u.isBlocked
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {u.isBlocked ? 'Unblock' : 'Block'}
                          </button>
                          {confirmDeleteUserId === u.id ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteUser(u.id);
                              }}
                              className="bg-rose-600 text-white px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteUserId(u.id);
                              }}
                              className="bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap"
                            >
                              Delete
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </div>
                  ),
                },
              ];

              return (
                <div className="space-y-5">
                  <div className="flex flex-wrap justify-between items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-xl shadow-sm">
                    <div>
                      <h2 className="text-2xl font-bold text-[#262467] dark:text-white">User Management</h2>
                      <p className="text-slate-600 dark:text-slate-300 text-sm">Click any user row to view or update details, create staff accounts, block/unblock access, or delete users.</p>
                    </div>
                    {hasPermission(currentUser, roles, 'manage_users') && (
                      <button
                        onClick={() => {
                          setCreateUserError('');
                          setShowCreateUserModal(true);
                        }}
                        className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow transition-all inline-flex items-center space-x-2 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create User</span>
                      </button>
                    )}
                  </div>

                  <DataTable
                    rows={users}
                    columns={userColumns}
                    getRowKey={(u) => u.id}
                    getSearchText={(u) => `${u.name} ${u.email} ${u.role} ${u.department} ${u.isBlocked ? 'blocked' : 'active'}`}
                    onRowClick={(u) => {
                      setSelectedUserDetail(u);
                      setEditUserForm({ name: u.name, role: u.role, department: u.department });
                    }}
                    rowAriaLabel={(u) => `Manage user ${u.name}`}
                    defaultSortKey="name"
                    defaultSortDir="asc"
                    tableLabel="Users"
                    tableMinWidthClass="w-full"
                    emptyMessage="No users found."
                  />
                </div>
              );
            })()}

            {/* ==================== AI SETTINGS & API ==================== */}
            {currentTab === 'settings' && (
              <div className="space-y-6 w-full">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
                  <h2 className="text-2xl font-bold text-[#262467] dark:text-white">AI API & Custom Server Integration</h2>
                  <p className="text-slate-600 dark:text-slate-300 text-sm">Configure Gemini, Grok, OpenAI, or any Custom AI provider with your API key for lightning-fast assistant responses.</p>
                </div>

                <form onSubmit={saveAiSettings} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm w-full">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">Select AI Provider</label>
                      <select
                        value={aiConfig.provider}
                        onChange={e => {
                          const prov = e.target.value;
                          let mod = 'gemini-2.5-flash';
                          if (prov === 'OpenAI') mod = 'gpt-4o';
                          if (prov === 'Anthropic') mod = 'claude-3-5-sonnet';
                          if (prov === 'Grok') mod = 'grok-2';
                          if (prov === 'Custom') mod = 'custom-model';
                          setAiConfig({ ...aiConfig, provider: prov, model: mod });
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-medium"
                      >
                        <option value="Gemini">Google Gemini</option>
                        <option value="OpenAI">OpenAI ChatGPT</option>
                        <option value="Anthropic">Anthropic Claude</option>
                        <option value="Grok">xAI Grok</option>
                        <option value="Custom">Custom AI API Server / Other</option>
                        <option value="Local">Local Keyword Matcher (Offline)</option>
                      </select>
                    </div>

                    {aiConfig.provider === 'Custom' ? (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">Custom Provider Name</label>
                        <input
                          type="text"
                          value={aiConfig.customProviderName}
                          onChange={e => setAiConfig({ ...aiConfig, customProviderName: e.target.value })}
                          placeholder="e.g. DeepSeek, Mistral, Ollama"
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-medium"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">Model Name</label>
                        <input
                          type="text"
                          value={aiConfig.model}
                          onChange={e => setAiConfig({ ...aiConfig, model: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-medium"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {aiConfig.provider === 'Custom' && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">Model Name</label>
                        <input
                          type="text"
                          value={aiConfig.model}
                          onChange={e => setAiConfig({ ...aiConfig, model: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-medium"
                        />
                      </div>
                    )}
                    <div className={aiConfig.provider === 'Custom' ? '' : ''}>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">API Endpoint URL</label>
                      <input
                        type="text"
                        value={aiConfig.apiUrl}
                        onChange={e => setAiConfig({ ...aiConfig, apiUrl: e.target.value })}
                        placeholder="https://api.openai.com/v1/chat/completions"
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-medium"
                      />
                    </div>
                    <div className={aiConfig.provider === 'Custom' ? 'md:col-span-2' : ''}>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">API Key</label>
                      <div className="relative">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          value={aiConfig.apiKey}
                          onChange={e => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                          placeholder="Enter API key..."
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 pr-10 text-sm text-slate-900 dark:text-slate-100 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey(!showApiKey)}
                          aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                          className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Used instantly by the floating Ask assistant widget for ultra-fast replies.</p>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button type="submit" className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-6 py-2.5 rounded-xl text-sm font-semibold shadow">
                      Save AI API Settings
                    </button>
                  </div>
                </form>
              </div>
            )}

            {currentTab === 'ai-models' && currentUser && (
              <AiModelsView
                currentUser={currentUser}
                onToast={showToast}
                onNavigateToLogs={() => setActiveTab('ai-logs')}
              />
            )}

            {currentTab === 'ai-logs' && currentUser && (
              <AiLogsView
                currentUser={currentUser}
                onToast={showToast}
                canManageModels={hasPermission(currentUser, roles, 'ai_models')}
                onNavigateToModels={() => setActiveTab('ai-models')}
              />
            )}
          </div>
          </Suspense>
        </main>
      </div>

      {/* ==================== FLOATING MOVABLE "ASK" ASSISTANT WIDGET ==================== */}
      <div
        ref={chatContainerRef}
        style={chatPos ? { left: `${chatPos.x}px`, top: `${chatPos.y}px` } : undefined}
        className={`fixed z-50 ${chatPos ? '' : 'bottom-6 right-6'}`}
      >
        {!chatOpen ? (
          <button
            type="button"
            aria-label="Open Ask Assistant"
            data-ask-idle={askIdle ? 'true' : 'false'}
            onPointerEnter={clearAskIdle}
            onPointerLeave={scheduleAskIdle}
            onFocus={clearAskIdle}
            onPointerDown={(e) => {
              clearAskIdle();
              const el = chatContainerRef.current;
              if (!el) return;
              const rect = el.getBoundingClientRect();
              const startX = e.clientX;
              const startY = e.clientY;
              const origX = rect.left;
              const origY = rect.top;
              chatDraggedRef.current = false;

              const onMove = (moveEvent: PointerEvent) => {
                const dx = moveEvent.clientX - startX;
                const dy = moveEvent.clientY - startY;
                if (Math.hypot(dx, dy) >= 5) {
                  chatDraggedRef.current = true;
                  const maxX = Math.max(12, window.innerWidth - rect.width - 12);
                  const maxY = Math.max(12, window.innerHeight - rect.height - 12);
                  setChatPos({
                    x: Math.min(maxX, Math.max(12, origX + dx)),
                    y: Math.min(maxY, Math.max(12, origY + dy)),
                  });
                }
              };

              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                scheduleAskIdle();
              };

              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            onClick={() => {
              clearAskIdle();
              if (chatDraggedRef.current) {
                chatDraggedRef.current = false;
                return;
              }
              if (chatPos) {
                const panelWidth = Math.min(384, window.innerWidth - 24);
                const panelHeight = 450;
                setChatPos({
                  x: Math.min(Math.max(12, chatPos.x), Math.max(12, window.innerWidth - panelWidth - 12)),
                  y: Math.min(Math.max(12, chatPos.y), Math.max(12, window.innerHeight - panelHeight - 12)),
                });
              }
              setChatOpen(true);
            }}
            className={`bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-3 rounded-full shadow-2xl border border-white/20 flex items-center space-x-2 cursor-grab active:cursor-grabbing select-none transition-all duration-500 ${
              askIdle ? 'opacity-30 hover:opacity-100 focus:opacity-100' : 'opacity-100'
            }`}
            title="Click to open Ask assistant or drag to move"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="text-sm font-bold pr-0.5">Ask</span>
          </button>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-80 sm:w-96 flex flex-col h-[450px] overflow-hidden">
            <div
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                const el = chatContainerRef.current;
                if (!el) return;
                const rect = el.getBoundingClientRect();
                const startX = e.clientX;
                const startY = e.clientY;
                const origX = rect.left;
                const origY = rect.top;

                const onMove = (moveEvent: PointerEvent) => {
                  const dx = moveEvent.clientX - startX;
                  const dy = moveEvent.clientY - startY;
                  const maxX = Math.max(12, window.innerWidth - rect.width - 12);
                  const maxY = Math.max(12, window.innerHeight - rect.height - 12);
                  setChatPos({
                    x: Math.min(maxX, Math.max(12, origX + dx)),
                    y: Math.min(maxY, Math.max(12, origY + dy)),
                  });
                };

                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };

                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              className="bg-[#262467] text-white px-4 py-3 flex justify-between items-center cursor-grab active:cursor-grabbing select-none"
            >
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-teal-300" />
                <span className="font-bold text-sm">Ask · Faysal Talent Assistant</span>
              </div>
              <button
                type="button"
                aria-label="Close Ask"
                onClick={() => setChatOpen(false)}
                className="text-slate-200 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5">
              {[
                'What is my status?',
                'What jobs match my CV?',
                'How do I take the quiz?',
                'How do interviews and offers work?'
              ].map((faq, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => void submitChatMessage(faq)}
                  className="bg-white dark:bg-slate-900 hover:bg-[#0b7d7c]/10 dark:hover:bg-teal-900/40 disabled:opacity-50 text-[#0b7d7c] dark:text-teal-300 border border-[#0b7d7c]/25 dark:border-teal-700/60 px-2 py-1 rounded-lg text-[11px] font-medium transition shadow-xs cursor-pointer"
                >
                  {faq}
                </button>
              ))}
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-slate-950 text-xs">

              {chatMessages.map((m, i) => (
                <div key={i} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3 rounded-2xl whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'bg-[#0b7d7c] text-white rounded-br-none'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-sm rounded-bl-none'
                  }`}>
                    {m.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                      part.startsWith('**') && part.endsWith('**') ? (
                        <strong key={idx}>{part.slice(2, -2)}</strong>
                      ) : (
                        <React.Fragment key={idx}>{part}</React.Fragment>
                      )
                    )}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div
                    role="status"
                    aria-label="Assistant is typing"
                    data-testid="ask-typing-indicator"
                    className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm rounded-bl-none flex items-center space-x-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#0b7d7c] dark:bg-teal-400 animate-bounce [animation-delay:0ms]" />
                    <span className="w-2 h-2 rounded-full bg-[#0b7d7c] dark:bg-teal-400 animate-bounce [animation-delay:150ms]" />
                    <span className="w-2 h-2 rounded-full bg-[#0b7d7c] dark:bg-teal-400 animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={sendChatMessage} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 flex space-x-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Ask anything..."
                className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0b7d7c]"
              />
              <button type="submit" disabled={chatLoading} aria-label="Send question" className="bg-[#0b7d7c] hover:bg-[#096463] text-white p-2 rounded-xl">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* ==================== ROLE EDIT / CREATE MODAL ==================== */}
      {showRoleModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveRole} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">{editingRole ? 'Edit Role & Permissions' : 'Create New Role'}</h3>
            
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Role Name</label>
              <input
                type="text"
                required
                value={roleForm.name}
                onChange={e => setRoleForm({ ...roleForm, name: e.target.value })}
                placeholder="e.g. Senior Recruiter"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Description</label>
              <input
                type="text"
                value={roleForm.description}
                onChange={e => setRoleForm({ ...roleForm, description: e.target.value })}
                placeholder="Brief description of responsibilities"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">Granular Permissions (Allow / Restrict)</label>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                {[
                  { id: 'manage_jobs', label: 'Manage Jobs (Create/Edit)' },
                  { id: 'review_applications', label: 'Review Applications & Funnel' },
                  { id: 'issue_offers', label: 'Issue Offer Letters (HR)' },
                  { id: 'manage_users', label: 'Manage Users (Admin)' },
                  { id: 'manage_quizzes', label: 'Manage & Upload Quizzes' },
                  { id: 'manage_lms', label: 'Manage LMS Modules & Assign Roles' },
                  { id: 'ai_settings', label: 'Configure AI Settings & Keys' },
                  { id: 'ai_models', label: 'AI Models Page (Per-Feature)' },
                  { id: 'ai_logs', label: 'Model Logs Page (Token Usage)' },
                  { id: 'override_ats', label: 'Admin Override ATS Scores' }
                ].map(perm => (
                  <label key={perm.id} className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roleForm.permissions.includes(perm.id)}
                      onChange={e => {
                        if (e.target.checked) {
                          setRoleForm({ ...roleForm, permissions: [...roleForm.permissions, perm.id] });
                        } else {
                          setRoleForm({ ...roleForm, permissions: roleForm.permissions.filter(p => p !== perm.id) });
                        }
                      }}
                      className="text-[#0b7d7c] rounded"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-6 py-2 rounded-xl text-sm font-semibold shadow"
              >
                Save Role
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== ADMIN ATS SCORE OVERRIDE MODAL ==================== */}
      {showOverrideModal && overrideApp && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleOverrideScore} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="w-6 h-6" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Admin Override ATS Score</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Override CV ATS scoring for <strong>{overrideApp.candidateName}</strong> (Current Score: {overrideApp.aiScore}%).
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">New Overridden ATS Score (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                required
                value={overrideScoreVal}
                onChange={e => setOverrideScoreVal(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Override Justification / Reason</label>
              <textarea
                rows={3}
                required
                value={overrideReason}
                onChange={e => setOverrideReason(e.target.value)}
                placeholder="e.g. Manual verification of candidate portfolio and external recommendations."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-amber-600 hover:bg-amber-500 text-white px-6 py-2 rounded-xl text-sm font-semibold shadow"
              >
                Apply Override
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CREATE USER MODAL ==================== */}
      {showCreateUserModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateUser} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Create New User</h3>
              <button
                type="button"
                aria-label="Close Create User Modal"
                onClick={() => setShowCreateUserModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createUserError && (
              <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 p-3 rounded-xl text-xs font-semibold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4" />
                <span>{createUserError}</span>
              </div>
            )}

            <div>
              <label htmlFor="new-user-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Full Name</label>
              <input
                id="new-user-name"
                type="text"
                required
                value={newUserForm.name}
                onChange={e => setNewUserForm({ ...newUserForm, name: e.target.value })}
                placeholder="Enter full name"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="new-user-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Email</label>
              <input
                id="new-user-email"
                type="email"
                required
                value={newUserForm.email}
                onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })}
                placeholder="Enter the email"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="new-user-password" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Password</label>
              <div className="relative">
                <input
                  id="new-user-password"
                  type={showNewUserPassword ? 'text' : 'password'}
                  required
                  value={newUserForm.password}
                  onChange={e => setNewUserForm({ ...newUserForm, password: e.target.value })}
                  placeholder="Enter the password"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 pr-10 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  aria-label={showNewUserPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowNewUserPassword(!showNewUserPassword)}
                  className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showNewUserPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="new-user-role" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Assign Role</label>
              <select
                id="new-user-role"
                value={newUserForm.role}
                onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {roles
                  .filter(r => r.name !== 'SuperAdmin')
                  .map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-user-dept" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Department</label>
              <input
                id="new-user-dept"
                type="text"
                required
                value={newUserForm.department}
                onChange={e => setNewUserForm({ ...newUserForm, department: e.target.value })}
                placeholder="e.g. Engineering, HR, Talent Acquisition"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateUserModal(false)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-6 py-2 rounded-xl text-sm font-semibold shadow"
              >
                Create User
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== OTHER MODALS ==================== */}
      {selectedJob && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-slate-900">Apply for {selectedJob.title}</h3>
            <p className="text-sm text-slate-600">
              Choose your CV application pathway for instant ATS screening (Minimum required score: {selectedJob.minAiScore}%).
            </p>

            {applyError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-medium flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{applyError}</span>
              </div>
            )}

            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 uppercase">Application Pathway</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setApplyMethod('profile')}
                  className={`p-3 rounded-xl border text-xs font-semibold text-left transition ${
                    applyMethod === 'profile'
                      ? 'bg-[#0b7d7c]/10 border-[#0b7d7c] text-[#262467] shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold mb-0.5">
                    <FileText className="w-4 h-4 text-[#0b7d7c]" />
                    <span>Saved Profile CV</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-500 truncate block">
                    {currentUser?.cvFileName || 'Use CV from your Profile'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setApplyMethod('new')}
                  className={`p-3 rounded-xl border text-xs font-semibold text-left transition ${
                    applyMethod === 'new'
                      ? 'bg-[#0b7d7c]/10 border-[#0b7d7c] text-[#262467] shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold mb-0.5">
                    <Upload className="w-4 h-4 text-[#0b7d7c]" />
                    <span>Upload New CV</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-500 truncate block">
                    Upload a different file for this job
                  </span>
                </button>
              </div>
            </div>

            {applyMethod === 'profile' ? (
              <div className="bg-[#0b7d7c]/5 border border-[#0b7d7c]/25 rounded-xl p-4 text-xs space-y-2">
                <div className="font-bold text-[#262467] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Applying with your Profile CV</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {currentUser?.cvFileName
                    ? `Using "${currentUser.cvFileName}" stored in your profile. Our AI will instantly evaluate your profile against this job.`
                    : 'You have not uploaded a CV to your profile yet. Switch to "Upload New CV" or visit your Profile tab to upload one.'}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label htmlFor="cv-file-upload" className="block text-xs font-bold text-slate-700 uppercase">
                    Upload CV (PDF, DOC, DOCX)
                  </label>
                  <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 bg-slate-50 hover:border-[#0b7d7c] transition-colors">
                    <input
                      id="cv-file-upload"
                      type="file"
                      accept=".pdf,.doc,.docx,.txt"
                      onChange={handleCvFileChange}
                      className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0b7d7c]/10 file:text-[#0b7d7c] hover:file:bg-[#0b7d7c]/20 cursor-pointer"
                    />
                    {cvFile ? (
                      <div className="mt-2.5 flex items-center justify-between bg-white border border-[#0b7d7c]/30 rounded-lg px-3 py-2 text-xs">
                        <div className="flex items-center space-x-2 text-[#262467] font-medium">
                          <FileText className="w-4 h-4 text-[#0b7d7c]" />
                          <span>{cvFile.name}</span>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove uploaded CV"
                          onClick={() => setCvFile(null)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-1.5">Supported formats: .pdf, .doc, .docx, .txt</p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="apply-resume-notes" className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Additional Notes or Pasted CV Summary (Optional)
                  </label>
                  <textarea
                    id="apply-resume-notes"
                    rows={3}
                    value={applyResumeText}
                    onChange={e => {
                      setApplyResumeText(e.target.value);
                      if (applyError) setApplyError('');
                    }}
                    placeholder="Optionally paste key skills, summary, or cover note..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-950"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedJob(null);
                  setCvFile(null);
                  setApplyResumeText('');
                  setApplyError('');
                }}
                className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isApplying}
                onClick={() => {
                  if (applyMethod === 'profile') {
                    handleApplyWithProfileCv();
                  } else {
                    handleApply();
                  }
                }}
                className="bg-[#0b7d7c] hover:bg-[#096463] disabled:opacity-60 text-white px-6 py-2 rounded-xl text-sm font-semibold flex items-center space-x-2"
              >
                <Upload className="w-4 h-4" />
                <span>{isApplying ? 'Evaluating CV...' : 'Submit Application'}</span>
              </button>
            </div>
          </div>
        </div>
      )}


      {activeQuizApp && (() => {
        const matchedJob = jobs.find(j => j.id === activeQuizApp.jobId);
        const matchedQuiz = findQuizForJob(matchedJob, quizzes);
        if (!matchedQuiz) {
          return (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                <h3 className="text-xl font-bold text-[#262467]">No Quiz Assigned</h3>
                <p className="text-sm text-slate-600">
                  No online quiz is assigned to this job opening. You can proceed directly to Step 6: Video Submission.
                </p>
                <div className="flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setActiveQuizApp(null)}
                    className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const appTarget = activeQuizApp;
                      setActiveQuizApp(null);
                      setVideoModalMode('record');
                      setActiveVideoApp(appTarget);
                    }}
                    className="bg-[#262467] text-white px-4 py-2 rounded-xl text-sm font-semibold"
                  >
                    Record Live Video
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const appTarget = activeQuizApp;
                      setActiveQuizApp(null);
                      setVideoModalMode('upload');
                      setActiveVideoApp(appTarget);
                    }}
                    className="bg-[#0b7d7c] text-white px-4 py-2 rounded-xl text-sm font-semibold"
                  >
                    Upload Video
                  </button>
                </div>
              </div>
            </div>
          );
        }
        const quizQuestions = shuffledQuizData?.questions || matchedQuiz.questions || [];
        const currentQ = quizQuestions[currentQuizQuestionIndex] || quizQuestions[0];
        const totalQ = quizQuestions.length;
        const passingMark = matchedQuiz.passingScore ?? 70;
        const answeredCount = Object.values(quizAnswers).filter((v) =>
          Array.isArray(v) ? v.length > 0 : v !== undefined
        ).length;

        const toggleMultiAnswer = (qIdx: number, optIdx: number) => {
          setQuizAnswers((prev) => {
            const existing = Array.isArray(prev[qIdx]) ? (prev[qIdx] as number[]) : [];
            const next = existing.includes(optIdx)
              ? existing.filter((i) => i !== optIdx)
              : [...existing, optIdx];
            return { ...prev, [qIdx]: next };
          });
        };

        return (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              {/* Quiz Header & Timer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{matchedQuiz.title}</h3>
                  <p className="text-xs text-slate-500">
                    Online assessment test (Passing mark: {passingMark}%)
                  </p>
                </div>
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>
                    {shuffledQuizData?.noLimit ? 'No Time Limit' : `Time Left: ${formatQuizTime(quizTimeRemaining)}`}
                  </span>
                </div>
              </div>

              {matchedQuiz.instructions && (
                <div className="bg-[#0b7d7c]/10 border border-[#0b7d7c]/25 text-[#262467] px-3.5 py-2.5 rounded-xl text-xs leading-relaxed">
                  <strong>Instructions:</strong> {matchedQuiz.instructions}
                </div>
              )}

              {/* Question Navigator Container */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">Question Navigator</div>
                <div className="flex flex-wrap gap-2">
                  {quizQuestions.map((_: any, idx: number) => {
                    const val = quizAnswers[idx];
                    const isAnswered = Array.isArray(val) ? val.length > 0 : val !== undefined;
                    const isCurrent = currentQuizQuestionIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCurrentQuizQuestionIndex(idx)}
                        className={`w-9 h-9 rounded-xl text-xs font-bold transition flex items-center justify-center ${
                          isCurrent
                            ? 'bg-[#262467] text-white shadow-md ring-2 ring-[#0b7d7c]/40'
                            : isAnswered
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold'
                            : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Question Card */}
              {currentQ && (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0b7d7c] uppercase">
                    <span>Question {currentQuizQuestionIndex + 1} of {totalQ}</span>
                    <span className="text-slate-500 font-medium normal-case">
                      {currentQ.type === 'MultipleChoice'
                        ? 'Multiple answers allowed'
                        : currentQ.type === 'TrueFalse'
                        ? 'True / False'
                        : 'Single choice'}{' '}
                      · {currentQ.marks || 1} mark{(currentQ.marks || 1) > 1 ? 's' : ''}
                    </span>
                  </div>

                  <p className="text-base font-bold text-slate-900 leading-snug">{currentQ.text}</p>

                  <div className="space-y-2 pt-2">
                    {currentQ.options.map((opt: string, oIdx: number) => {
                      const isMulti = currentQ.type === 'MultipleChoice';
                      const isChecked = isMulti
                        ? Array.isArray(quizAnswers[currentQuizQuestionIndex]) &&
                          (quizAnswers[currentQuizQuestionIndex] as number[]).includes(oIdx)
                        : quizAnswers[currentQuizQuestionIndex] === oIdx;
                      return (
                        <label
                          key={oIdx}
                          className={`flex items-center space-x-3 p-3.5 rounded-xl border cursor-pointer transition ${
                            isChecked
                              ? 'bg-[#0b7d7c]/10 border-[#0b7d7c] text-[#262467] font-semibold'
                              : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800'
                          }`}
                        >
                          <input
                            type={isMulti ? 'checkbox' : 'radio'}
                            name={`q_${currentQuizQuestionIndex}`}
                            checked={isChecked}
                            onChange={() =>
                              isMulti
                                ? toggleMultiAnswer(currentQuizQuestionIndex, oIdx)
                                : setQuizAnswers({ ...quizAnswers, [currentQuizQuestionIndex]: oIdx })
                            }
                            className="text-[#0b7d7c] w-4 h-4"
                          />
                          <span className="text-sm">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Navigation & Submit Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentQuizQuestionIndex === 0}
                    onClick={() => setCurrentQuizQuestionIndex(prev => Math.max(0, prev - 1))}
                    className="bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentQuizQuestionIndex === totalQ - 1}
                    onClick={() => setCurrentQuizQuestionIndex(prev => Math.min(totalQ - 1, prev + 1))}
                    className="bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Next
                  </button>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setActiveQuizApp(null)}
                    className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const result = calculateDetailedQuizScore(quizQuestions, quizAnswers, passingMark);
                      submitQuiz(activeQuizApp, result.passed, result.score, passingMark);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-xl text-xs font-semibold shadow"
                  >
                    Submit Answers ({answeredCount}/{totalQ} answered)
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {activeVideoApp && (
        <Suspense fallback={null}>
          <VideoSubmissionModal
            app={activeVideoApp}
            jobTitle={jobs.find((j) => j.id === activeVideoApp.jobId)?.title}
            initialMode={videoModalMode}
            onClose={() => setActiveVideoApp(null)}
            onSubmit={(payload) => submitVideo(activeVideoApp, payload)}
          />
        </Suspense>
      )}

      {scheduleModalTarget && (
        <InterviewScheduleModal
          app={scheduleModalTarget.app}
          stage={scheduleModalTarget.stage}
          currentUser={currentUser}
          onClose={() => setScheduleModalTarget(null)}
          onSubmit={async (payload) => {
            const action = payload.isUpdate
              ? 'update_interview'
              : scheduleModalTarget.stage === 'TA'
              ? 'schedule_ta_interview'
              : 'schedule_hiring_interview';
            await performWorkflowAction(scheduleModalTarget.app.id, action, {
              stage: scheduleModalTarget.stage,
              ...payload,
            });
            setScheduleModalTarget(null);
          }}
        />
      )}

      {negotiateModalTarget && (
        <InterviewNegotiateModal
          app={negotiateModalTarget.app}
          stage={negotiateModalTarget.stage}
          onClose={() => setNegotiateModalTarget(null)}
          onSubmit={async (payload) => {
            await performWorkflowAction(negotiateModalTarget.app.id, 'respond_interview', {
              stage: negotiateModalTarget.stage,
              response: 'negotiate',
              ...payload,
            });
            setNegotiateModalTarget(null);
          }}
        />
      )}

      {feedbackModalTarget && (
        <InterviewFeedbackModal
          app={feedbackModalTarget.app}
          stage={feedbackModalTarget.stage}
          onClose={() => setFeedbackModalTarget(null)}
          onSubmit={async (payload) => {
            await performWorkflowAction(
              feedbackModalTarget.app.id,
              feedbackModalTarget.stage === 'TA' ? 'complete_ta_interview' : 'complete_hiring_interview',
              feedbackModalTarget.stage === 'TA'
                ? { rating: payload.rating, recommended: payload.approved, feedback: payload.feedback }
                : { rating: payload.rating, approved: payload.approved, feedback: payload.feedback }
            );
            setFeedbackModalTarget(null);
          }}
        />
      )}

      {offerComposerApp && (
        <OfferLetterComposerModal
          app={offerComposerApp}
          job={jobs.find(j => j.id === offerComposerApp.jobId)}
          currentUser={currentUser}
          onClose={() => setOfferComposerApp(null)}
          onIssue={async (payload) => {
            await performWorkflowAction(offerComposerApp.id, 'issue_offer', payload);
            setOfferComposerApp(null);
          }}
        />
      )}

      {offerViewerApp && (
        <OfferLetterViewerModal
          app={offerViewerApp}
          isCandidate={currentUser.role === 'Candidate'}
          canReviseOffer={hasPermission(currentUser, roles, 'issue_offers')}
          onReviseOffer={() => setOfferComposerApp(offerViewerApp)}
          onClose={() => setOfferViewerApp(null)}
          onRespond={async (payload) => {
            const updated = await performWorkflowAction(offerViewerApp.id, 'respond_offer', payload, {
              throwOnError: true,
            });
            if (updated) {
              setOfferViewerApp(null);
            }
          }}
        />
      )}

      {showAlertsModal && (
        <div
          data-testid="topbar-notifications-popover"
          className="fixed top-20 right-5 z-50 w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center space-x-2">
              <Bell className="w-4 h-4 text-[#0b7d7c] dark:text-teal-400" />
              <h3 className="text-sm font-bold text-[#262467] dark:text-white">Notifications</h3>
              {unreadNotificationCount > 0 && (
                <span className="bg-[#0b7d7c]/10 dark:bg-teal-900/40 text-[#0b7d7c] dark:text-teal-300 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums">
                  {unreadNotificationCount} unread
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => markNotificationAsRead()}
                  className="text-[11px] font-semibold text-[#0b7d7c] dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications preview"
                onClick={() => setShowAlertsModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            {notifications.length === 0 ? (
              <div className="text-center py-6 text-slate-500 dark:text-slate-400 text-xs">
                No notifications right now. Updates will appear here as workflow events occur.
              </div>
            ) : (
              notifications.slice(0, 4).map((n) => {
                const targetInfo = resolveNotificationTarget(n, {
                  applications: visibleApplications,
                  jobs,
                });
                return (
                  <div
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    data-testid="notification-popover-item"
                    onClick={() => handleNotificationClick(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNotificationClick(n);
                      }
                    }}
                    className={`p-3 rounded-xl border text-xs space-y-1 transition cursor-pointer hover:border-[#0b7d7c] dark:hover:border-teal-500 hover:shadow-xs ${
                      n.type === 'rejected'
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                        : n.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                    } ${n.read ? 'opacity-75' : 'ring-1 ring-[#0b7d7c]/20'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold flex items-center space-x-1.5 min-w-0">
                        {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#0b7d7c] dark:bg-teal-400 shrink-0" />}
                        <span className="truncate">{n.title}</span>
                      </span>
                      <span className="text-[10px] opacity-75 tabular-nums shrink-0">
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug opacity-90 line-clamp-2">{n.message}</p>
                    <div className="flex items-center justify-between gap-2.5 pt-0.5">
                      <span className="text-[10px] font-semibold text-[#0b7d7c] dark:text-teal-400 inline-flex items-center gap-0.5">
                        <span>{targetInfo.label}</span>
                        <ChevronRight className="w-3 h-3" />
                      </span>
                      <div className="flex items-center gap-2.5">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              markNotificationAsRead(n.id);
                            }}
                            className="text-[10px] font-semibold text-[#0b7d7c] dark:text-teal-400 hover:underline"
                          >
                            Mark as read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(n.id);
                          }}
                          className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {notifications.length > 0 ? (
              <button
                type="button"
                onClick={clearAllNotifications}
                className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                Delete all
              </button>
            ) : (
              <span />
            )}
            <a
              href={notificationsNewTabHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShowAlertsModal(false)}
              className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1"
            >
              <span>Show all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* ==================== ADD / EDIT LMS MODULE MODAL ==================== */}
      {showLmsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLmsModule}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-xl font-bold text-[#262467] dark:text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
                <span>{editingLmsModule ? 'Edit LMS Module' : 'Add New LMS Module'}</span>
              </h3>
              <button
                type="button"
                aria-label="Close LMS modal"
                onClick={() => setShowLmsModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="lms-title" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Module Title *
              </label>
              <input
                id="lms-title"
                type="text"
                required
                value={lmsForm.title}
                onChange={(e) => setLmsForm({ ...lmsForm, title: e.target.value })}
                placeholder="e.g. Islamic Banking & Shariah Compliance"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="lms-desc" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Description *
              </label>
              <textarea
                id="lms-desc"
                rows={3}
                required
                value={lmsForm.description}
                onChange={(e) => setLmsForm({ ...lmsForm, description: e.target.value })}
                placeholder="Describe the module learning outcomes and requirements..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="lms-duration" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Duration *
                </label>
                <input
                  id="lms-duration"
                  type="text"
                  required
                  value={lmsForm.duration}
                  onChange={(e) => setLmsForm({ ...lmsForm, duration: e.target.value })}
                  placeholder="e.g. 20 mins"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="lms-due-date" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Completion Due Date
                </label>
                <input
                  id="lms-due-date"
                  type="date"
                  value={lmsForm.dueDate}
                  onChange={(e) => setLmsForm({ ...lmsForm, dueDate: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <div className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                Assign Module to Roles
              </div>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                {roles.map((r) => (
                  <label key={r.id} className="flex items-center space-x-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lmsForm.assignedRoles.includes(r.name)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setLmsForm({ ...lmsForm, assignedRoles: [...lmsForm.assignedRoles, r.name] });
                        } else {
                          setLmsForm({
                            ...lmsForm,
                            assignedRoles: lmsForm.assignedRoles.filter((roleName) => roleName !== r.name),
                          });
                        }
                      }}
                      className="text-[#0b7d7c] rounded"
                    />
                    <span>{r.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLmsModal(false)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={lmsSaving}
                className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-6 py-2 rounded-xl text-sm font-semibold shadow disabled:opacity-60"
              >
                {lmsSaving ? 'Saving...' : editingLmsModule ? 'Update Module' : 'Create Module'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

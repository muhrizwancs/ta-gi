import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileCheck2,
  Globe,
  GraduationCap,
  Handshake,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  ShieldCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { Job } from '../types';
import { inferWorkMode } from '../utils/workflow';
import { FaysalLogo } from './FaysalLogo';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ThemeMode } from '../utils/theme';

interface LandingPageProps {
  jobs: Job[];
  onLogin: (email: string, password: string, rememberMe: boolean) => Promise<boolean>;
  onRegister: (name: string, email: string, password: string, rememberMe: boolean) => Promise<boolean>;
  authError: string;
  setAuthError: (msg: string) => void;
  authSuccess: string;
  setAuthSuccess: (msg: string) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  initialRememberedEmail?: string;
}

const HIRING_PHASES = [
  {
    phase: 'Phase 01 · Steps 1–5',
    title: 'Discovery, ATS Screening & Skill Assessment',
    summary:
      'Candidates explore open banking & engineering roles, submit CVs, receive automated ATS evaluation with skill matching, and complete timed shuffled quizzes.',
    steps: [
      '01 · Job Opening Published (Onsite, Hybrid, or Remote)',
      '02 · Candidate Registration & Profile Setup',
      '03 · CV Upload (PDF/DOCX) & Existing CV Reuse',
      '04 · AI Resume Evaluation & TA Override Controls',
      '05 · Timed Online Assessment Quiz with Question Navigation',
    ],
  },
  {
    phase: 'Phase 02 · Steps 6–9',
    title: 'Video Screening & Panel Interviews',
    summary:
      'Shortlisted candidates record or upload video introductions for Talent Acquisition review, then schedule Onsite office or Online meeting interviews.',
    steps: [
      '06 · Video Interview Recording or Upload Submission',
      '07 · TA Video Review with Web Playback & Download',
      '08 · TA Screening Interview (Onsite or Online Link)',
      '09 · Hiring Department Technical & Panel Interview',
    ],
  },
  {
    phase: 'Phase 03 · Steps 10–13',
    title: 'Offer Letter, Negotiation & Onboarding',
    summary:
      'Approved finalists unlock Pre-Onboarding Learning Modules, review formal Offer Letters, negotiate terms if needed, and complete digital onboarding.',
    steps: [
      '10 · Final Approval & Handover to HR',
      '11 · LMS Pre-Onboarding Learning Modules',
      '12 · Offer Letter Issuance & Counter-Offer Negotiation',
      '13 · Digital Acceptance & Employee Onboarding',
    ],
  },
];

const PLATFORM_CAPABILITIES = [
  {
    icon: FileCheck2,
    title: 'AI ATS & Career Profile',
    description:
      'Save a master CV in Candidate Profile, compare suitability scores across active roles, and apply in one click or submit tailored resumes.',
  },
  {
    icon: ClipboardCheck,
    title: 'Shuffled Quiz Engine',
    description:
      'Import assessments via CSV, PDF extraction, or manual entry with live countdown timers, question navigator pills, and per-candidate option shuffling.',
  },
  {
    icon: Video,
    title: 'Video Screening Studio',
    description:
      'Record camera/mic answers directly in-browser or upload pre-recorded clips; HR & reviewers watch inline or download for offline review.',
  },
  {
    icon: MapPin,
    title: 'Onsite & Online Interviews',
    description:
      'Schedule interviews with explicit Onsite office locations or Online Zoom/Teams meeting links, plus two-way candidate reschedule requests.',
  },
  {
    icon: Handshake,
    title: 'Offer Letters & Negotiation',
    description:
      'Generate formal offer letters with salary, start date, and terms—candidates can accept, decline, or propose a counter-offer directly to HR.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Based Access & Ask Assistant',
    description:
      'Dedicated permissions for Super Admin, Talent Acquisition, Management, Hiring Departments, HR, and Candidates with a movable Ask helper.',
  },
];

const LANDING_FAQS = [
  {
    q: 'How does Faysal Bank evaluate my application after I upload my CV?',
    a: 'As soon as you apply, our ATS analyzes your uploaded CV or profile summary against the role skills and minimum threshold. Qualified candidates advance automatically to the assigned assessment quiz or video stage.',
  },
  {
    q: 'Can I reuse my saved profile CV when applying to multiple openings?',
    a: 'Yes. Upload your primary CV once inside Candidate Profile to receive role fit recommendations, then reuse your saved CV or upload a tailored document per application.',
  },
  {
    q: 'How are online assessments and interviews conducted?',
    a: 'Quizzes include clear timers and numbered question navigation. Interviews clearly specify whether the panel is Onsite (office address) or Online (clickable meeting link).',
  },
  {
    q: 'What happens if I want to discuss compensation on my offer letter?',
    a: 'At Step 12, candidates can either Accept Offer, Decline, or submit a Counter-Offer Negotiation specifying expected compensation and notes for HR to review and issue a revised letter.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  jobs,
  onLogin,
  onRegister,
  authError,
  setAuthError,
  authSuccess,
  setAuthSuccess,
  themeMode,
  onChangeTheme,
  initialRememberedEmail = '',
}) => {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(initialRememberedEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'All' | 'Onsite' | 'Hybrid' | 'Remote'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const publishedJobs = useMemo(() => {
    const active = jobs.filter((j) => j.status === 'Published');
    return active.filter((job) => {
      const mode = inferWorkMode(job);
      const matchesMode = roleFilter === 'All' || mode === roleFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        job.title.toLowerCase().includes(q) ||
        job.department.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q);
      return matchesMode && matchesQuery;
    });
  }, [jobs, roleFilter, searchQuery]);

  const openAuthModal = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setAuthError('');
    setAuthSuccess('');
    setShowPassword(false);
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (authMode === 'login') {
        await onLogin(email, password, rememberMe);
      } else {
        const ok = await onRegister(name, email, password, rememberMe);
        if (ok) {
          setName('');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1440px] min-h-[76px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Brand */}
          <a href="#overview" className="flex shrink-0 items-center gap-3.5 whitespace-nowrap">
            <FaysalLogo variant="auto" size="lg" />
            <span className="hidden h-6 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" />
            <span className="hidden text-sm font-bold tracking-tight text-[#262467] dark:text-slate-100 sm:inline">
              Talent Acquisition
            </span>
          </a>

          {/* Zone 2: Single-line navigation links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#overview" className="whitespace-nowrap transition hover:text-[#0b7d7c] dark:hover:text-teal-300">
              Overview
            </a>
            <a href="#open-roles" className="whitespace-nowrap transition hover:text-[#0b7d7c] dark:hover:text-teal-300">
              Open Roles
            </a>
            <a href="#hiring-flow" className="whitespace-nowrap transition hover:text-[#0b7d7c] dark:hover:text-teal-300">
              Hiring Process
            </a>
            <a href="#capabilities" className="whitespace-nowrap transition hover:text-[#0b7d7c] dark:hover:text-teal-300">
              Capabilities
            </a>
            <a href="#faq" className="whitespace-nowrap transition hover:text-[#0b7d7c] dark:hover:text-teal-300">
              FAQ
            </a>
          </nav>

          {/* Zone 3: Theme Switcher + Primary CTA */}
          <div className="flex shrink-0 items-center gap-3">
            <ThemeSwitcher themeMode={themeMode} onChangeTheme={onChangeTheme} />
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#262467] dark:bg-[#0b7d7c] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1b194d] dark:hover:bg-[#096463] focus:outline-none focus:ring-2 focus:ring-[#0b7d7c] focus:ring-offset-2"
            >
              <Lock className="h-4 w-4 text-[#5eead4]" />
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="overview"
        className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(11,125,124,0.10),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(38,36,103,0.08),_transparent_55%)]"
        />
        <div className="relative mx-auto grid w-full max-w-[1440px] items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-14">
          <div className="space-y-6 lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0b7d7c] dark:text-teal-400">
              Faysal Bank Islamic Banking &amp; Technology Careers
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight text-[#262467] dark:text-white sm:text-5xl lg:leading-[1.1]">
              End-to-End Talent Acquisition &amp; Digital Hiring Portal
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              One unified hiring workspace connecting candidates, Talent Acquisition, Hiring
              Departments, Management, and HR—from automated CV screening and online skill quizzes
              to video reviews, Onsite or Online interviews, and digital offer negotiation.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#open-roles"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#0b7d7c] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#096463]"
              >
                Explore Open Roles ({publishedJobs.length})
                <ArrowRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#262467]/20 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-3 text-sm font-semibold text-[#262467] dark:text-slate-100 transition hover:border-[#262467]/40 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <UserPlus className="h-4 w-4 text-[#0b7d7c] dark:text-teal-400" />
                Create Candidate Account
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 underline-offset-4 transition hover:text-[#262467] dark:hover:text-teal-300 hover:underline"
              >
                Sign In
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 dark:border-slate-800 pt-5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>13-Stage Auditable Pipeline</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span>Onsite, Hybrid &amp; Remote Roles</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span>Live Ask Talent Assistant</span>
            </div>
          </div>

          {/* Framed Interactive Platform Architecture Card */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#262467] p-6 text-white shadow-xl">
              <div className="flex items-center justify-between border-b border-white/15 pb-4">
                <FaysalLogo variant="whiteboard" size="md" />
                <span className="font-mono text-xs text-teal-200">HIRING PORTAL v2.5</span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/10 p-3.5">
                  <div className="font-mono text-2xl font-bold tabular-nums text-white">
                    {jobs.filter((j) => j.status === 'Published').length}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-200">Published Openings</div>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <div className="font-mono text-2xl font-bold tabular-nums text-teal-300">13</div>
                  <div className="mt-0.5 text-xs text-slate-200">Tracked Hiring Steps</div>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <div className="text-sm font-bold text-white">CSV · PDF · Manual</div>
                  <div className="mt-0.5 text-xs text-slate-200">Shuffled Quiz Builder</div>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <div className="text-sm font-bold text-teal-300">Offer Negotiation</div>
                  <div className="mt-0.5 text-xs text-slate-200">Candidate &amp; HR Revision</div>
                </div>
              </div>

              <div className="mt-5 space-y-2 rounded-xl bg-white/10 p-4 text-xs text-slate-100">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-teal-200">Candidate Self-Service</span>
                  <span className="font-mono">Steps 01–13</span>
                </div>
                <p className="leading-relaxed text-slate-200">
                  Save your CV profile for AI role matching, take timed assessments, submit video
                  interviews, schedule Onsite or Online panels, and complete LMS onboarding.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open Roles Section */}
      <section id="open-roles" className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0b7d7c] dark:text-teal-400">
              Current Opportunities
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#262467] dark:text-white sm:text-3xl">
              Open Positions at Faysal Bank
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search role, department, city..."
              className="w-56 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0b7d7c] focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/20"
            />
            {(['All', 'Onsite', 'Hybrid', 'Remote'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setRoleFilter(mode)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  roleFilter === mode
                    ? 'bg-[#262467] dark:bg-[#0b7d7c] text-white'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#0b7d7c] hover:text-[#0b7d7c] dark:hover:text-teal-300'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {publishedJobs.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No active openings match your filter right now. Try switching work modes or sign in to
              view your ongoing applications.
            </div>
          ) : (
            publishedJobs.map((job) => {
              const mode = inferWorkMode(job);
              return (
                <article
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition hover:border-[#0b7d7c]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span className="text-[#0b7d7c] dark:text-teal-400">{job.department}</span>
                      <span className="font-mono">{mode}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-[#262467] dark:text-slate-100">{job.title}</h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {job.description}
                    </p>
                    <div className="mt-4 space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#0b7d7c] dark:text-teal-400" />
                        <span>
                          {mode} · {job.location}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-[#262467] dark:text-slate-300" />
                        <span>
                          {job.type} · Min ATS {job.minAiScore}%
                          {job.salaryRange ? ` · ${job.salaryRange}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {job.quizId ? 'Includes Online Quiz' : 'Direct Video Stage'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0b7d7c] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#096463]"
                    >
                      Apply Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 13-Step Process Blueprint */}
      <section
        id="hiring-flow"
        className="border-y border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 py-14"
      >
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0b7d7c] dark:text-teal-400">
              Structured Governance
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#262467] dark:text-white sm:text-3xl">
              Complete 13-Stage Hiring Workflow
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Every candidate application follows an explicit, role-audited progression with instant
              status updates and notifications.
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {HIRING_PHASES.map((group) => (
              <div
                key={group.phase}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-6"
              >
                <div className="font-mono text-xs font-semibold text-[#0b7d7c] dark:text-teal-400">
                  {group.phase}
                </div>
                <h3 className="mt-2 text-lg font-bold text-[#262467] dark:text-slate-100">{group.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{group.summary}</p>
                <ul className="mt-4 space-y-2 border-t border-slate-200/80 dark:border-slate-700 pt-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {group.steps.map((s) => (
                    <li key={s} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0b7d7c] dark:text-teal-400" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="capabilities" className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0b7d7c] dark:text-teal-400">
            Platform Architecture
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#262467] dark:text-white sm:text-3xl">
            Everything Built Into One Hiring Workspace
          </h2>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b7d7c]/10 dark:bg-teal-950 text-[#0b7d7c] dark:text-teal-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#262467] dark:text-slate-100">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ + Bottom CTA */}
      <section id="faq" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0b7d7c] dark:text-teal-400">
                Candidate &amp; Team Guide
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#262467] dark:text-white">
                Frequently Asked Questions
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Sign in with your candidate or internal team credentials to access your role
                dashboard, notifications, and Ask assistant.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#262467] dark:bg-[#0b7d7c] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1b194d] dark:hover:bg-[#096463]"
              >
                Sign In Now
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {LANDING_FAQS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-5"
                >
                  <h3 className="text-sm font-bold text-[#262467] dark:text-slate-100">{item.q}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#1b194d] text-slate-200">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <FaysalLogo variant="whiteboard" size="sm" />
            <span className="text-sm font-semibold text-white">
              Faysal Bank Talent Acquisition Platform
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-teal-300" />
              6 Role Portals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-teal-300" />
              LMS Pre-Onboarding
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-teal-300" />
              Ask Assistant
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-teal-300" />
              Onsite · Hybrid · Remote
            </span>
          </div>
        </div>
      </footer>

      {/* Sign In / Register Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-[#262467] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                <FaysalLogo variant="whiteboard" size="sm" />
                <div className="text-xs font-semibold text-teal-200">Talent Portal Access</div>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close sign in dialog"
                className="rounded-lg p-1.5 text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg py-2 transition ${
                    authMode === 'login'
                      ? 'bg-white dark:bg-slate-950 text-[#262467] dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg py-2 transition ${
                    authMode === 'register'
                      ? 'bg-white dark:bg-slate-950 text-[#262467] dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authError && (
                <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {authError}
                </div>
              )}
              {authSuccess && (
                <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {authSuccess}
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authMode === 'register' && (
                  <div>
                    <label
                      htmlFor="register-name"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="register-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ayesha Siddiqui"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0b7d7c] focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/20"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0b7d7c] focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-10 pr-10 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0b7d7c] focus:outline-none focus:ring-2 focus:ring-[#0b7d7c]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 select-none">
                    <input
                      id="login-remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0b7d7c] focus:ring-[#0b7d7c]"
                    />
                    <span>Remember me</span>
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {rememberMe ? 'Stay signed in' : 'This session only'}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b7d7c] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#096463] disabled:opacity-60"
                >
                  {isSubmitting
                    ? 'Please wait...'
                    : authMode === 'login'
                    ? 'Sign In'
                    : 'Register Candidate Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  HelpCircle,
  Edit,
  Trash2,
  Users,
  AlertCircle,
  Calendar,
  Layers,
  ArrowRight,
  ExternalLink,
  Sliders,
  Check,
  X,
} from 'lucide-react';
import { Job, Quiz, Application, User, RoleDefinition } from '../types';
import { formatShortDate } from '../utils/datatable';
import { findQuizForJob, inferWorkMode } from '../utils/workflow';
import { hasPermission } from '../utils/rbac';

interface JobManagementViewProps {
  jobs: Job[];
  quizzes: Quiz[];
  applications: Application[];
  currentUser: User;
  roles: RoleDefinition[];
  onCreateJob: () => void;
  onEditJob: (job: Job) => void;
  onDeleteJob: (jobId: string) => Promise<void>;
  onToggleStatus: (job: Job, newStatus: string) => Promise<void>;
}

export const JobManagementView: React.FC<JobManagementViewProps> = ({
  jobs,
  quizzes,
  applications,
  currentUser,
  roles,
  onCreateJob,
  onEditJob,
  onDeleteJob,
  onToggleStatus,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedQuizFilter, setSelectedQuizFilter] = useState<'All' | 'WithQuiz' | 'NoQuiz'>('All');
  const [deletingJobId, setDeletingJobId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canManage = hasPermission(currentUser, roles, 'manage_jobs');

  // Compute metrics
  const totalJobs = jobs.length;
  const activeJobs = jobs.filter((j) => j.status === 'Published').length;
  const jobsWithQuiz = jobs.filter((j) => Boolean(j.quizId)).length;
  const totalApplications = applications.length;

  // Filtered jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      // Search term filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesTitle = job.title.toLowerCase().includes(term);
        const matchesDept = job.department.toLowerCase().includes(term);
        const matchesLoc = job.location.toLowerCase().includes(term);
        const matchesSkills = (job.skills || []).some((s) => s.toLowerCase().includes(term));
        if (!matchesTitle && !matchesDept && !matchesLoc && !matchesSkills) {
          return false;
        }
      }

      // Department filter
      if (selectedDept !== 'All' && job.department !== selectedDept) {
        return false;
      }

      // Status filter
      if (selectedStatus !== 'All' && job.status !== selectedStatus) {
        return false;
      }

      // Quiz filter
      if (selectedQuizFilter === 'WithQuiz' && !job.quizId) {
        return false;
      }
      if (selectedQuizFilter === 'NoQuiz' && job.quizId) {
        return false;
      }

      return true;
    });
  }, [jobs, searchTerm, selectedDept, selectedStatus, selectedQuizFilter]);

  // Unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      if (j.department) set.add(j.department);
    });
    return Array.from(set).sort();
  }, [jobs]);

  const handleDeleteConfirm = async (jobId: string) => {
    setIsDeleting(true);
    try {
      await onDeleteJob(jobId);
      setDeletingJobId(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center space-x-2">
            <span className="bg-[#262467]/10 dark:bg-indigo-900/50 text-[#262467] dark:text-indigo-200 text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Administration
            </span>
          </div>
          <h2 className="text-2xl font-bold text-[#262467] dark:text-white mt-1 flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-[#0b7d7c] dark:text-teal-400" />
            <span>Job Management</span>
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm mt-0.5">
            Create, edit position requirements, adjust ATS pass scores, and assign or configure assessment quizzes.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={onCreateJob}
            className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition flex items-center space-x-2 self-start sm:self-auto shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Post New Job Opening</span>
          </button>
        )}
      </div>

      {/* 2. Top Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Total Positions</div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">{totalJobs}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Across all departments</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Active Published</div>
          <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{activeJobs}</div>
          <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium mt-1">Accepting applications</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Quizzes Assigned</div>
          <div className="text-3xl font-extrabold text-[#262467] dark:text-white mt-1">
            {jobsWithQuiz} <span className="text-base text-slate-400 dark:text-slate-500 font-normal">/ {totalJobs}</span>
          </div>
          <div className="text-xs text-[#262467]/80 dark:text-slate-300 font-medium mt-1">With Step 5 assessments</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Total Applications</div>
          <div className="text-3xl font-extrabold text-[#0b7d7c] dark:text-teal-400 mt-1">{totalApplications}</div>
          <div className="text-xs text-[#0b7d7c] dark:text-teal-300 font-medium mt-1">In hiring funnel</div>
        </div>
      </div>

      {/* 3. Search and Filtering Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by job title, location, skills, or department..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0b7d7c]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-medium"
              aria-label="Filter by department"
            >
              <option value="All">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-medium"
              aria-label="Filter by status"
            >
              <option value="All">All Statuses</option>
              <option value="Published">Published (Active)</option>
              <option value="Draft">Draft</option>
              <option value="Closed">Closed</option>
            </select>

            <select
              value={selectedQuizFilter}
              onChange={(e) => setSelectedQuizFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl px-3 py-2 text-xs font-medium"
              aria-label="Filter by quiz assignment"
            >
              <option value="All">All Quiz Statuses</option>
              <option value="WithQuiz">Has Quiz Assigned</option>
              <option value="NoQuiz">No Quiz (Direct to Video)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Jobs List */}
      {filteredJobs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-200">No Job Openings Match Your Filters</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Try adjusting your search keywords or clear the filters to view all available positions.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedDept('All');
              setSelectedStatus('All');
              setSelectedQuizFilter('All');
            }}
            className="text-xs text-[#0b7d7c] dark:text-teal-400 font-semibold underline"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredJobs.map((job) => {
            const linkedQuiz = findQuizForJob(job, quizzes);
            const jobApps = applications.filter((a) => a.jobId === job.id);
            const isDeletingCurrent = deletingJobId === job.id;

            return (
              <div
                key={job.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-bold text-[#262467] dark:text-white">{job.title}</h3>
                      <span className="bg-[#262467]/10 dark:bg-indigo-900/50 text-[#262467] dark:text-indigo-200 border border-[#262467]/20 dark:border-indigo-700/50 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                        {job.department}
                      </span>
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs px-2 py-0.5 rounded-full font-medium">
                        {job.type}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                          job.status === 'Published'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : job.status === 'Draft'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <span>
                        <strong className="text-slate-700 dark:text-slate-200">Work Mode:</strong>{' '}
                        <span className="font-semibold text-[#0b7d7c] dark:text-teal-400">{inferWorkMode(job)}</span>
                        {inferWorkMode(job) !== 'Remote' ? ` · ${job.location}` : ''}
                      </span>
                      {job.salaryRange && (
                        <span>
                          <strong className="text-slate-700 dark:text-slate-200">Salary:</strong> {job.salaryRange}
                        </span>
                      )}
                      {job.closingDate && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <strong className="text-slate-700 dark:text-slate-200">Deadline:</strong> {formatShortDate(job.closingDate)}
                        </span>
                      )}
                      <span>
                        <strong className="text-slate-700 dark:text-slate-200">Min ATS Score:</strong>{' '}
                        <span className="font-semibold text-[#262467] dark:text-indigo-300">{job.minAiScore}%</span>
                      </span>
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md">
                        <Users className="w-3.5 h-3.5 text-[#0b7d7c] dark:text-teal-400" />
                        <span>{jobApps.length} Applicants</span>
                      </span>
                    </div>

                    {/* Required Skills Badges */}
                    {Array.isArray(job.skills) && job.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {job.skills.map((skill) => (
                          <span
                            key={skill}
                            className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] px-2.5 py-0.5 rounded-md font-medium"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions Column */}
                  {canManage && (
                    <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditJob(job)}
                        className="bg-[#262467] hover:bg-[#1b194d] text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 transition"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Edit Job & Quiz</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        {job.status === 'Published' ? (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(job, 'Closed')}
                            className="border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium"
                            title="Close applications for this job"
                          >
                            Close Job
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(job, 'Published')}
                            className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 rounded-lg text-xs font-medium"
                            title="Publish and make active"
                          >
                            Publish
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeletingJobId(job.id)}
                          className="border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 p-2 rounded-lg text-xs transition"
                          title="Delete job opening"
                          aria-label={`Delete ${job.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Assigned Quiz Status Banner */}
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center space-x-2.5">
                    <HelpCircle className={`w-4 h-4 ${linkedQuiz ? 'text-[#0b7d7c] dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`} />
                    <div>
                      {linkedQuiz ? (
                        <span>
                          <strong className="text-slate-800 dark:text-slate-200 font-semibold">Assigned Quiz:</strong>{' '}
                          <span className="font-bold text-[#262467] dark:text-white">{linkedQuiz.title}</span>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            ({linkedQuiz.questions?.length || 0} questions · Pass: {linkedQuiz.passingScore}%)
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-700 dark:text-slate-200">No Quiz Assigned:</strong> Candidates who pass ATS screening advance directly to Step 6 Video Submission.
                        </span>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onEditJob(job)}
                      className="text-[#0b7d7c] dark:text-teal-400 font-bold hover:underline inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
                    >
                      <span>{linkedQuiz ? 'Change / Reassign Quiz' : 'Assign a Quiz'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Delete Confirmation Box */}
                {isDeletingCurrent && (
                  <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-xs space-y-3">
                    <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <strong>Are you sure you want to delete &ldquo;{job.title}&rdquo;?</strong>
                        <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                          This action will remove the job opening from the platform. Existing applications will remain in history.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setDeletingJobId(null)}
                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDeleteConfirm(job.id)}
                        className="bg-rose-600 hover:bg-rose-500 text-white px-4 py-1.5 rounded-lg text-xs font-semibold shadow-xs"
                      >
                        {isDeleting ? 'Deleting...' : 'Yes, Delete Job'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

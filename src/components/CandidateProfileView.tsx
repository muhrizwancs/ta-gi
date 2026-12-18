import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Edit2,
  Phone,
  Mail,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  Check,
  LogOut,
} from 'lucide-react';
import { User, Job, RecommendedRole } from '../types';
import { formatShortDate } from '../utils/datatable';

interface CandidateProfileViewProps {
  currentUser: User;
  publishedJobs: Job[];
  onUpdateUser: (updatedUser: User) => void;
  onApplyToJob: (job: Job, preferredSource: 'profile' | 'new') => void;
  onSignOut?: () => void;
  appliedJobIds: Set<string>;
}

export const CandidateProfileView: React.FC<CandidateProfileViewProps> = ({
  currentUser,
  publishedJobs,
  onUpdateUser,
  onApplyToJob,
  onSignOut,
  appliedJobIds,
}) => {
  const [profile, setProfile] = useState<User>(currentUser);
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editName, setEditName] = useState(currentUser.name);
  const [editPhone, setEditPhone] = useState(currentUser.phone || '');
  const [editHeadline, setEditHeadline] = useState(currentUser.headline || '');
  const [editBio, setEditBio] = useState(currentUser.bio || '');
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoSuccess, setInfoSuccess] = useState('');

  const [uploadingCv, setUploadingCv] = useState(false);
  const [cvSuccess, setCvSuccess] = useState('');
  const [cvError, setCvError] = useState('');
  const [showExtractedText, setShowExtractedText] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [recommendations, setRecommendations] = useState<RecommendedRole[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const isCandidate = currentUser.role === 'Candidate';

  useEffect(() => {
    setProfile(currentUser);
    setEditName(currentUser.name);
    setEditPhone(currentUser.phone || '');
    setEditHeadline(currentUser.headline || '');
    setEditBio(currentUser.bio || '');
  }, [currentUser]);

  const loadRecommendations = async () => {
    setLoadingRecs(true);
    try {
      const res = await fetch(`/api/profile/recommendations?userId=${encodeURIComponent(currentUser.id)}`);
      if (res.ok) {
        const data = await res.json();
        setRecommendations(data);
      }
    } catch (e) {
      console.error('Failed to load recommendations:', e);
    } finally {
      setLoadingRecs(false);
    }
  };

  useEffect(() => {
    if (isCandidate) {
      loadRecommendations();
    }
  }, [currentUser.id, currentUser.cvUpdatedAt, isCandidate]);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInfo(true);
    setInfoSuccess('');
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          name: editName,
          phone: editPhone,
          headline: editHeadline,
          bio: editBio,
        }),
      });
      if (res.ok) {
        const updated: User = await res.json();
        setProfile(updated);
        onUpdateUser(updated);
        setIsEditingInfo(false);
        setInfoSuccess('Personal details updated successfully!');
        setTimeout(() => setInfoSuccess(''), 3000);
      }
    } catch (e) {
      console.error('Save profile info error:', e);
    } finally {
      setSavingInfo(false);
    }
  };

  const handleCvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCvError('');
    setCvSuccess('');
    setUploadingCv(true);

    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read CV file'));
        reader.readAsDataURL(file);
      });

      const base64 = await base64Promise;

      const res = await fetch('/api/profile/cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          cvFileName: file.name,
          cvFileBase64: base64,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Failed to upload CV' }));
        throw new Error(err.error || 'Failed to upload CV');
      }

      const updated: User = await res.json();
      setProfile(updated);
      onUpdateUser(updated);
      setCvSuccess(`CV "${file.name}" uploaded and parsed successfully!`);
      setTimeout(() => setCvSuccess(''), 4000);
      await loadRecommendations();
    } catch (err: any) {
      setCvError(err?.message || 'Error uploading CV');
    } finally {
      setUploadingCv(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const hasCv = Boolean(profile.cvFileName || profile.cvText);

  return (
    <div className="space-y-6 w-full">
      {/* 1. Header & Personal Profile Info */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start space-x-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#262467] to-[#0b7d7c] text-white flex items-center justify-center font-bold text-2xl shadow-md shrink-0">
              {profile.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-[#262467] dark:text-slate-100">{profile.name}</h1>
                <span className="bg-[#262467]/10 dark:bg-teal-950/60 border border-[#262467]/20 dark:border-teal-800 text-[#262467] dark:text-teal-300 px-2.5 py-0.5 rounded text-xs font-semibold">
                  {profile.role}
                </span>
                {hasCv && (
                  <span className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded text-xs font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>CV on File</span>
                  </span>
                )}
              </div>

              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mt-1">
                {profile.headline || (isCandidate ? 'Candidate · Looking for new opportunities' : `${profile.role} · ${profile.department || 'Faysal Bank Talent Portal'}`)}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-2">
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{profile.email}</span>
                </span>
                {profile.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{profile.phone}</span>
                  </span>
                )}
                <span>Department: {profile.department || 'Applicant'}</span>
              </div>

              {profile.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 rounded-xl leading-relaxed">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
            <button
              type="button"
              onClick={() => setIsEditingInfo(!isEditingInfo)}
              className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>{isEditingInfo ? 'Cancel Edit' : 'Edit Details'}</span>
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>

        {infoSuccess && (
          <div className="mt-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{infoSuccess}</span>
          </div>
        )}

        {isEditingInfo && (
          <form onSubmit={handleSaveInfo} className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Phone Number</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Professional Headline</label>
              <input
                type="text"
                value={editHeadline}
                onChange={(e) => setEditHeadline(e.target.value)}
                placeholder="e.g. Senior .NET & React Engineer | Full Stack Architect"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Summary / Bio</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="Brief summary of your professional background and core responsibilities..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingInfo(false)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingInfo}
                className="bg-[#0b7d7c] hover:bg-[#096463] disabled:opacity-50 text-white px-5 py-2 rounded-xl text-xs font-semibold"
              >
                {savingInfo ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. CV & Resume Management Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#262467] dark:text-slate-100 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0b7d7c] dark:text-teal-400" />
              <span>Saved Profile CV &amp; Personal Document</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isCandidate
                ? 'Keep your CV updated on your profile. When applying to open jobs, you can choose to apply with your saved CV or upload a new one.'
                : 'Store your personal CV or professional profile summary on file.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              onChange={handleCvUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingCv}
              onClick={() => fileInputRef.current?.click()}
              className="bg-[#0b7d7c] hover:bg-[#096463] disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Upload className="w-4 h-4" />
              <span>{uploadingCv ? 'Uploading...' : hasCv ? 'Upload New CV' : 'Upload CV'}</span>
            </button>
          </div>
        </div>

        {cvSuccess && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{cvSuccess}</span>
          </div>
        )}

        {cvError && (
          <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{cvError}</span>
          </div>
        )}

        {hasCv ? (
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-[#0b7d7c]/10 dark:bg-teal-950 text-[#0b7d7c] dark:text-teal-300 flex items-center justify-center font-bold shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{profile.cvFileName || 'Profile_CV.txt'}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Last updated: {profile.cvUpdatedAt ? formatShortDate(profile.cvUpdatedAt) : 'Recently'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowExtractedText(!showExtractedText)}
                  className="border border-slate-300 dark:border-slate-600 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1"
                >
                  {showExtractedText ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{showExtractedText ? 'Hide Parsed Text' : 'View Parsed Text'}</span>
                </button>
              </div>
            </div>

            {showExtractedText && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-xs font-mono text-slate-800 dark:text-slate-200 max-h-56 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                {profile.cvText || 'No text content available.'}
              </div>
            )}
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0b7d7c] bg-slate-50/70 dark:bg-slate-800/40 hover:bg-[#0b7d7c]/5 rounded-xl p-8 text-center cursor-pointer transition space-y-2"
          >
            <Upload className="w-8 h-8 text-[#0b7d7c] dark:text-teal-400 mx-auto" />
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Upload your CV to unlock instant 1-click applications</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports PDF, DOC, DOCX, and TXT files.
            </p>
          </div>
        )}
      </div>

      {/* 3. AI Role Recommendations Card (Candidates) */}
      {isCandidate && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>AI Role Recommendations (Tailored to your CV)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Our AI evaluates your profile CV against all published job requirements and suggests the best matches.
              </p>
            </div>

            <button
              type="button"
              disabled={loadingRecs}
              onClick={loadRecommendations}
              className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRecs ? 'animate-spin' : ''}`} />
              <span>Refresh Recommendations</span>
            </button>
          </div>

          {!hasCv ? (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-5 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm">Upload your CV above to get personalized AI role suggestions!</div>
                <p className="mt-1 opacity-90">
                  Once uploaded, our AI ATS evaluator matches your skills against every opening and ranks the best positions for your career.
                </p>
              </div>
            </div>
          ) : loadingRecs ? (
            <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-xs animate-pulse">
              Evaluating your CV against active vacancies...
            </div>
          ) : recommendations.length === 0 ? (
            <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-xs">
              No active job openings found to match against.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recommendations.map((rec) => {
                const job = publishedJobs.find((j) => j.id === rec.jobId);
                const isApplied = appliedJobIds.has(rec.jobId);

                return (
                  <div
                    key={rec.jobId}
                    className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-5 hover:border-[#0b7d7c] hover:shadow-md transition space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">{rec.title}</h3>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {rec.department} · {rec.location}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums shrink-0 ${
                            rec.qualified
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {rec.score}% Match
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {rec.feedback}
                      </p>

                      <div className="space-y-1.5 pt-1">
                        {rec.matchedSkills.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">Matched:</span>
                            {rec.matchedSkills.slice(0, 4).map((s, idx) => (
                              <span key={idx} className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded">
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                        {rec.missingSkills.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span className="font-semibold text-amber-800 dark:text-amber-300">Missing/Review:</span>
                            {rec.missingSkills.slice(0, 3).map((s, idx) => (
                              <span key={idx} className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded">
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Min score: {rec.minAiScore}%
                      </span>

                      {isApplied ? (
                        <span className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 px-3 py-1.5 rounded-lg text-xs font-semibold">
                          Already Applied
                        </span>
                      ) : job ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onApplyToJob(job, 'profile')}
                            className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <span>Apply with Saved CV</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

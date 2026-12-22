using System.Text.RegularExpressions;
using TalentAcquisition.Api.Models;

namespace TalentAcquisition.Api.Services;

public record AtsEvaluationResult(
    double Score,
    bool Passed,
    string Status,
    string Feedback,
    AtsBreakdown Breakdown
);

public class AtsEvaluatorService
{
    private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "and", "the", "with", "for", "years", "experience", "in", "to", "of", "or"
    };

    private static readonly Regex TokenSplitRegex = new(@"[^a-z0-9.#+]+", RegexOptions.Compiled);
    private static readonly Regex NumericTokenRegex = new(@"^\d+\+?$", RegexOptions.Compiled);
    private static readonly Regex ExpRegex = new(@"\b(\d+\+?\s*(years?|yrs?)|senior|lead|engineer|manager|built|developed|led)\b", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    private static readonly Regex EduRegex = new(@"\b(bachelor|master|phd|bs|ms|b\.s\.|m\.s\.|degree|university|computer science|engineering)\b", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private readonly LocalVectorSearchService _vectorSearch;

    public AtsEvaluatorService() : this(new LocalVectorSearchService())
    {
    }

    public AtsEvaluatorService(LocalVectorSearchService vectorSearch)
    {
        _vectorSearch = vectorSearch;
    }

    public QuizEntity? FindQuizForJob(JobEntity? job, IEnumerable<QuizEntity> quizzes)
    {
        if (job == null) return null;
        if (!string.IsNullOrWhiteSpace(job.QuizId))
        {
            return quizzes.FirstOrDefault(q => q.Id == job.QuizId);
        }
        return quizzes.FirstOrDefault(q => q.JobId == job.Id);
    }

    public AtsEvaluationResult EvaluateResumeAgainstJob(
        string resumeText,
        string jobTitle,
        string jobRequirements,
        IEnumerable<string>? jobSkills,
        double minAiScore,
        string providerLabel)
    {
        var cleanResume = (resumeText ?? string.Empty).Trim();
        var lower = cleanResume.ToLowerInvariant();
        var minScore = minAiScore > 0 ? minAiScore : 70;

        var explicitSkills = (jobSkills ?? Enumerable.Empty<string>())
            .Select(s => s.Trim())
            .Where(s => !string.IsNullOrEmpty(s))
            .ToList();

        if (string.IsNullOrWhiteSpace(cleanResume))
        {
            return new AtsEvaluationResult(
                Score: 20,
                Passed: false,
                Status: "AiRejected",
                Feedback: $"No readable CV text found. Minimum required ATS score is {minScore}%. Evaluated via {providerLabel}.",
                Breakdown: new AtsBreakdown
                {
                    SkillsPct = 0,
                    ExperiencePct = 0,
                    EducationPct = 0,
                    RelevancePct = 0,
                    MatchedSkills = new(),
                    MissingSkills = explicitSkills,
                    TotalRequired = explicitSkills.Count
                }
            );
        }

        var skillsText = string.Join(", ", explicitSkills);
        var combinedJobContext = $"Role: {jobTitle}. Requirements: {jobRequirements}. Skills: {skillsText}".Trim();
        var combinedJobTextLower = $"{jobTitle} {jobRequirements} {skillsText}".ToLowerInvariant();

        var uniqueKeywords = TokenSplitRegex
            .Split(combinedJobTextLower)
            .Where(w => w.Length >= 2 && !NumericTokenRegex.IsMatch(w) && !StopWords.Contains(w))
            .Distinct()
            .ToList();

        // Build vector chunks for semantic embedding comparison across the entire CV
        var resumeChunks = _vectorSearch.BuildResumeChunkVectors(cleanResume);

        // 1. Contextual semantic similarity via local ONNX embeddings (bge-micro-v2 384-d)
        var rawContextSim = _vectorSearch.ComputeContextualSimilarity(combinedJobContext, cleanResume, resumeChunks);
        // Calibrated for bge-micro-v2 cosine distribution: ~0.44 unrelated -> 0%, ~0.82+ strong -> 100%
        var normalizedContext = Math.Clamp((rawContextSim - 0.44) / (0.82 - 0.44), 0.0, 1.0);
        var relevancePct = (int)Math.Round(normalizedContext * 100);

        // 2. Per-skill / requirement vector search (exact OR contextual synonym match >= 0.61)
        var skillPool = explicitSkills.Count > 0 ? explicitSkills : uniqueKeywords.Take(6).ToList();
        var skillMatches = skillPool
            .Select(sk => _vectorSearch.EvaluateSkillMatch(sk, lower, resumeChunks, semanticThreshold: 0.61))
            .ToList();

        var matchedSkills = skillMatches.Where(m => m.IsMatched).Select(m => m.Skill).ToList();
        var missingSkills = skillMatches.Where(m => !m.IsMatched).Select(m => m.Skill).ToList();
        var semanticMatchedCount = skillMatches.Count(m => m.IsMatched && !m.IsExactMatch);

        double weightedSkillHits = skillMatches.Sum(m =>
            m.IsExactMatch ? 1.0 : (m.IsMatched ? Math.Clamp(0.75 + (m.Similarity - 0.61) * 1.1, 0.75, 0.96) : 0.0));
        var skillCoverage = skillPool.Count > 0 ? weightedSkillHits / skillPool.Count : normalizedContext;
        var skillsPct = skillPool.Count > 0
            ? Math.Clamp((int)Math.Round(skillCoverage * 100), 0, 100)
            : relevancePct;

        // 3. Experience & education detection (keyword + semantic vector context)
        var hasExp = ExpRegex.IsMatch(cleanResume);
        var expSemSim = _vectorSearch.ComputeContextualSimilarity(
            "years of professional work experience leading engineering teams and delivering systems",
            cleanResume,
            resumeChunks);
        var hasSemanticExp = expSemSim >= 0.64;
        var experiencePct = (hasExp || hasSemanticExp)
            ? Math.Min(100, Math.Max(58, (int)Math.Round(55 + normalizedContext * 45)))
            : (int)Math.Round(normalizedContext * 55);

        var hasEdu = EduRegex.IsMatch(cleanResume);
        var eduSemSim = _vectorSearch.ComputeContextualSimilarity(
            "bachelor master degree university computer science engineering business finance education",
            cleanResume,
            resumeChunks);
        var educationPct = (hasEdu || eduSemSim >= 0.64) ? 90 : 45;

        // 4. Unified Semantic Vector Score (context + skill vectors + experience/education)
        var blended = skillCoverage * 0.45 + normalizedContext * 0.37 + (experiencePct / 100.0) * 0.11 + (educationPct / 100.0) * 0.07;
        var score = (int)Math.Round(24 + blended * 72);

        if (cleanResume.Length >= 120 && matchedSkills.Count >= 2 && normalizedContext >= 0.62)
        {
            score = Math.Min(96, score + 4);
        }
        if (matchedSkills.Count == 0 && normalizedContext < 0.30)
        {
            score = Math.Min(score, 42);
        }
        score = Math.Clamp(score, 20, 96);

        var passed = score >= minScore;
        var missingSummary = string.Join(", ", missingSkills.Take(4));
        var semanticNote = semanticMatchedCount > 0 ? $" ({semanticMatchedCount} via semantic context)" : string.Empty;

        var feedback = passed
            ? $"Semantic context match {relevancePct}% via vector search; matched {matchedSkills.Count} of {skillPool.Count} required skills{semanticNote}. ({providerLabel})"
            : $"Semantic context match {relevancePct}% via vector search; matched {matchedSkills.Count} of {skillPool.Count} required skills; missing {missingSummary}. ({providerLabel})";

        return new AtsEvaluationResult(
            Score: score,
            Passed: passed,
            Status: passed ? "AiPassed" : "AiRejected",
            Feedback: feedback,
            Breakdown: new AtsBreakdown
            {
                SkillsPct = skillsPct,
                ExperiencePct = experiencePct,
                EducationPct = educationPct,
                RelevancePct = relevancePct,
                MatchedSkills = matchedSkills,
                MissingSkills = missingSkills,
                TotalRequired = skillPool.Count
            }
        );
    }

    public NotificationEntity BuildNotification(
        string userId,
        string title,
        string message,
        string type,
        string? actionTab = null,
        string? targetType = null,
        string? targetId = null)
    {
        return new NotificationEntity
        {
            Id = $"notif-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Random.Shared.Next(1000, 9999)}",
            UserId = userId,
            Title = title,
            Message = message,
            Type = type,
            Read = false,
            CreatedAt = DateTime.UtcNow.ToString("O"),
            ActionTab = actionTab,
            TargetType = targetType,
            TargetId = targetId
        };
    }

    public List<string> ResolveInterviewRecipientIds(
        IEnumerable<(string Id, string Role, string Name, bool IsBlocked)> users,
        bool isHiringStage,
        string? interviewerName,
        string? excludeCandidateId)
    {
        var primaryRole = isHiringStage ? "HiringDepartment" : "TalentAcquisition";
        var normalizedInterviewer = (interviewerName ?? string.Empty).Trim();

        return users
            .Where(u => !u.IsBlocked && u.Id != excludeCandidateId)
            .Where(u =>
                string.Equals(u.Role, primaryRole, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(u.Role, "SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrWhiteSpace(normalizedInterviewer) &&
                 (string.Equals(u.Name.Trim(), normalizedInterviewer, StringComparison.OrdinalIgnoreCase) ||
                  normalizedInterviewer.Contains(u.Name.Trim(), StringComparison.OrdinalIgnoreCase) && u.Name.Trim().Length >= 3)))
            .Select(u => u.Id)
            .Distinct()
            .ToList();
    }

    public bool IsSameOfferCompensation(string? offeredSalary, string? proposedSalary)
    {
        var offered = (offeredSalary ?? string.Empty).Trim();
        var proposed = (proposedSalary ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(offered) || string.IsNullOrEmpty(proposed))
        {
            return false;
        }

        var normOffered = Regex.Replace(offered.ToLowerInvariant(), @"\s+", " ");
        var normProposed = Regex.Replace(proposed.ToLowerInvariant(), @"\s+", " ");
        if (normOffered == normProposed)
        {
            return true;
        }

        static string? DetectPeriod(string s)
        {
            var lower = s.ToLowerInvariant();
            if (Regex.IsMatch(lower, @"\b(month|monthly|mo|pm)\b|/\s*m\b")) return "month";
            if (Regex.IsMatch(lower, @"\b(year|yearly|annual|annually|yr|pa)\b|/\s*y\b")) return "year";
            if (Regex.IsMatch(lower, @"\b(hour|hourly|hr)\b|/\s*h\b")) return "hour";
            return null;
        }

        var p1 = DetectPeriod(offered);
        var p2 = DetectPeriod(proposed);
        if (p1 != null && p2 != null && p1 != p2)
        {
            return false;
        }

        static List<double> ExtractNums(string s)
        {
            var stripped = s.Replace(",", string.Empty);
            var list = new List<double>();
            foreach (Match m in Regex.Matches(stripped, @"\d+(?:\.\d+)?"))
            {
                if (double.TryParse(m.Value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var val))
                {
                    list.Add(val);
                }
            }
            return list;
        }

        var n1 = ExtractNums(offered);
        var n2 = ExtractNums(proposed);
        if (n1.Count == 0 || n1.Count != n2.Count)
        {
            return false;
        }

        for (int i = 0; i < n1.Count; i++)
        {
            if (Math.Abs(n1[i] - n2[i]) >= 0.001)
            {
                return false;
            }
        }
        return true;
    }

    private static readonly HashSet<string> HighConfidenceRomanUrduTokens = new(StringComparer.OrdinalIgnoreCase)
    {
        "kya", "kia", "kaise", "kesay", "kesy", "kese", "mera", "meri", "mere", "apna", "apni", "apne",
        "batao", "batayen", "bataen", "bataiye", "chahiye", "naukri", "nokri", "bharti", "tankhwa", "tankhwah",
        "sakta", "sakti", "sakte", "karna", "karni", "karo", "karen", "kahan", "kab", "kyun", "kyon",
        "nahi", "nhi", "haan", "hanji", "shukriya", "assalam", "salam", "alaikum", "kitna", "kitne", "kitni",
        "konsi", "konsa", "kaun", "milegi", "milega", "hoga", "hogi", "hua", "hui", "raha", "rahi", "rahe",
        "mujhe", "mujhko", "darkhwast", "marhala", "mulaqat", "natija", "jawab", "tareeqa", "marahil", "madad",
        "mein", "hain", "hoon", "aap", "yeh", "woh", "abhi", "baare"
    };

    public bool IsRomanUrdu(string? message)
    {
        if (string.IsNullOrWhiteSpace(message)) return false;
        var tokens = Regex.Matches(message.ToLowerInvariant(), @"[a-z]+")
            .Select(m => m.Value)
            .ToList();

        var hits = tokens.Count(t => HighConfidenceRomanUrduTokens.Contains(t));
        if (hits >= 2) return true;
        return tokens.Any(t => t is "kya" or "kaise" or "batao" or "batayen" or "naukri" or "tankhwa" or "shukriya" or "assalam" or "darkhwast" or "mulaqat" or "konsi" or "chahiye" or "nahi" or "nhi");
    }

    private static readonly (string Intent, string PrototypeText)[] ChatIntentPrototypes = new[]
    {
        ("status", "What is my current application status, interview schedule, quiz result, offer update, or hiring progress?"),
        ("jobs", "Recommend open job positions, career roles, vacancies, salary compensation, remote hybrid onsite openings matching my background and skills."),
        ("interview_offer_process", "How do interview scheduling, reschedule requests, formal offer letters, salary negotiation, and counter-offers work?"),
        ("quiz", "How do I take the online technical quiz assessment test exam before the timer ends?"),
        ("video", "Where do I record my camera video introduction or upload a pre-recorded video clip for review?"),
        ("steps", "Explain all 13 stages of the end-to-end recruitment and hiring workflow process."),
        ("ats", "How does ATS semantic resume screening, CV scoring, and minimum threshold evaluation work?"),
        ("lms", "When does the Pre-Onboarding Learning Portal LMS courses and training modules unlock for candidates?")
    };

    public string BuildDynamicChatReply(
        string message,
        UserEntity? user,
        IReadOnlyList<ApplicationEntity> userApps,
        IReadOnlyList<JobEntity> publishedJobs,
        IReadOnlyList<QuizEntity> quizzes,
        IReadOnlyList<LearningModuleEntity> learningModules,
        string providerLabel)
    {
        var romanUrdu = IsRomanUrdu(message);
        var lower = (message ?? string.Empty).ToLowerInvariant();
        var isGreeting = Regex.IsMatch(lower, @"\b(assalam|salam|hello|hi|hey|aoa)\b");

        bool HasAny(params string[] terms) => terms.Any(t => lower.Contains(t));

        var asksInterviewOfferProcess = HasAny("how do interviews", "interviews and offers", "negotiation", "counter-offer", "reschedule");
        var asksStatus = !asksInterviewOfferProcess && HasAny("status", "application", "darkhwast", "marhala", "kahan", "progress", "update", "offer", "interview", "mulaqat", "result", "natija", "kab");
        var asksJobs = HasAny("recommend", "suggest", "role", "roles", "job", "jobs", "vacancy", "vacancies", "opening", "openings", "naukri", "nokri", "bharti", "match", "salary", "tankhwa", "pay", "location", "jagah", "remote", "hybrid", "onsite", "konsi");
        var asksQuiz = HasAny("quiz", "test", "assessment", "sawal", "imtehan", "exam");
        var asksVideo = HasAny("video", "record", "upload", "clip");
        var asksSteps = HasAny("13", "step", "steps", "process", "workflow", "tareeqa", "marahil");
        var asksAts = HasAny("ats", "score", "scoring", "marks", "percentage");
        var asksLms = HasAny("lms", "learning", "module", "modules", "training", "course", "onboarding");

        // Semantic vector intent classification when exact keywords aren't hit
        if (!isGreeting && !asksInterviewOfferProcess && !asksStatus && !asksJobs && !asksQuiz && !asksVideo && !asksSteps && !asksAts && !asksLms && !string.IsNullOrWhiteSpace(message))
        {
            var intentHit = _vectorSearch.FindBestMatches(
                message,
                ChatIntentPrototypes.Select(p => (p.Intent, p.PrototypeText)),
                topK: 1,
                minSimilarity: 0.56).FirstOrDefault();

            var jobHit = publishedJobs.Count > 0
                ? _vectorSearch.FindBestMatches(
                    message,
                    publishedJobs.Select(j => (j.Id, $"{j.Title} {j.Department} {j.Description} {j.Requirements} {string.Join(" ", j.Skills ?? new())}")),
                    topK: 1,
                    minSimilarity: 0.57).FirstOrDefault()
                : null;

            if (jobHit != null && (intentHit == null || jobHit.Similarity >= intentHit.Similarity))
            {
                asksJobs = true;
            }
            else if (intentHit != null)
            {
                switch (intentHit.Id)
                {
                    case "status": asksStatus = true; break;
                    case "jobs": asksJobs = true; break;
                    case "interview_offer_process": asksInterviewOfferProcess = true; break;
                    case "quiz": asksQuiz = true; break;
                    case "video": asksVideo = true; break;
                    case "steps": asksSteps = true; break;
                    case "ats": asksAts = true; break;
                    case "lms": asksLms = true; break;
                }
            }
        }

        var sb = new System.Text.StringBuilder();

        if (isGreeting && !asksStatus && !asksJobs && !asksQuiz && !asksVideo && !asksSteps && !asksAts && !asksLms)
        {
            var firstName = user?.Name?.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? (romanUrdu ? "Dost" : "there");
            if (romanUrdu)
            {
                sb.Append($"Assalam o Alaikum {firstName}! Main Faysal Bank Talent Acquisition Assistant hoon. ");
                sb.Append($"Is waqt portal par {publishedJobs.Count} active jobs maujood hain");
                if (userApps.Count > 0)
                {
                    var latest = userApps[0];
                    var latestJob = publishedJobs.FirstOrDefault(j => j.Id == latest.JobId);
                    sb.Append($" aur aap ki {userApps.Count} application(s) active hain (taaza tareen: \"{latestJob?.Title ?? "Job"}\" — Step {latest.CurrentStep}/13: {latest.Status}). ");
                }
                else
                {
                    sb.Append(". ");
                }
                sb.Append("Aap mujh se apni application ka status, matching jobs, salary/location, quiz, video interview, ya offer ke baare mein Roman Urdu mein pooch sakte hain.");
            }
            else
            {
                sb.Append($"Hello {firstName}! I am the Faysal Bank Talent Acquisition Assistant. ");
                sb.Append($"There are currently {publishedJobs.Count} published job openings");
                if (userApps.Count > 0)
                {
                    var latest = userApps[0];
                    var latestJob = publishedJobs.FirstOrDefault(j => j.Id == latest.JobId);
                    sb.Append($" and you have {userApps.Count} application(s) (latest: \"{latestJob?.Title ?? "Job"}\" at Step {latest.CurrentStep}/13: {latest.Status}). ");
                }
                else
                {
                    sb.Append(". ");
                }
                sb.Append("Ask me anything about your application status, interviews, offers, recommended roles, quizzes, or LMS access.");
            }
            return sb.ToString();
        }

        if (asksInterviewOfferProcess)
        {
            return romanUrdu
                ? "Interviews aur Offers Steps 8 se 12 mein chalte hain:\n1. **TA aur Hiring Interviews (Steps 8–9):** Aap ko Onsite office address ya Online meeting link milta hai, aur zaroorat parne par aap reschedule request bhej sakte hain.\n2. **Offer Letter aur Negotiation (Step 12):** HR offer letter issue karta hai — aap Accept, Decline, ya apni expected salary ke saath Counter-Offer submit kar sakte hain."
                : "Here is how interviews and offers work (Steps 8–12):\n1. **TA & Department Interviews (Steps 8–9):** Interviews are scheduled either Onsite (with office address) or Online (with a meeting link), and you can request a reschedule if needed.\n2. **Offer Letter & Negotiation (Step 12):** Once approved, HR issues your formal offer letter — you can Accept, Decline, or submit a Counter-Offer with revised compensation expectations.";
        }

        if (asksStatus)
        {
            if (userApps.Count == 0)
            {
                return romanUrdu
                    ? $"Abhi aap ki koi active application mojood nahi hai. Portal par {publishedJobs.Count} open jobs hain — \"Job Openings\" tab se apni pasand ki naukri par apply karein!"
                    : $"You currently have no active applications. There are {publishedJobs.Count} open positions in the \"Job Openings\" tab where you can apply right away.";
            }

            if (romanUrdu)
            {
                sb.Append($"Aap ki {userApps.Count} application(s) ki taaza tareen tafseel:\n");
                foreach (var appItem in userApps.Take(3))
                {
                    var job = publishedJobs.FirstOrDefault(j => j.Id == appItem.JobId);
                    var title = job?.Title ?? "Job Opening";
                    sb.Append($"\n• **{title}** — Step {appItem.CurrentStep}/13 ({appItem.Status}) | ATS Score: {appItem.AiScore}% (zaroori: {job?.MinAiScore ?? 70}%).");
                    if (appItem.QuizScore.HasValue)
                    {
                        sb.Append($" Quiz Score: {appItem.QuizScore.Value}%.");
                    }
                    if (appItem.TaInterview != null && !string.IsNullOrWhiteSpace(appItem.TaInterview.Date))
                    {
                        sb.Append($" TA Interview ({appItem.TaInterview.Status}): {appItem.TaInterview.Date} {appItem.TaInterview.Time} ({appItem.TaInterview.Location}).");
                    }
                    if (appItem.HiringInterview != null && !string.IsNullOrWhiteSpace(appItem.HiringInterview.Date))
                    {
                        sb.Append($" Hiring Dept Interview ({appItem.HiringInterview.Status}): {appItem.HiringInterview.Date} {appItem.HiringInterview.Time} ({appItem.HiringInterview.Location}).");
                    }
                    if (appItem.OfferIssued && appItem.OfferLetter != null)
                    {
                        sb.Append($" Offer Letter: {appItem.OfferLetter.Salary} ({(appItem.OfferAccepted ? "Accepted" : appItem.Status)}).");
                    }
                    if (appItem.LmsEnrolled)
                    {
                        sb.Append(" Pre-Onboarding LMS unlock ho chuka hai.");
                    }
                }
            }
            else
            {
                sb.Append($"Here is the live status of your {userApps.Count} application(s):\n");
                foreach (var appItem in userApps.Take(3))
                {
                    var job = publishedJobs.FirstOrDefault(j => j.Id == appItem.JobId);
                    var title = job?.Title ?? "Job Opening";
                    sb.Append($"\n• **{title}** — Step {appItem.CurrentStep}/13 ({appItem.Status}) | ATS Score: {appItem.AiScore}% (required: {job?.MinAiScore ?? 70}%).");
                    if (appItem.QuizScore.HasValue)
                    {
                        sb.Append($" Quiz Score: {appItem.QuizScore.Value}%.");
                    }
                    if (appItem.TaInterview != null && !string.IsNullOrWhiteSpace(appItem.TaInterview.Date))
                    {
                        sb.Append($" TA Interview ({appItem.TaInterview.Status}): {appItem.TaInterview.Date} at {appItem.TaInterview.Time} ({appItem.TaInterview.Location}).");
                    }
                    if (appItem.HiringInterview != null && !string.IsNullOrWhiteSpace(appItem.HiringInterview.Date))
                    {
                        sb.Append($" Hiring Interview ({appItem.HiringInterview.Status}): {appItem.HiringInterview.Date} at {appItem.HiringInterview.Time} ({appItem.HiringInterview.Location}).");
                    }
                    if (appItem.OfferIssued && appItem.OfferLetter != null)
                    {
                        sb.Append($" Offer Letter: {appItem.OfferLetter.Salary} ({(appItem.OfferAccepted ? "Accepted" : appItem.Status)}).");
                    }
                    if (appItem.LmsEnrolled)
                    {
                        sb.Append(" LMS portal unlocked.");
                    }
                }
            }
            return sb.ToString();
        }

        if (asksJobs)
        {
            if (publishedJobs.Count == 0)
            {
                return romanUrdu
                    ? "Is waqt koi active job opening published nahi hai. Thori der baad dobara check karein."
                    : "There are currently no published job openings available. Please check back soon!";
            }

            // Compute semantic vector relevance of each published job to the user's message
            var jobQueryVectors = publishedJobs.ToDictionary(
                j => j.Id,
                j => !string.IsNullOrWhiteSpace(message)
                    ? _vectorSearch.ComputeSimilarity(
                        message,
                        $"{j.Title}. {j.Department}. {j.WorkMode} {j.Location}. {j.Description}. {j.Requirements}. Skills: {string.Join(", ", j.Skills ?? new())}")
                    : 0.0
            );

            if (user != null && !string.IsNullOrWhiteSpace(user.CvText))
            {
                var ranked = publishedJobs
                    .Select(j => new
                    {
                        Job = j,
                        Eval = EvaluateResumeAgainstJob(user.CvText, j.Title, j.Requirements, j.Skills, j.MinAiScore, providerLabel),
                        QuerySim = jobQueryVectors.TryGetValue(j.Id, out var qs) ? qs : 0.0
                    })
                    .OrderByDescending(x => x.QuerySim >= 0.57 ? x.QuerySim * 100.0 + x.Eval.Score * 0.25 : x.Eval.Score)
                    .ThenByDescending(x => x.Eval.Score)
                    .ToList();

                sb.Append(romanUrdu
                    ? $"Aap ki saved CV (**{user.CvFileName ?? "Profile CV"}**) ke mutabiq portal ki behtareen jobs:\n\n"
                    : $"Based on your saved profile CV (**{user.CvFileName ?? "Profile CV"}**), here are matching open positions:\n\n");

                for (int i = 0; i < Math.Min(4, ranked.Count); i++)
                {
                    var item = ranked[i];
                    var salaryText = string.IsNullOrWhiteSpace(item.Job.SalaryRange) ? (romanUrdu ? "Competitive" : "Competitive") : item.Job.SalaryRange;
                    var mode = string.IsNullOrWhiteSpace(item.Job.WorkMode) ? item.Job.Location : $"{item.Job.WorkMode} ({item.Job.Location})";
                    var matchedSkills = item.Eval.Breakdown.MatchedSkills.Count > 0
                        ? string.Join(", ", item.Eval.Breakdown.MatchedSkills.Take(3))
                        : (romanUrdu ? "Aam requirements" : "Core requirements");

                    sb.Append(romanUrdu
                        ? $"{i + 1}. **{item.Job.Title}** ({item.Job.Department}) — **{item.Eval.Score}% Match** (Zaroori: {item.Job.MinAiScore}%) | Mode: {mode} | Salary: {salaryText} | Matched Skills: {matchedSkills}.\n"
                        : $"{i + 1}. **{item.Job.Title}** ({item.Job.Department}) — **{item.Eval.Score}% Match** (Min: {item.Job.MinAiScore}%) | Mode: {mode} | Compensation: {salaryText} | Matched Skills: {matchedSkills}.\n");
                }
                return sb.ToString().TrimEnd();
            }

            var orderedJobs = !string.IsNullOrWhiteSpace(message)
                ? publishedJobs.OrderByDescending(j => jobQueryVectors.TryGetValue(j.Id, out var qs) ? qs : 0.0).ToList()
                : publishedJobs;

            sb.Append(romanUrdu
                ? $"Is waqt portal par {orderedJobs.Count} active jobs khuli hain:\n\n"
                : $"Currently available open roles ({orderedJobs.Count}):\n\n");

            for (int i = 0; i < Math.Min(5, orderedJobs.Count); i++)
            {
                var j = orderedJobs[i];
                var salaryText = string.IsNullOrWhiteSpace(j.SalaryRange) ? "Competitive" : j.SalaryRange;
                var mode = string.IsNullOrWhiteSpace(j.WorkMode) ? j.Location : $"{j.WorkMode} · {j.Location}";
                sb.Append($"{i + 1}. **{j.Title}** ({j.Department}) — {j.Type} | {mode} | {salaryText}\n");
            }

            sb.Append(romanUrdu
                ? "\nAgar aap apni CV ke mutabiq score dekhna chahte hain to Profile tab mein CV upload karein."
                : "\nUpload your CV in your Profile tab to see personalized ATS match scores for each role.");
            return sb.ToString();
        }

        if (asksQuiz)
        {
            return romanUrdu
                ? $"Online Quiz (Step 5) dene ka tareeqa:\n1. Pehle kisi aisi job par apply karein jis mein quiz assigned ho (is waqt {quizzes.Count} active quizzes hain).\n2. Jab aap ki CV ATS screening pass kar le, to \"Applications\" tab mein ja kar **Start Online Quiz** par click karein.\n3. Diye gaye waqt mein sawalat hal karein aur submit karein — pass hone par aap khud-ba-khud Step 6 Video Interview par chale jayenge."
                : $"To take an online assessment quiz (Step 5):\n1. Apply to a job that includes an assessment quiz (there are currently {quizzes.Count} configured quizzes).\n2. Once your CV passes ATS screening (Step 4), open your application and click **Start Online Quiz**.\n3. Answer questions before the timer expires and submit — passing advances you automatically to Step 6 Video Submission.";
        }

        if (asksVideo)
        {
            return romanUrdu
                ? "Step 6 Video Submission ke liye: Quiz pass karne (ya agar role mein quiz nahi hai to ATS pass hone) ke baad apni Application kholein. Aap browser mein live camera/mic se video record kar sakte hain ya pehle se bani hui video file upload kar sakte hain."
                : "For Step 6 Video Submission: once your quiz passes (or ATS passes for roles without a quiz), open your application and choose either **Record Live Video** in your browser or **Upload Video File**.";
        }

        if (asksSteps)
        {
            return romanUrdu
                ? "Faysal Bank ka 13-Step Hiring Process:\n1. Job Opening Post hona\n2. Candidate Registration\n3. CV Upload\n4. AI ATS Evaluation\n5. Online Quiz (agar assigned ho)\n6. Video Interview (Live ya Upload)\n7. TA Department Review\n8. TA Interview\n9. Hiring Department Interview\n10. Final Approval & HR Handoff\n11. LMS Pre-Onboarding (sirf selected candidates ke liye)\n12. Offer Letter & Negotiation\n13. Offer Acceptance & Onboarding!"
                : "The 13-step hiring workflow covers:\n1. Job Opening Posted\n2. Candidate Registration\n3. Resume/CV Upload\n4. AI ATS Evaluation\n5. Online Quiz (if assigned)\n6. Video Submission\n7. TA Review\n8. TA Interview\n9. Hiring Department Interview\n10. Final Approval & HR Forward\n11. LMS Pre-Onboarding\n12. Offer Letter & Negotiation\n13. Acceptance & Employee Onboarding.";
        }

        if (asksAts)
        {
            return romanUrdu
                ? "Hamara ATS system aap ki CV ko 4 hisson par check karta hai: Skills (40%), Experience (25%), Education (20%), aur Job Relevance (15%). Agar aap ka score job ke minimum criteria se barabar ya zyada ho to aap aglay step par automatically pohanch jate hain."
                : "Our ATS Resume Evaluation scores your CV across Skills coverage (40%), Experience (25%), Education relevance (20%), and Job keyword relevance (15%). Meeting or exceeding the job's minimum AI score automatically qualifies you for the next step.";
        }

        if (asksLms)
        {
            return romanUrdu
                ? $"Learning Portal (LMS) Step 11 mein sirf unhi candidates ke liye khulta hai jo Final Approval ke baad select ho jayein. Is waqt system mein {learningModules.Count} onboarding training module(s) maujood hain."
                : $"The Pre-Onboarding Learning Portal (LMS) becomes visible to Candidates only after selection (Step 10 Final Approval / Step 11 LMS enrollment). There are currently {learningModules.Count} training module(s) in the portal.";
        }

        return romanUrdu
            ? $"Main aap ki madad ke liye hazir hoon! Is waqt portal par {publishedJobs.Count} active jobs hain" +
              (userApps.Count > 0 ? $" aur aap ki {userApps.Count} application(s) active hain (taaza status: Step {userApps[0].CurrentStep} - {userApps[0].Status})." : ".") +
              " Aap pooch sakte hain: \"Mera status kya hai?\", \"Mere liye konsi jobs hain?\", \"Quiz kaise doon?\", ya \"13 steps kya hain?\""
            : $"I can help you using live portal data: there are currently {publishedJobs.Count} published job(s)" +
              (userApps.Count > 0 ? $" and you have {userApps.Count} application(s) (latest: Step {userApps[0].CurrentStep} - {userApps[0].Status})." : ".") +
              " Ask me anything about your status, matching jobs, quizzes, video interview, or offers!";
    }
}

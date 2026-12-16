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

        var skillsText = string.Join(" ", explicitSkills);
        var combinedJobText = $"{jobTitle} {jobRequirements} {skillsText}".ToLowerInvariant();

        var uniqueKeywords = TokenSplitRegex
            .Split(combinedJobText)
            .Where(w => w.Length >= 2 && !NumericTokenRegex.IsMatch(w) && !StopWords.Contains(w))
            .Distinct()
            .ToList();

        var matchedKeywords = uniqueKeywords.Where(kw => lower.Contains(kw)).ToList();
        var missingKeywords = uniqueKeywords.Where(kw => !lower.Contains(kw)).ToList();
        var matchRatio = uniqueKeywords.Count > 0 ? (double)matchedKeywords.Count / uniqueKeywords.Count : 0;

        var skillPool = explicitSkills.Count > 0 ? explicitSkills : uniqueKeywords.Take(6).ToList();
        var matchedSkills = skillPool.Where(sk => lower.Contains(sk.ToLowerInvariant())).ToList();
        var missingSkills = skillPool.Where(sk => !lower.Contains(sk.ToLowerInvariant())).ToList();

        var skillsPct = skillPool.Count > 0
            ? (int)Math.Round((double)matchedSkills.Count / skillPool.Count * 100)
            : (int)Math.Round(matchRatio * 100);

        var hasExp = ExpRegex.IsMatch(cleanResume);
        var hasEdu = EduRegex.IsMatch(cleanResume);

        var experiencePct = hasExp
            ? Math.Min(100, Math.Max(55, (int)Math.Round(50 + matchRatio * 50)))
            : (int)Math.Round(matchRatio * 50);

        var educationPct = hasEdu ? 90 : 40;
        var relevancePct = (int)Math.Round(matchRatio * 100);

        var score = (int)Math.Round(30 + matchRatio * 65);
        if (cleanResume.Length >= 120 && matchedKeywords.Count >= 2)
        {
            score = Math.Min(96, score + 8);
        }
        if (matchedKeywords.Count == 0)
        {
            score = Math.Min(score, 42);
        }

        var passed = score >= minScore;
        var missingSummary = missingSkills.Count > 0
            ? string.Join(", ", missingSkills.Take(4))
            : string.Join(", ", missingKeywords.Take(4));

        var feedback = passed
            ? $"Matched {matchedSkills.Count} of {skillPool.Count} required skills; job keyword coverage {relevancePct}%. ({providerLabel})"
            : $"Matched {matchedSkills.Count} of {skillPool.Count} required skills; missing key requirements ({missingSummary}). ({providerLabel})";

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
                MissingSkills = missingSkills.Count > 0 ? missingSkills : missingKeywords.Take(5).ToList(),
                TotalRequired = skillPool.Count
            }
        );
    }

    public NotificationEntity BuildNotification(string userId, string title, string message, string type)
    {
        return new NotificationEntity
        {
            Id = $"notif-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Random.Shared.Next(1000, 9999)}",
            UserId = userId,
            Title = title,
            Message = message,
            Type = type,
            Read = false,
            CreatedAt = DateTime.UtcNow.ToString("O")
        };
    }
}

using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TalentAcquisition.Api.Models;

public class HistoryItem
{
    public int Step { get; set; }
    public string? Stage { get; set; }
    public string? Actor { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Timestamp { get; set; } = DateTime.UtcNow.ToString("O");
}

public class InternalNote
{
    public string Id { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public class AtsBreakdown
{
    public int? SkillsPct { get; set; }
    public int? ExperiencePct { get; set; }
    public int? EducationPct { get; set; }
    public int? RelevancePct { get; set; }
    public List<string> MatchedSkills { get; set; } = new();
    public List<string> MissingSkills { get; set; } = new();
    public int TotalRequired { get; set; }
}

public class VideoReviewInfo
{
    public string? ReviewerName { get; set; }
    public bool Approved { get; set; } = true;
    public string? ReviewedAt { get; set; }
}

public class InterviewDetails
{
    public string Stage { get; set; } = "TA";
    public string Status { get; set; } = "Scheduled";
    public string? Mode { get; set; }
    public string Date { get; set; } = string.Empty;
    public string Time { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string? Interviewer { get; set; }
    public string? ReviewerName { get; set; }
    public int? Rating { get; set; }
    public string? Notes { get; set; }
    public string? ProposedDate { get; set; }
    public string? ProposedTime { get; set; }
    public string? CandidateNote { get; set; }
    public string? Feedback { get; set; }
    public bool? Recommended { get; set; }
    public bool? Approved { get; set; }
    public string? UpdatedAt { get; set; }
}

public class FinalApprovalInfo
{
    public string ApprovedBy { get; set; } = string.Empty;
    public string ApprovedAt { get; set; } = string.Empty;
}

public class OfferLetter
{
    public string CandidateName { get; set; } = string.Empty;
    public string CandidateEmail { get; set; } = string.Empty;
    public string JobTitle { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string? EmploymentType { get; set; }
    public string Salary { get; set; } = string.Empty;
    public string StartDate { get; set; } = string.Empty;
    public string? ValidUntil { get; set; }
    public string Location { get; set; } = string.Empty;
    public string OperatorName { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public string? AdditionalTerms { get; set; }
    public string IssuedAt { get; set; } = string.Empty;
}

public class OfferNegotiationInfo
{
    public string RequestedSalary { get; set; } = string.Empty;
    public string Note { get; set; } = string.Empty;
    public string RequestedAt { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
}

public class ApplicationEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string JobId { get; set; } = string.Empty;
    public string CandidateId { get; set; } = string.Empty;
    public string CandidateName { get; set; } = string.Empty;
    public string CandidateEmail { get; set; } = string.Empty;
    public int CurrentStep { get; set; } = 4;
    public string Status { get; set; } = "AiEvaluated";
    public string ResumeText { get; set; } = string.Empty;
    public string? CvFileName { get; set; }
    [JsonIgnore]
    public string? CvFileBase64 { get; set; }
    public double AiScore { get; set; }
    public string AiFeedback { get; set; } = string.Empty;
    public AtsBreakdown? AiBreakdown { get; set; }
    public double? QuizScore { get; set; }
    public string? VideoUrl { get; set; }
    public int? VideoDurationSec { get; set; }
    public string? VideoFileName { get; set; }
    public string? VideoMimeType { get; set; }
    public string? VideoSubmissionMode { get; set; }
    [JsonIgnore]
    public string? VideoDataBase64 { get; set; }
    public VideoReviewInfo? VideoReview { get; set; }
    public InterviewDetails? TaInterview { get; set; }
    public InterviewDetails? HiringInterview { get; set; }
    public FinalApprovalInfo? FinalApproval { get; set; }
    public bool ForwardToHr { get; set; }
    public bool LmsEnrolled { get; set; }
    public bool OfferIssued { get; set; }
    public bool OfferAccepted { get; set; }
    public OfferLetter? OfferLetter { get; set; }
    public OfferNegotiationInfo? OfferNegotiation { get; set; }
    public List<InternalNote> InternalNotes { get; set; } = new();
    public List<HistoryItem> History { get; set; } = new();
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public class ApplyRequest
{
    public string? JobId { get; set; }
    public string? CandidateId { get; set; }
    public string? CandidateName { get; set; }
    public string? CandidateEmail { get; set; }
    public string? ResumeText { get; set; }
    public string? CvFileName { get; set; }
    public string? CvFileBase64 { get; set; }
}

public record OverrideScoreRequest(double NewScore, string? Reason);
public record RecalcAtsRequest(string? ActorName);
public record AddNoteRequest(string? Text, string? ActorName, string? AuthorName);
public record WorkflowActionRequest(string? Action, JsonElement Payload);

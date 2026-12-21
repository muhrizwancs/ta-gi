using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace TalentAcquisition.Api.Models;

public class AiConfigEntity
{
    [Key]
    public int Id { get; set; }
    public string Provider { get; set; } = "Gemini";
    public string CustomProviderName { get; set; } = string.Empty;
    public string Model { get; set; } = "gemini-2.5-flash";
    public string ApiUrl { get; set; } = "https://generativelanguage.googleapis.com/v1beta/openai/";
    public string ApiKey { get; set; } = string.Empty;
}

public class AiFeatureConfigEntity
{
    [Key]
    public string FeatureKey { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool Enabled { get; set; } = true;
    public string Provider { get; set; } = "Gemini";
    public string CustomProviderName { get; set; } = string.Empty;
    public string Model { get; set; } = "gemini-2.5-flash";
    public string ApiUrl { get; set; } = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
    public string ApiKey { get; set; } = string.Empty;
    public bool UseSharedKey { get; set; } = true;
    public bool FallbackToLocal { get; set; } = true;
    public double InputCostPerMillion { get; set; } = 0;
    public double OutputCostPerMillion { get; set; } = 0;
    public string UpdatedAt { get; set; } = DateTime.UtcNow.ToString("O");
    public string? UpdatedBy { get; set; }
}

public class AiUsageLogEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string FeatureKey { get; set; } = string.Empty;
    public string FeatureName { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string EndpointUsed { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public string? UserName { get; set; }
    public string? UserRole { get; set; }
    public int PromptTokens { get; set; }
    public int CompletionTokens { get; set; }
    public int TotalTokens { get; set; }
    public double EstimatedCostUsd { get; set; }
    public long LatencyMs { get; set; }
    public string Status { get; set; } = "Success";
    public bool IsFallback { get; set; }
    public string? Summary { get; set; }
    public string? ErrorMessage { get; set; }
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public class RoleEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public List<string> Permissions { get; set; } = new();
}

public class UserEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string Role { get; set; } = "Candidate";
    public string Department { get; set; } = "Applicant";
    public bool IsActive { get; set; } = true;
    public bool IsBlocked { get; set; } = false;
    public string? Phone { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? CvFileName { get; set; }
    public string? CvFileBase64 { get; set; }
    public string? CvText { get; set; }
    public string? CvUpdatedAt { get; set; }
    public List<string> AssignedPermissions { get; set; } = new();

    public UserDto ToSafeDto() => new()
    {
        Id = Id,
        Name = Name,
        Email = Email,
        Role = Role,
        Department = Department,
        IsActive = IsActive,
        IsBlocked = IsBlocked,
        Phone = Phone,
        Headline = Headline,
        Bio = Bio,
        CvFileName = CvFileName,
        CvText = CvText,
        CvUpdatedAt = CvUpdatedAt,
        HasCv = !string.IsNullOrWhiteSpace(CvFileName) || !string.IsNullOrWhiteSpace(CvText),
        AssignedPermissions = AssignedPermissions ?? new()
    };
}

public class UserDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public bool IsBlocked { get; set; }
    public string? Phone { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? CvFileName { get; set; }
    public string? CvText { get; set; }
    public string? CvUpdatedAt { get; set; }
    public bool HasCv { get; set; }
    public List<string> AssignedPermissions { get; set; } = new();
}

public class JobEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Department { get; set; } = "Engineering";
    public string? WorkMode { get; set; } = "Hybrid";
    public string Location { get; set; } = "Remote / Hybrid";
    public string Type { get; set; } = "Full-time";
    public string Description { get; set; } = string.Empty;
    public string Requirements { get; set; } = string.Empty;
    public List<string> Skills { get; set; } = new();
    public string SalaryRange { get; set; } = string.Empty;
    public string ClosingDate { get; set; } = string.Empty;
    public string? QuizId { get; set; }
    public double MinAiScore { get; set; } = 70;
    public string Status { get; set; } = "Published";
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
}

public class QuizQuestion
{
    public string Id { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public string? Type { get; set; } = "SingleChoice";
    public List<string> Options { get; set; } = new();
    public int Correct { get; set; }
    public List<int>? CorrectIndices { get; set; }
    public double? Marks { get; set; } = 1;
    public string? Difficulty { get; set; } = "Medium";
    public string? Category { get; set; }
    public string? Explanation { get; set; }
    public bool? AwaitingApproval { get; set; }
}

public class QuizEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string JobId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public string? Status { get; set; } = "Published";
    public int? DurationMinutes { get; set; } = 30;
    public double PassingScore { get; set; } = 60;
    public int? MaxAttempts { get; set; } = 1;
    public int? FocusLossThreshold { get; set; } = 3;
    public string? AvailableFrom { get; set; }
    public bool? ShuffleQuestions { get; set; } = false;
    public bool? ShuffleOptions { get; set; } = false;
    public bool? ShowResultsImmediately { get; set; } = true;
    public string? CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
    public int? AttemptsCount { get; set; } = 0;
    public List<QuizQuestion> Questions { get; set; } = new();
}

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
    [System.Text.Json.Serialization.JsonIgnore]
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
    [System.Text.Json.Serialization.JsonIgnore]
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

public class OfferNegotiationInfo
{
    public string RequestedSalary { get; set; } = string.Empty;
    public string Note { get; set; } = string.Empty;
    public string RequestedAt { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
}

public class LearningModuleEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Duration { get; set; } = string.Empty;
    public string? DueDate { get; set; }
    public List<string> AssignedRoles { get; set; } = new();
    public bool Completed { get; set; }
}

public class NotificationEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Type { get; set; } = "info";
    public bool Read { get; set; }
    public string CreatedAt { get; set; } = DateTime.UtcNow.ToString("O");
    public string? ActionTab { get; set; }
    public string? TargetType { get; set; }
    public string? TargetId { get; set; }
}

// Request DTOs
public record LoginRequest(string? Email, string? Password);
public record RegisterRequest(string? Name, string? Email, string? Password);
public record AiChatRequest(string? Message, string? CandidateId);
public record CreateUserRequest(string? Name, string? Email, string? Password, string? Role, string? Department);
public record UpdateUserRequest(string? Name, string? Role, string? Department);
public record QuizUploadRequest(string? Title, string? JobId, string? Content, string? Format);
public record MarkReadRequest(string? UserId, string? NotificationId = null);
public record OverrideScoreRequest(double NewScore, string? Reason);
public record RecalcAtsRequest(string? ActorName);
public record AddNoteRequest(string? Text, string? ActorName, string? AuthorName);
public record WorkflowActionRequest(string? Action, JsonElement Payload);
public record UpdateProfileRequest(string? UserId, string? Name, string? Phone, string? Headline, string? Bio);
public record UploadProfileCvRequest(string? UserId, string? CvFileName, string? CvFileBase64, string? ResumeText);
public record LearningModuleUpsertRequest(string? Title, string? Description, string? Duration, string? DueDate, List<string>? AssignedRoles, bool? Completed = null);

public class RecommendedRoleDto
{
    public string JobId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public double MinAiScore { get; set; }
    public double Score { get; set; }
    public bool Qualified { get; set; }
    public string Feedback { get; set; } = string.Empty;
    public List<string> MatchedSkills { get; set; } = new();
    public List<string> MissingSkills { get; set; } = new();
}

public class CreateJobRequest
{
    public string? Title { get; set; }
    public string? Department { get; set; }
    public string? WorkMode { get; set; }
    public string? Location { get; set; }
    public string? Type { get; set; }
    public string? Description { get; set; }
    public string? Requirements { get; set; }
    public List<string>? Skills { get; set; }
    public string? SalaryRange { get; set; }
    public string? ClosingDate { get; set; }
    public double? MinAiScore { get; set; }
    public string? QuizMode { get; set; }
    public string? SelectedQuizId { get; set; }
    public NewQuizInput? NewQuiz { get; set; }
    public string? Status { get; set; }
}

public class NewQuizInput
{
    public string? Title { get; set; }
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public string? Status { get; set; }
    public int? DurationMinutes { get; set; }
    public double? PassingScore { get; set; }
    public int? MaxAttempts { get; set; }
    public int? FocusLossThreshold { get; set; }
    public string? AvailableFrom { get; set; }
    public bool? ShuffleQuestions { get; set; }
    public bool? ShuffleOptions { get; set; }
    public bool? ShowResultsImmediately { get; set; }
    public List<QuizQuestion>? Questions { get; set; }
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

public class AiFeatureConfigDto
{
    public string FeatureKey { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool Enabled { get; set; } = true;
    public string Provider { get; set; } = "Gemini";
    public string CustomProviderName { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string ApiUrl { get; set; } = string.Empty;
    public bool HasApiKey { get; set; }
    public string MaskedApiKey { get; set; } = string.Empty;
    public bool UseSharedKey { get; set; } = true;
    public bool FallbackToLocal { get; set; } = true;
    public double InputCostPerMillion { get; set; }
    public double OutputCostPerMillion { get; set; }
    public string UpdatedAt { get; set; } = string.Empty;
    public string? UpdatedBy { get; set; }
}

public class SaveAiFeatureConfigRequest
{
    public string FeatureKey { get; set; } = string.Empty;
    public bool Enabled { get; set; } = true;
    public string Provider { get; set; } = "Gemini";
    public string? CustomProviderName { get; set; }
    public string Model { get; set; } = "gemini-2.5-flash";
    public string? ApiUrl { get; set; }
    public string? ApiKey { get; set; }
    public bool ClearApiKey { get; set; }
    public bool UseSharedKey { get; set; } = true;
    public bool FallbackToLocal { get; set; } = true;
    public double InputCostPerMillion { get; set; }
    public double OutputCostPerMillion { get; set; }
}

public class AiAccessUpdateRequest
{
    public List<UserAiAccessItem>? Users { get; set; }
    public List<RoleAiAccessItem>? Roles { get; set; }
}

public class UserAiAccessItem
{
    public string UserId { get; set; } = string.Empty;
    public bool CanAccessAiModels { get; set; }
    public bool CanAccessAiLogs { get; set; }
}

public class RoleAiAccessItem
{
    public string RoleId { get; set; } = string.Empty;
    public bool CanAccessAiModels { get; set; }
    public bool CanAccessAiLogs { get; set; }
}

public class AiAssistRequest
{
    public string? Prompt { get; set; }
    public string? Context { get; set; }
}


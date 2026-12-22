using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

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

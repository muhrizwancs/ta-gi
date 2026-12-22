using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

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

public record QuizUploadRequest(string? Title, string? JobId, string? Content, string? Format);

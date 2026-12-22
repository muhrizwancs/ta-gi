using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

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

public record LearningModuleUpsertRequest(
    string? Title,
    string? Description,
    string? Duration,
    string? DueDate,
    List<string>? AssignedRoles,
    bool? Completed = null
);

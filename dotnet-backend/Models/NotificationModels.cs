using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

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

public record MarkReadRequest(string? UserId, string? NotificationId = null);

using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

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

public record CreateUserRequest(string? Name, string? Email, string? Password, string? Role, string? Department);
public record UpdateUserRequest(string? Name, string? Role, string? Department);
public record UpdateProfileRequest(string? UserId, string? Name, string? Phone, string? Headline, string? Bio);
public record UploadProfileCvRequest(string? UserId, string? CvFileName, string? CvFileBase64, string? ResumeText);

using System.ComponentModel.DataAnnotations;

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

public record AiChatRequest(string? Message, string? CandidateId);
public class AiAssistRequest
{
    public string? Prompt { get; set; }
    public string? Context { get; set; }
}

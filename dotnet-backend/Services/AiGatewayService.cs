using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TalentAcquisition.Api.Data;
using TalentAcquisition.Api.Models;

namespace TalentAcquisition.Api.Services;

public record AiCallResult(
    bool UsedExternalApi,
    bool IsFallback,
    string Status,
    string? Content,
    string ProviderLabel,
    string ModelUsed,
    string EndpointUsed,
    int PromptTokens,
    int CompletionTokens,
    int TotalTokens,
    double EstimatedCostUsd,
    long LatencyMs,
    string? ErrorMessage
);

public record EffectiveAiConfig(
    string FeatureKey,
    string FeatureName,
    bool Enabled,
    string Provider,
    string CustomProviderName,
    string Model,
    string ApiUrl,
    string ApiKey,
    bool UseSharedKey,
    bool FallbackToLocal,
    double InputCostPerMillion,
    double OutputCostPerMillion
)
{
    public string ProviderLabel =>
        string.Equals(Provider, "Custom", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(CustomProviderName)
            ? CustomProviderName.Trim()
            : Provider;
}

public class AiGatewayService
{
    public const string PermAiModels = "ai_models";
    public const string PermAiLogs = "ai_logs";

    public const string FeatureChatbot = "chatbot";
    public const string FeatureAtsScoring = "ats_scoring";
    public const string FeatureJobMatching = "job_matching";

    private readonly IHttpClientFactory _httpClientFactory;

    public AiGatewayService(IHttpClientFactory httpClientFactory)
    {
        _httpClientFactory = httpClientFactory;
    }

    public static List<AiFeatureConfigEntity> BuildDefaultFeatureConfigs(AiConfigEntity? legacy)
    {
        var baseProvider = string.IsNullOrWhiteSpace(legacy?.Provider) ? "Gemini" : legacy!.Provider;
        var baseCustom = legacy?.CustomProviderName ?? string.Empty;
        var baseModel = string.IsNullOrWhiteSpace(legacy?.Model) ? "gemini-2.5-flash" : legacy!.Model;
        var baseUrl = string.IsNullOrWhiteSpace(legacy?.ApiUrl)
            ? GetDefaultEndpoint(baseProvider)
            : legacy!.ApiUrl;
        var now = DateTime.UtcNow.ToString("O");

        return new List<AiFeatureConfigEntity>
        {
            new()
            {
                FeatureKey = FeatureChatbot,
                DisplayName = "Ask Assistant Chatbot",
                Description = "Powers the floating bilingual (English & Roman Urdu) portal assistant widget.",
                Enabled = true,
                Provider = baseProvider,
                CustomProviderName = baseCustom,
                Model = baseModel,
                ApiUrl = NormalizeChatEndpoint(baseProvider, baseUrl),
                ApiKey = string.Empty,
                UseSharedKey = true,
                FallbackToLocal = true,
                InputCostPerMillion = GetDefaultInputCost(baseModel),
                OutputCostPerMillion = GetDefaultOutputCost(baseModel),
                UpdatedAt = now,
                UpdatedBy = "System"
            },
            new()
            {
                FeatureKey = FeatureAtsScoring,
                DisplayName = "ATS Resume Scoring",
                Description = "Evaluates candidate CVs against job requirements during application and ATS recalculation.",
                Enabled = true,
                Provider = baseProvider,
                CustomProviderName = baseCustom,
                Model = baseModel,
                ApiUrl = NormalizeChatEndpoint(baseProvider, baseUrl),
                ApiKey = string.Empty,
                UseSharedKey = true,
                FallbackToLocal = true,
                InputCostPerMillion = GetDefaultInputCost(baseModel),
                OutputCostPerMillion = GetDefaultOutputCost(baseModel),
                UpdatedAt = now,
                UpdatedBy = "System"
            },
            new()
            {
                FeatureKey = FeatureJobMatching,
                DisplayName = "Job Matching & Recommendations",
                Description = "Ranks published jobs for candidates and powers semantic vector search.",
                Enabled = true,
                Provider = "Local",
                CustomProviderName = string.Empty,
                Model = "local-semantic-embeddings",
                ApiUrl = string.Empty,
                ApiKey = string.Empty,
                UseSharedKey = false,
                FallbackToLocal = true,
                InputCostPerMillion = 0,
                OutputCostPerMillion = 0,
                UpdatedAt = now,
                UpdatedBy = "System"
            }
        };
    }

    public static string GetDefaultEndpoint(string provider) => provider switch
    {
        "Gemini" => "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "Groq" => "https://api.groq.com/openai/v1/chat/completions",
        "OpenAI" => "https://api.openai.com/v1/chat/completions",
        "Anthropic" => "https://api.anthropic.com/v1/messages",
        "Grok" => "https://api.x.ai/v1/chat/completions",
        "Local" => string.Empty,
        _ => "https://api.openai.com/v1/chat/completions"
    };

    public static string NormalizeChatEndpoint(string provider, string? rawUrl)
    {
        if (string.Equals(provider, "Local", StringComparison.OrdinalIgnoreCase))
            return string.Empty;
        if (string.Equals(provider, "Gemini", StringComparison.OrdinalIgnoreCase))
            return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
        if (string.IsNullOrWhiteSpace(rawUrl))
            return GetDefaultEndpoint(provider);
        var trimmed = rawUrl.Trim();
        if (string.Equals(provider, "Groq", StringComparison.OrdinalIgnoreCase) &&
            (trimmed.EndsWith("/openai/v1", StringComparison.OrdinalIgnoreCase) ||
             trimmed.EndsWith("/openai/v1/", StringComparison.OrdinalIgnoreCase)))
        {
            return trimmed.TrimEnd('/') + "/chat/completions";
        }
        return trimmed;
    }

    public static double GetDefaultInputCost(string model)
    {
        var m = (model ?? string.Empty).ToLowerInvariant();
        if (m.Contains("gemini-2.0-flash") || m.Contains("gemini-1.5-flash")) return 0;
        if (m.Contains("gemini-2.5-flash-lite")) return 0.10;
        if (m.Contains("gemini-2.5-flash")) return 0.30;
        if (m.Contains("gemini-2.5-pro")) return 1.25;
        if (m.Contains("qwen") || m.Contains("llama")) return 0;
        if (m.Contains("gpt-4o-mini")) return 0.15;
        if (m.Contains("gpt-4o")) return 2.50;
        if (m.Contains("claude")) return 3.00;
        if (m.Contains("grok")) return 2.00;
        return 0;
    }

    public static double GetDefaultOutputCost(string model)
    {
        var m = (model ?? string.Empty).ToLowerInvariant();
        if (m.Contains("gemini-2.0-flash") || m.Contains("gemini-1.5-flash")) return 0;
        if (m.Contains("gemini-2.5-flash-lite")) return 0.40;
        if (m.Contains("gemini-2.5-flash")) return 2.50;
        if (m.Contains("gemini-2.5-pro")) return 10.00;
        if (m.Contains("qwen") || m.Contains("llama")) return 0;
        if (m.Contains("gpt-4o-mini")) return 0.60;
        if (m.Contains("gpt-4o")) return 10.00;
        if (m.Contains("claude")) return 15.00;
        if (m.Contains("grok")) return 10.00;
        return 0;
    }

    public static string MaskApiKey(string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey)) return string.Empty;
        var clean = apiKey.Trim();
        if (clean.Length <= 4) return "••••";
        return $"••••{clean[^4..]}";
    }

    public static double CalculateCostUsd(int promptTokens, int completionTokens, double inputCostPerMillion, double outputCostPerMillion)
    {
        if (inputCostPerMillion <= 0 && outputCostPerMillion <= 0) return 0;
        var cost = (promptTokens / 1_000_000.0) * Math.Max(0, inputCostPerMillion)
                 + (completionTokens / 1_000_000.0) * Math.Max(0, outputCostPerMillion);
        return Math.Round(cost, 6);
    }

    public static int EstimateTokens(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return 0;
        return Math.Max(1, (int)Math.Ceiling(text.Length / 4.0));
    }

    public static bool ValidateEndpointUrl(string? url, out string? error)
    {
        error = null;
        if (string.IsNullOrWhiteSpace(url))
        {
            error = "API endpoint URL is required.";
            return false;
        }
        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri))
        {
            error = "Invalid API endpoint URL format.";
            return false;
        }
        if (!string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase))
        {
            error = "Only http:// or https:// endpoints are allowed.";
            return false;
        }
        var host = uri.Host.Trim().ToLowerInvariant();
        if (host == "localhost" || host == "127.0.0.1" || host == "::1" || host == "0.0.0.0" || host.EndsWith(".local"))
        {
            error = "Loopback or local hostnames are blocked for security reasons.";
            return false;
        }
        if (IPAddress.TryParse(host, out var ip))
        {
            if (IPAddress.IsLoopback(ip) || IsPrivateOrLinkLocal(ip))
            {
                error = "Private or link-local IP addresses are blocked for security reasons.";
                return false;
            }
        }
        return true;
    }

    private static bool IsPrivateOrLinkLocal(IPAddress ip)
    {
        if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal) return true;
        var bytes = ip.GetAddressBytes();
        if (bytes.Length == 4)
        {
            if (bytes[0] == 10) return true;
            if (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31) return true;
            if (bytes[0] == 192 && bytes[1] == 168) return true;
            if (bytes[0] == 169 && bytes[1] == 254) return true;
            if (bytes[0] == 127) return true;
        }
        return false;
    }

    public static bool IsSuperAdminUser(UserEntity? user)
    {
        if (user == null || user.IsBlocked || !user.IsActive) return false;
        return string.Equals(user.Role, "SuperAdmin", StringComparison.OrdinalIgnoreCase)
            && string.Equals(user.Email.Trim(), DbSeeder.SuperAdminEmail, StringComparison.OrdinalIgnoreCase);
    }

    public static async Task<UserEntity?> ResolveCallerAsync(HttpRequest request, AppDbContext db)
    {
        var userId = request.Headers["X-User-Id"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(userId))
        {
            userId = request.Query["userId"].FirstOrDefault();
        }
        if (string.IsNullOrWhiteSpace(userId)) return null;
        return await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Trim())
            .Select(u => new UserEntity
            {
                Id = u.Id,
                Name = u.Name,
                Email = u.Email,
                Role = u.Role,
                Department = u.Department,
                IsActive = u.IsActive,
                IsBlocked = u.IsBlocked
            })
            .FirstOrDefaultAsync();
    }

    public static async Task<bool> UserHasPermissionAsync(UserEntity? user, string permission, AppDbContext db)
    {
        if (user == null || user.IsBlocked || !user.IsActive) return false;
        if (IsSuperAdminUser(user)) return true;
        var role = await db.Roles.AsNoTracking()
            .FirstOrDefaultAsync(r => r.Name.ToLower() == user.Role.ToLower());
        return role?.Permissions != null && role.Permissions.Contains(permission);
    }

    public static AiFeatureConfigDto ToDto(AiFeatureConfigEntity entity, bool sharedKeyAvailable)
    {
        var hasOwnKey = !string.IsNullOrWhiteSpace(entity.ApiKey);
        return new AiFeatureConfigDto
        {
            FeatureKey = entity.FeatureKey,
            DisplayName = entity.DisplayName,
            Description = entity.Description,
            Enabled = entity.Enabled,
            Provider = entity.Provider,
            CustomProviderName = entity.CustomProviderName,
            Model = entity.Model,
            ApiUrl = entity.ApiUrl,
            HasApiKey = hasOwnKey || (entity.UseSharedKey && sharedKeyAvailable),
            MaskedApiKey = hasOwnKey
                ? MaskApiKey(entity.ApiKey)
                : (entity.UseSharedKey && sharedKeyAvailable ? "Using shared key" : string.Empty),
            UseSharedKey = entity.UseSharedKey,
            FallbackToLocal = entity.FallbackToLocal,
            InputCostPerMillion = entity.InputCostPerMillion,
            OutputCostPerMillion = entity.OutputCostPerMillion,
            UpdatedAt = entity.UpdatedAt,
            UpdatedBy = entity.UpdatedBy
        };
    }

    public async Task<EffectiveAiConfig> GetEffectiveConfigAsync(AppDbContext db, string featureKey)
    {
        var feature = await db.AiFeatureConfigs.AsNoTracking()
            .FirstOrDefaultAsync(f => f.FeatureKey == featureKey);
        var legacy = await db.AiConfigs.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync();

        if (feature == null)
        {
            var fallbackProvider = string.IsNullOrWhiteSpace(legacy?.Provider) ? "Gemini" : legacy!.Provider;
            var fallbackModel = string.IsNullOrWhiteSpace(legacy?.Model) ? "gemini-2.5-flash" : legacy!.Model;
            return new EffectiveAiConfig(
                FeatureKey: featureKey,
                FeatureName: featureKey,
                Enabled: true,
                Provider: fallbackProvider,
                CustomProviderName: legacy?.CustomProviderName ?? string.Empty,
                Model: fallbackModel,
                ApiUrl: NormalizeChatEndpoint(fallbackProvider, legacy?.ApiUrl),
                ApiKey: legacy?.ApiKey ?? string.Empty,
                UseSharedKey: true,
                FallbackToLocal: true,
                InputCostPerMillion: GetDefaultInputCost(fallbackModel),
                OutputCostPerMillion: GetDefaultOutputCost(fallbackModel)
            );
        }

        var resolvedKey = !string.IsNullOrWhiteSpace(feature.ApiKey)
            ? feature.ApiKey
            : (feature.UseSharedKey ? (legacy?.ApiKey ?? string.Empty) : string.Empty);

        return new EffectiveAiConfig(
            FeatureKey: feature.FeatureKey,
            FeatureName: feature.DisplayName,
            Enabled: feature.Enabled,
            Provider: feature.Provider,
            CustomProviderName: feature.CustomProviderName,
            Model: feature.Model,
            ApiUrl: NormalizeChatEndpoint(feature.Provider, feature.ApiUrl),
            ApiKey: resolvedKey,
            UseSharedKey: feature.UseSharedKey,
            FallbackToLocal: feature.FallbackToLocal,
            InputCostPerMillion: feature.InputCostPerMillion,
            OutputCostPerMillion: feature.OutputCostPerMillion
        );
    }

    public async Task<AiCallResult> CallAsync(
        EffectiveAiConfig cfg,
        string systemPrompt,
        string userPrompt,
        double temperature = 0.4,
        int maxTokens = 400,
        int timeoutSeconds = 20)
    {
        var sw = Stopwatch.StartNew();
        var promptEstimate = EstimateTokens(systemPrompt) + EstimateTokens(userPrompt);

        if (!cfg.Enabled || string.Equals(cfg.Provider, "Local", StringComparison.OrdinalIgnoreCase))
        {
            sw.Stop();
            return new AiCallResult(
                UsedExternalApi: false,
                IsFallback: false,
                Status: "Local",
                Content: null,
                ProviderLabel: "Local",
                ModelUsed: "local-semantic-embeddings (bge-micro-v2)",
                EndpointUsed: "local",
                PromptTokens: promptEstimate,
                CompletionTokens: 0,
                TotalTokens: promptEstimate,
                EstimatedCostUsd: 0,
                LatencyMs: sw.ElapsedMilliseconds,
                ErrorMessage: null
            );
        }

        if (string.IsNullOrWhiteSpace(cfg.ApiKey))
        {
            sw.Stop();
            return new AiCallResult(
                UsedExternalApi: false,
                IsFallback: cfg.FallbackToLocal,
                Status: cfg.FallbackToLocal ? "Fallback" : "Error",
                Content: null,
                ProviderLabel: cfg.ProviderLabel,
                ModelUsed: cfg.Model,
                EndpointUsed: cfg.ApiUrl,
                PromptTokens: promptEstimate,
                CompletionTokens: 0,
                TotalTokens: promptEstimate,
                EstimatedCostUsd: 0,
                LatencyMs: sw.ElapsedMilliseconds,
                ErrorMessage: "No API key configured for this feature."
            );
        }

        if (!ValidateEndpointUrl(cfg.ApiUrl, out var urlError))
        {
            sw.Stop();
            return new AiCallResult(
                UsedExternalApi: false,
                IsFallback: cfg.FallbackToLocal,
                Status: cfg.FallbackToLocal ? "Fallback" : "Error",
                Content: null,
                ProviderLabel: cfg.ProviderLabel,
                ModelUsed: cfg.Model,
                EndpointUsed: cfg.ApiUrl,
                PromptTokens: promptEstimate,
                CompletionTokens: 0,
                TotalTokens: promptEstimate,
                EstimatedCostUsd: 0,
                LatencyMs: sw.ElapsedMilliseconds,
                ErrorMessage: urlError
            );
        }

        try
        {
            using var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);

            HttpResponseMessage response;
            bool isAnthropic = string.Equals(cfg.Provider, "Anthropic", StringComparison.OrdinalIgnoreCase)
                || cfg.ApiUrl.Contains("api.anthropic.com", StringComparison.OrdinalIgnoreCase);

            if (isAnthropic)
            {
                using var reqMsg = new HttpRequestMessage(HttpMethod.Post, cfg.ApiUrl);
                reqMsg.Headers.Add("x-api-key", cfg.ApiKey);
                reqMsg.Headers.Add("anthropic-version", "2023-06-01");
                var body = new
                {
                    model = cfg.Model,
                    system = systemPrompt,
                    messages = new[] { new { role = "user", content = userPrompt } },
                    max_tokens = maxTokens,
                    temperature
                };
                reqMsg.Content = JsonContent.Create(body);
                response = await client.SendAsync(reqMsg);
            }
            else
            {
                using var reqMsg = new HttpRequestMessage(HttpMethod.Post, cfg.ApiUrl);
                reqMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cfg.ApiKey);
                var body = new
                {
                    model = cfg.Model,
                    messages = new object[]
                    {
                        new { role = "system", content = systemPrompt },
                        new { role = "user", content = userPrompt }
                    },
                    temperature,
                    max_tokens = maxTokens
                };
                reqMsg.Content = JsonContent.Create(body);
                response = await client.SendAsync(reqMsg);
            }

            sw.Stop();
            var rawBody = await response.Content.ReadAsStringAsync();

            if (!response.IsSuccessStatusCode)
            {
                var snippet = rawBody.Length > 220 ? rawBody[..220] : rawBody;
                return new AiCallResult(
                    UsedExternalApi: true,
                    IsFallback: cfg.FallbackToLocal,
                    Status: cfg.FallbackToLocal ? "Fallback" : "Error",
                    Content: null,
                    ProviderLabel: cfg.ProviderLabel,
                    ModelUsed: cfg.Model,
                    EndpointUsed: cfg.ApiUrl,
                    PromptTokens: promptEstimate,
                    CompletionTokens: 0,
                    TotalTokens: promptEstimate,
                    EstimatedCostUsd: 0,
                    LatencyMs: sw.ElapsedMilliseconds,
                    ErrorMessage: $"HTTP {(int)response.StatusCode}: {snippet}"
                );
            }

            using var doc = JsonDocument.Parse(rawBody);
            var root = doc.RootElement;
            string? content = null;
            int promptTokens = 0;
            int completionTokens = 0;
            int totalTokens = 0;

            if (isAnthropic)
            {
                if (root.TryGetProperty("content", out var blocks) && blocks.ValueKind == JsonValueKind.Array)
                {
                    foreach (var b in blocks.EnumerateArray())
                    {
                        if (b.TryGetProperty("text", out var txt))
                        {
                            content = (content ?? string.Empty) + txt.GetString();
                        }
                    }
                }
                if (root.TryGetProperty("usage", out var usage))
                {
                    if (usage.TryGetProperty("input_tokens", out var inp)) promptTokens = inp.GetInt32();
                    if (usage.TryGetProperty("output_tokens", out var outp)) completionTokens = outp.GetInt32();
                    totalTokens = promptTokens + completionTokens;
                }
            }
            else
            {
                if (root.TryGetProperty("choices", out var choices) && choices.ValueKind == JsonValueKind.Array && choices.GetArrayLength() > 0)
                {
                    var first = choices[0];
                    if (first.TryGetProperty("message", out var msg) && msg.TryGetProperty("content", out var c))
                    {
                        content = c.GetString();
                    }
                }
                if (root.TryGetProperty("usage", out var usage))
                {
                    if (usage.TryGetProperty("prompt_tokens", out var pt)) promptTokens = pt.GetInt32();
                    if (usage.TryGetProperty("completion_tokens", out var ct)) completionTokens = ct.GetInt32();
                    if (usage.TryGetProperty("total_tokens", out var tt)) totalTokens = tt.GetInt32();
                }
            }

            if (promptTokens == 0) promptTokens = promptEstimate;
            if (completionTokens == 0 && !string.IsNullOrWhiteSpace(content)) completionTokens = EstimateTokens(content);
            if (totalTokens == 0) totalTokens = promptTokens + completionTokens;

            var cost = CalculateCostUsd(promptTokens, completionTokens, cfg.InputCostPerMillion, cfg.OutputCostPerMillion);

            return new AiCallResult(
                UsedExternalApi: true,
                IsFallback: false,
                Status: string.IsNullOrWhiteSpace(content) ? "Fallback" : "Success",
                Content: content,
                ProviderLabel: cfg.ProviderLabel,
                ModelUsed: cfg.Model,
                EndpointUsed: cfg.ApiUrl,
                PromptTokens: promptTokens,
                CompletionTokens: completionTokens,
                TotalTokens: totalTokens,
                EstimatedCostUsd: cost,
                LatencyMs: sw.ElapsedMilliseconds,
                ErrorMessage: string.IsNullOrWhiteSpace(content) ? "Provider returned an empty response." : null
            );
        }
        catch (Exception ex)
        {
            sw.Stop();
            return new AiCallResult(
                UsedExternalApi: true,
                IsFallback: cfg.FallbackToLocal,
                Status: cfg.FallbackToLocal ? "Fallback" : "Error",
                Content: null,
                ProviderLabel: cfg.ProviderLabel,
                ModelUsed: cfg.Model,
                EndpointUsed: cfg.ApiUrl,
                PromptTokens: promptEstimate,
                CompletionTokens: 0,
                TotalTokens: promptEstimate,
                EstimatedCostUsd: 0,
                LatencyMs: sw.ElapsedMilliseconds,
                ErrorMessage: ex.Message
            );
        }
    }

    public async Task LogUsageAsync(
        AppDbContext db,
        EffectiveAiConfig cfg,
        AiCallResult result,
        UserEntity? actor,
        string summary,
        int? overrideCompletionTokens = null)
    {
        try
        {
            var completion = overrideCompletionTokens ?? result.CompletionTokens;
            var total = result.PromptTokens + completion;
            if (result.UsedExternalApi && !result.IsFallback && result.TotalTokens > 0)
            {
                total = result.TotalTokens;
            }
            var cost = result.IsFallback || string.Equals(result.Status, "Local", StringComparison.OrdinalIgnoreCase)
                ? 0
                : CalculateCostUsd(result.PromptTokens, completion, cfg.InputCostPerMillion, cfg.OutputCostPerMillion);

            db.AiUsageLogs.Add(new AiUsageLogEntity
            {
                Id = $"ailog-{Guid.NewGuid():N}",
                FeatureKey = cfg.FeatureKey,
                FeatureName = cfg.FeatureName,
                Provider = result.ProviderLabel,
                Model = result.ModelUsed,
                EndpointUsed = result.EndpointUsed,
                UserId = actor?.Id,
                UserName = actor?.Name ?? "System",
                UserRole = actor?.Role ?? "System",
                PromptTokens = result.PromptTokens,
                CompletionTokens = completion,
                TotalTokens = total,
                EstimatedCostUsd = cost,
                LatencyMs = result.LatencyMs,
                Status = result.Status,
                IsFallback = result.IsFallback,
                Summary = summary.Length > 260 ? summary[..260] : summary,
                ErrorMessage = result.ErrorMessage,
                CreatedAt = DateTime.UtcNow.ToString("O")
            });
            await db.SaveChangesAsync();
        }
        catch
        {
            // Logging must never break primary hiring workflows
        }
    }
}

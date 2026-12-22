using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using TalentAcquisition.Api.Data;
using TalentAcquisition.Api.Models;
using TalentAcquisition.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 104_857_600; // 100 MB for CV and Video uploads
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=(localdb)\\MSSQLLocalDB;Database=TalentAcquisitionPlatform;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";
var explicitProvider = builder.Configuration["Database:Provider"] ?? Environment.GetEnvironmentVariable("DATABASE_PROVIDER");
var useSqlite = string.Equals(explicitProvider, "Sqlite", StringComparison.OrdinalIgnoreCase)
    || (!OperatingSystem.IsWindows() && connectionString.Contains("(localdb)", StringComparison.OrdinalIgnoreCase));

builder.Services.AddDbContext<AppDbContext>(options =>
{
    if (useSqlite)
    {
        var sqlitePath = Path.Combine(builder.Environment.ContentRootPath, "talent_acquisition.db");
        options.UseSqlite($"Data Source={sqlitePath}");
    }
    else
    {
        options.UseSqlServer(connectionString);
    }
});

builder.Services.AddHttpClient();
builder.Services.AddSingleton<CvTextExtractorService>();
builder.Services.AddSingleton<LocalVectorSearchService>();
builder.Services.AddSingleton<AtsEvaluatorService>();
builder.Services.AddSingleton<AiGatewayService>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await DbSeeder.SeedAsync(db, app.Configuration);
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseInit");
        logger.LogWarning(ex, "Database initialization warning (will retry on incoming requests if SQL Server is starting): {Message}", ex.Message);
    }
}

app.UseCors();

// Serve built React frontend from wwwroot or ../dist if available
var wwwrootPath = Path.Combine(app.Environment.ContentRootPath, "wwwroot");
var parentDistPath = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "dist"));
string? spaStaticRoot = File.Exists(Path.Combine(wwwrootPath, "index.html"))
    ? wwwrootPath
    : (File.Exists(Path.Combine(parentDistPath, "index.html")) ? parentDistPath : null);

if (spaStaticRoot != null)
{
    var fileProvider = new PhysicalFileProvider(spaStaticRoot);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = fileProvider });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = fileProvider });
}

// Helpers for reading dynamic JsonElement payload properties safely
static string? GetStr(JsonElement el, string prop)
{
    if (el.ValueKind != JsonValueKind.Object) return null;
    foreach (var p in el.EnumerateObject())
    {
        if (string.Equals(p.Name, prop, StringComparison.OrdinalIgnoreCase))
        {
            return p.Value.ValueKind switch
            {
                JsonValueKind.String => p.Value.GetString(),
                JsonValueKind.Number => p.Value.GetRawText(),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                _ => null
            };
        }
    }
    return null;
}

static bool? GetBool(JsonElement el, string prop)
{
    if (el.ValueKind != JsonValueKind.Object) return null;
    foreach (var p in el.EnumerateObject())
    {
        if (string.Equals(p.Name, prop, StringComparison.OrdinalIgnoreCase))
        {
            if (p.Value.ValueKind == JsonValueKind.True) return true;
            if (p.Value.ValueKind == JsonValueKind.False) return false;
            if (p.Value.ValueKind == JsonValueKind.String && bool.TryParse(p.Value.GetString(), out var b)) return b;
        }
    }
    return null;
}

static double? GetDouble(JsonElement el, string prop)
{
    if (el.ValueKind != JsonValueKind.Object) return null;
    foreach (var p in el.EnumerateObject())
    {
        if (string.Equals(p.Name, prop, StringComparison.OrdinalIgnoreCase))
        {
            if (p.Value.ValueKind == JsonValueKind.Number && p.Value.TryGetDouble(out var d)) return d;
            if (p.Value.ValueKind == JsonValueKind.String && double.TryParse(p.Value.GetString(), out var ds)) return ds;
        }
    }
    return null;
}

static int? GetInt(JsonElement el, string prop)
{
    var d = GetDouble(el, prop);
    return d.HasValue ? (int)Math.Round(d.Value) : null;
}

static IQueryable<UserDto> SelectUserDto(IQueryable<UserEntity> query) =>
    query.Select(u => new UserDto
    {
        Id = u.Id,
        Name = u.Name,
        Email = u.Email,
        Role = u.Role,
        Department = u.Department,
        IsActive = u.IsActive,
        IsBlocked = u.IsBlocked,
        Phone = u.Phone,
        Headline = u.Headline,
        Bio = u.Bio,
        CvFileName = u.CvFileName,
        CvText = u.CvText,
        CvUpdatedAt = u.CvUpdatedAt,
        HasCv = (u.CvFileName != null && u.CvFileName != "") || (u.CvText != null && u.CvText != "")
    });

static IQueryable<ApplicationEntity> SelectAppMetadata(IQueryable<ApplicationEntity> query) =>
    query.Select(a => new ApplicationEntity
    {
        Id = a.Id,
        JobId = a.JobId,
        CandidateId = a.CandidateId,
        CandidateName = a.CandidateName,
        CandidateEmail = a.CandidateEmail,
        CurrentStep = a.CurrentStep,
        Status = a.Status,
        ResumeText = a.ResumeText,
        CvFileName = a.CvFileName,
        AiScore = a.AiScore,
        AiFeedback = a.AiFeedback,
        AiBreakdown = a.AiBreakdown,
        QuizScore = a.QuizScore,
        VideoUrl = a.VideoUrl,
        VideoDurationSec = a.VideoDurationSec,
        VideoFileName = a.VideoFileName,
        VideoMimeType = a.VideoMimeType,
        VideoSubmissionMode = a.VideoSubmissionMode,
        VideoReview = a.VideoReview,
        TaInterview = a.TaInterview,
        HiringInterview = a.HiringInterview,
        FinalApproval = a.FinalApproval,
        ForwardToHr = a.ForwardToHr,
        LmsEnrolled = a.LmsEnrolled,
        OfferIssued = a.OfferIssued,
        OfferAccepted = a.OfferAccepted,
        OfferLetter = a.OfferLetter,
        OfferNegotiation = a.OfferNegotiation,
        InternalNotes = a.InternalNotes,
        History = a.History,
        CreatedAt = a.CreatedAt
    });

static void AttachAppMetadataModified(AppDbContext db, ApplicationEntity appItem, bool videoDataChanged = false)
{
    var entry = db.Applications.Attach(appItem);
    entry.State = EntityState.Unchanged;
    foreach (var prop in entry.Properties)
    {
        if (prop.Metadata.IsPrimaryKey()) continue;
        var name = prop.Metadata.Name;
        if (name == nameof(ApplicationEntity.CvFileBase64)) continue;
        if (name == nameof(ApplicationEntity.VideoDataBase64) && !videoDataChanged) continue;
        prop.IsModified = true;
    }
}

// ==================== HEALTH ====================
app.MapGet("/api/health", () => Results.Ok(new
{
    status = "healthy",
    backend = "ASP.NET Core 11 (.NET)",
    database = useSqlite ? "SQLite (ASP.NET Core 11 + EF Core 10)" : "SQL Server (ASP.NET Core 11 + EF Core 10)",
    sdkVersion = Environment.Version.ToString(),
    timestamp = DateTime.UtcNow.ToString("O")
}));

// ==================== AUTHENTICATION ====================
app.MapPost("/api/auth/login", async (LoginRequest req, AppDbContext db) =>
{
    var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
    var password = req.Password ?? string.Empty;
    if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(password))
    {
        return Results.BadRequest(new { error = "Email and password are required" });
    }

    var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
    if (user == null || user.Password != password)
    {
        return Results.Json(new { error = "Invalid email or password" }, statusCode: 401);
    }
    if (user.IsBlocked)
    {
        return Results.Json(new { error = "Your account has been blocked by the Super Admin." }, statusCode: 403);
    }

    return Results.Ok(new { success = true, user = user.ToSafeDto() });
});

app.MapPost("/api/auth/register", async (RegisterRequest req, AppDbContext db) =>
{
    var cleanName = (req.Name ?? string.Empty).Trim();
    var cleanEmail = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
    var cleanPassword = req.Password ?? string.Empty;

    if (string.IsNullOrEmpty(cleanName) || string.IsNullOrEmpty(cleanEmail) || string.IsNullOrEmpty(cleanPassword))
    {
        return Results.BadRequest(new { error = "Full name, email, and password are required" });
    }
    if (cleanEmail == DbSeeder.SuperAdminEmail)
    {
        return Results.BadRequest(new { error = "This email is reserved" });
    }
    if (await db.Users.AnyAsync(u => u.Email.ToLower() == cleanEmail))
    {
        return Results.BadRequest(new { error = "Email already registered" });
    }

    var newUser = new UserEntity
    {
        Id = $"user-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        Name = cleanName,
        Email = cleanEmail,
        Password = cleanPassword,
        Role = "Candidate",
        Department = "Applicant",
        IsActive = true,
        IsBlocked = false
    };
    db.Users.Add(newUser);
    await db.SaveChangesAsync();

    return Results.Ok(new { success = true, user = newUser.ToSafeDto() });
});

app.MapGet("/api/auth/me", async (string? userId, AppDbContext db) =>
{
    var cleanId = (userId ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(cleanId))
    {
        return Results.Json(new { error = "Not authenticated" }, statusCode: 401);
    }
    var user = await SelectUserDto(db.Users.AsNoTracking().Where(u => u.Id == cleanId)).FirstOrDefaultAsync();
    if (user == null)
    {
        return Results.Json(new { error = "Session user not found" }, statusCode: 401);
    }
    if (user.IsBlocked)
    {
        return Results.Json(new { error = "Your account has been blocked by the Super Admin." }, statusCode: 403);
    }
    return Results.Ok(new { success = true, user });
});

// ==================== AI SETTINGS & CHAT ====================
app.MapGet("/api/ai-settings", async (AppDbContext db) =>
{
    var cfg = await db.AiConfigs.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync() ?? new AiConfigEntity();
    return Results.Ok(cfg);
});

app.MapPost("/api/ai-settings", async (AiConfigEntity incoming, AppDbContext db) =>
{
    var cfg = await db.AiConfigs.OrderBy(c => c.Id).FirstOrDefaultAsync();
    if (cfg == null)
    {
        cfg = new AiConfigEntity
        {
            Provider = incoming.Provider,
            CustomProviderName = incoming.CustomProviderName,
            Model = incoming.Model,
            ApiUrl = incoming.ApiUrl,
            ApiKey = incoming.ApiKey
        };
        db.AiConfigs.Add(cfg);
    }
    else
    {
        cfg.Provider = incoming.Provider;
        cfg.CustomProviderName = incoming.CustomProviderName;
        cfg.Model = incoming.Model;
        cfg.ApiUrl = incoming.ApiUrl;
        cfg.ApiKey = incoming.ApiKey;
    }
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, aiConfig = cfg });
});

app.MapGet("/api/ai-models", async (HttpRequest httpReq, AppDbContext db) =>
{
    try
    {
        await DbSeeder.EnsureAiSchemaAsync(db);
        var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);
        if (!await AiGatewayService.UserHasPermissionAsync(caller, AiGatewayService.PermAiModels, db))
        {
            return Results.Json(new { error = "You do not have permission to access AI Models." }, statusCode: 403);
        }

        var legacy = await db.AiConfigs.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync();
        var sharedKeyAvailable = !string.IsNullOrWhiteSpace(legacy?.ApiKey);
        var features = await db.AiFeatureConfigs.AsNoTracking().ToListAsync();
        if (features.Count == 0)
        {
            var defaults = AiGatewayService.BuildDefaultFeatureConfigs(legacy);
            db.AiFeatureConfigs.AddRange(defaults);
            await db.SaveChangesAsync();
            features = defaults;
        }

        var orderedKeys = new[]
        {
            AiGatewayService.FeatureChatbot,
            AiGatewayService.FeatureAtsScoring,
            AiGatewayService.FeatureJobMatching
        };
        var ordered = features
            .Where(f => f.FeatureKey != "interview_assist")
            .OrderBy(f => {
                var idx = Array.IndexOf(orderedKeys, f.FeatureKey);
                return idx >= 0 ? idx : 99;
            })
            .Select(f => AiGatewayService.ToDto(f, sharedKeyAvailable))
            .ToList();

        return Results.Ok(new
        {
            sharedKeyAvailable,
            sharedProvider = legacy?.Provider ?? "Gemini",
            sharedMaskedKey = AiGatewayService.MaskApiKey(legacy?.ApiKey),
            features = ordered
        });
    }
    catch (Exception ex)
    {
        return Results.Json(new { error = $"Failed to load AI models: {ex.Message}" }, statusCode: 500);
    }
});

app.MapPut("/api/ai-models/{featureKey}", async (string featureKey, SaveAiFeatureConfigRequest req, HttpRequest httpReq, AppDbContext db) =>
{
    var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);
    if (!await AiGatewayService.UserHasPermissionAsync(caller, AiGatewayService.PermAiModels, db))
    {
        return Results.Json(new { error = "You do not have permission to modify AI Models." }, statusCode: 403);
    }

    var existing = await db.AiFeatureConfigs.FirstOrDefaultAsync(f => f.FeatureKey == featureKey);
    if (existing == null) return Results.NotFound(new { error = "AI feature configuration not found." });

    var provider = string.IsNullOrWhiteSpace(req.Provider) ? "Gemini" : req.Provider.Trim();
    var normalizedUrl = AiGatewayService.NormalizeChatEndpoint(provider, req.ApiUrl);
    if (!string.Equals(provider, "Local", StringComparison.OrdinalIgnoreCase))
    {
        if (!AiGatewayService.ValidateEndpointUrl(normalizedUrl, out var urlError))
        {
            return Results.BadRequest(new { error = urlError });
        }
    }

    existing.Enabled = req.Enabled;
    existing.Provider = provider;
    existing.CustomProviderName = (req.CustomProviderName ?? string.Empty).Trim();
    existing.Model = string.IsNullOrWhiteSpace(req.Model) ? "gemini-2.5-flash" : req.Model.Trim();
    existing.ApiUrl = normalizedUrl;
    existing.UseSharedKey = req.UseSharedKey;
    existing.FallbackToLocal = req.FallbackToLocal;
    existing.InputCostPerMillion = Math.Max(0, req.InputCostPerMillion);
    existing.OutputCostPerMillion = Math.Max(0, req.OutputCostPerMillion);
    existing.UpdatedAt = DateTime.UtcNow.ToString("O");
    existing.UpdatedBy = caller?.Name ?? "SuperAdmin";

    if (req.ClearApiKey)
    {
        existing.ApiKey = string.Empty;
    }
    else if (!string.IsNullOrWhiteSpace(req.ApiKey))
    {
        existing.ApiKey = req.ApiKey.Trim();
        existing.UseSharedKey = false;
    }

    await db.SaveChangesAsync();
    var legacy = await db.AiConfigs.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync();
    return Results.Ok(new
    {
        success = true,
        feature = AiGatewayService.ToDto(existing, !string.IsNullOrWhiteSpace(legacy?.ApiKey))
    });
});

app.MapPost("/api/ai-models/{featureKey}/test", async (string featureKey, HttpRequest httpReq, AppDbContext db, AiGatewayService aiGateway, LocalVectorSearchService vectorSearch) =>
{
    var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);
    if (!await AiGatewayService.UserHasPermissionAsync(caller, AiGatewayService.PermAiModels, db))
    {
        return Results.Json(new { error = "You do not have permission to test AI Models." }, statusCode: 403);
    }

    var cfg = await aiGateway.GetEffectiveConfigAsync(db, featureKey);
    var res = await aiGateway.CallAsync(
        cfg,
        "You are verifying connectivity for Faysal Bank Talent Acquisition Platform. Reply with one short sentence confirming the model is active.",
        "Ping connectivity check.",
        temperature: 0,
        maxTokens: 40,
        timeoutSeconds: 15
    );

    var effectiveCompletion = res.UsedExternalApi && !res.IsFallback ? res.CompletionTokens : 12;
    var effectiveTotal = res.UsedExternalApi && !res.IsFallback && res.TotalTokens > 0
        ? res.TotalTokens
        : res.PromptTokens + effectiveCompletion;

    await aiGateway.LogUsageAsync(
        db,
        cfg,
        res,
        caller,
        $"Model connection test ({cfg.FeatureName})",
        overrideCompletionTokens: res.UsedExternalApi && !res.IsFallback ? null : effectiveCompletion
    );

    return Results.Ok(new
    {
        success = res.Status == "Success" || res.Status == "Local",
        status = res.Status,
        isFallback = res.IsFallback,
        provider = res.ProviderLabel,
        model = res.ModelUsed,
        promptTokens = res.PromptTokens,
        completionTokens = effectiveCompletion,
        totalTokens = effectiveTotal,
        latencyMs = res.LatencyMs,
        reply = res.Content ?? (res.Status == "Local" ? $"Local vector search ({vectorSearch.EngineName}) is active and ready (0 external tokens)." : null),
        error = res.ErrorMessage
    });
});

app.MapGet("/api/ai-logs", async (
    string? feature,
    string? provider,
    string? status,
    string? search,
    int? days,
    int? limit,
    HttpRequest httpReq,
    AppDbContext db) =>
{
    try
    {
        await DbSeeder.EnsureAiSchemaAsync(db);
        var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);
        if (!await AiGatewayService.UserHasPermissionAsync(caller, AiGatewayService.PermAiLogs, db))
        {
            return Results.Json(new { error = "You do not have permission to view Model Logs." }, statusCode: 403);
        }

        var allLogs = await db.AiUsageLogs.AsNoTracking().ToListAsync();
    var filtered = allLogs.AsEnumerable();

    if (days.HasValue && days.Value > 0)
    {
        var cutoff = DateTime.UtcNow.AddDays(-days.Value);
        filtered = filtered.Where(l => DateTime.TryParse(l.CreatedAt, out var dt) && dt.ToUniversalTime() >= cutoff);
    }
    if (!string.IsNullOrWhiteSpace(feature) && feature != "All")
    {
        filtered = filtered.Where(l => string.Equals(l.FeatureKey, feature, StringComparison.OrdinalIgnoreCase));
    }
    if (!string.IsNullOrWhiteSpace(provider) && provider != "All")
    {
        filtered = filtered.Where(l => string.Equals(l.Provider, provider, StringComparison.OrdinalIgnoreCase));
    }
    if (!string.IsNullOrWhiteSpace(status) && status != "All")
    {
        filtered = filtered.Where(l => string.Equals(l.Status, status, StringComparison.OrdinalIgnoreCase));
    }
    if (!string.IsNullOrWhiteSpace(search))
    {
        var q = search.Trim().ToLowerInvariant();
        filtered = filtered.Where(l =>
            (l.FeatureName ?? string.Empty).ToLowerInvariant().Contains(q) ||
            (l.Model ?? string.Empty).ToLowerInvariant().Contains(q) ||
            (l.Provider ?? string.Empty).ToLowerInvariant().Contains(q) ||
            (l.UserName ?? string.Empty).ToLowerInvariant().Contains(q) ||
            (l.Summary ?? string.Empty).ToLowerInvariant().Contains(q) ||
            (l.ErrorMessage ?? string.Empty).ToLowerInvariant().Contains(q));
    }

    var sortedAll = filtered
        .OrderByDescending(l => DateTime.TryParse(l.CreatedAt, out var dt) ? dt : DateTime.MinValue)
        .ToList();

    var take = Math.Clamp(limit ?? 200, 1, 1000);
    var totalRequests = sortedAll.Count;
    var totalPromptTokens = sortedAll.Sum(l => (long)l.PromptTokens);
    var totalCompletionTokens = sortedAll.Sum(l => (long)l.CompletionTokens);
    var totalTokens = sortedAll.Sum(l => (long)l.TotalTokens);
    var totalCost = Math.Round(sortedAll.Sum(l => l.EstimatedCostUsd), 6);
    var successCount = sortedAll.Count(l => l.Status == "Success" || l.Status == "Local");
    var fallbackCount = sortedAll.Count(l => l.Status == "Fallback");
    var errorCount = sortedAll.Count(l => l.Status == "Error");
    var avgLatency = totalRequests > 0 ? Math.Round(sortedAll.Average(l => l.LatencyMs), 1) : 0;

    var byFeature = sortedAll
        .GroupBy(l => new { l.FeatureKey, l.FeatureName })
        .Select(g => new
        {
            featureKey = g.Key.FeatureKey,
            featureName = g.Key.FeatureName,
            requests = g.Count(),
            totalTokens = g.Sum(x => (long)x.TotalTokens),
            estimatedCostUsd = Math.Round(g.Sum(x => x.EstimatedCostUsd), 6)
        })
        .OrderByDescending(x => x.totalTokens)
        .ToList();

    var byModel = sortedAll
        .GroupBy(l => new { l.Provider, l.Model })
        .Select(g => new
        {
            provider = g.Key.Provider,
            model = g.Key.Model,
            requests = g.Count(),
            totalTokens = g.Sum(x => (long)x.TotalTokens),
            estimatedCostUsd = Math.Round(g.Sum(x => x.EstimatedCostUsd), 6)
        })
        .OrderByDescending(x => x.totalTokens)
        .ToList();

    var providers = allLogs
        .Select(l => l.Provider)
        .Where(p => !string.IsNullOrWhiteSpace(p))
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .OrderBy(p => p)
        .ToList();

        return Results.Ok(new
        {
            summary = new
            {
                totalRequests,
                totalPromptTokens,
                totalCompletionTokens,
                totalTokens,
                estimatedCostUsd = totalCost,
                successCount,
                fallbackCount,
                errorCount,
                avgLatencyMs = avgLatency
            },
            byFeature,
            byModel,
            providers,
            logs = sortedAll.Take(take).ToList()
        });
    }
    catch (Exception ex)
    {
        return Results.Json(new { error = $"Failed to load model logs: {ex.Message}" }, statusCode: 500);
    }
});

app.MapDelete("/api/ai-logs", async (HttpRequest httpReq, AppDbContext db) =>
{
    var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);
    if (!await AiGatewayService.UserHasPermissionAsync(caller, AiGatewayService.PermAiLogs, db))
    {
        return Results.Json(new { error = "You do not have permission to clear Model Logs." }, statusCode: 403);
    }

    var all = await db.AiUsageLogs.ToListAsync();
    db.AiUsageLogs.RemoveRange(all);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, deleted = all.Count });
});

app.MapPost("/api/ai-chat", async (AiChatRequest req, HttpRequest httpReq, AppDbContext db, AiGatewayService aiGateway, AtsEvaluatorService ats) =>
{
    var aiCfg = await aiGateway.GetEffectiveConfigAsync(db, AiGatewayService.FeatureChatbot);
    var user = !string.IsNullOrWhiteSpace(req.CandidateId)
        ? await db.Users.AsNoTracking()
            .Where(u => u.Id == req.CandidateId)
            .Select(u => new UserEntity
            {
                Id = u.Id,
                Name = u.Name,
                Email = u.Email,
                Role = u.Role,
                Department = u.Department,
                CvText = u.CvText
            })
            .FirstOrDefaultAsync()
        : await AiGatewayService.ResolveCallerAsync(httpReq, db);
    var userApps = await SelectAppMetadata(db.Applications.AsNoTracking()
        .Where(a => a.CandidateId == (req.CandidateId ?? string.Empty)))
        .ToListAsync();
    var publishedJobs = await db.Jobs.AsNoTracking().Where(j => j.Status == "Published").ToListAsync();
    var quizzes = await db.Quizzes.AsNoTracking().ToListAsync();
    var learningModules = await db.LearningModules.AsNoTracking().ToListAsync();
    var providerLabel = aiCfg.ProviderLabel;

    var contextSummary = JsonSerializer.Serialize(new
    {
        user = user == null ? null : new { user.Name, user.Role, user.Department, HasCv = !string.IsNullOrWhiteSpace(user.CvText) },
        applications = userApps.Select(a => new
        {
            a.Id,
            a.JobId,
            a.CurrentStep,
            a.Status,
            a.AiScore,
            a.QuizScore,
            a.LmsEnrolled,
            TaInterview = a.TaInterview == null ? null : new { a.TaInterview.Status, a.TaInterview.Date, a.TaInterview.Time, a.TaInterview.Location },
            HiringInterview = a.HiringInterview == null ? null : new { a.HiringInterview.Status, a.HiringInterview.Date, a.HiringInterview.Time, a.HiringInterview.Location },
            Offer = a.OfferLetter == null ? null : new { a.OfferLetter.Salary, a.OfferLetter.StartDate, a.OfferLetter.Location }
        }),
        publishedJobs = publishedJobs.Select(j => new { j.Title, j.Department, j.WorkMode, j.Location, j.Type, j.SalaryRange, j.ClosingDate, j.MinAiScore, j.Skills }),
        quizzesCount = quizzes.Count,
        learningModulesCount = learningModules.Count
    });

    var systemPrompt = "You are the Faysal Bank AI Talent Acquisition Assistant. Detect the user's language accurately: if the user asks in Roman Urdu (e.g., 'mera', 'kya', 'kaise', 'batao', 'naukri', 'tankhwa', 'mulaqat'), reply completely in natural, polite, clear Roman Urdu. Otherwise reply in English. Always use the live portal context accurately without inventing jobs or statuses. Live Context: " + contextSummary;
    var userMsg = req.Message ?? string.Empty;

    var callResult = await aiGateway.CallAsync(aiCfg, systemPrompt, userMsg, temperature: 0.6, maxTokens: 380);
    if (!string.IsNullOrWhiteSpace(callResult.Content))
    {
        await aiGateway.LogUsageAsync(
            db,
            aiCfg,
            callResult,
            user,
            $"Chat: {(userMsg.Length > 80 ? userMsg[..80] + "..." : userMsg)}"
        );
        return Results.Ok(new { reply = callResult.Content });
    }

    var reply = ats.BuildDynamicChatReply(
        userMsg,
        user,
        userApps,
        publishedJobs,
        quizzes,
        learningModules,
        providerLabel
    );

    await aiGateway.LogUsageAsync(
        db,
        aiCfg,
        callResult,
        user,
        $"Chat ({callResult.Status}): {(userMsg.Length > 70 ? userMsg[..70] + "..." : userMsg)}",
        overrideCompletionTokens: AiGatewayService.EstimateTokens(reply)
    );

    return Results.Ok(new { reply });
});

// ==================== ROLES ====================
app.MapGet("/api/roles", async (AppDbContext db) => Results.Ok(await db.Roles.AsNoTracking().ToListAsync()));

app.MapPost("/api/roles", async (RoleEntity req, AppDbContext db) =>
{
    var name = (req.Name ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(name)) return Results.BadRequest(new { error = "Role name is required" });
    if (string.Equals(name, "superadmin", StringComparison.OrdinalIgnoreCase))
    {
        return Results.Json(new { error = "Only one SuperAdmin role is permitted" }, statusCode: 403);
    }

    var newRole = new RoleEntity
    {
        Id = $"role-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        Name = name,
        Description = req.Description ?? string.Empty,
        Permissions = req.Permissions ?? new()
    };
    db.Roles.Add(newRole);
    await db.SaveChangesAsync();
    return Results.Ok(newRole);
});

app.MapPut("/api/roles/{id}", async (string id, RoleEntity req, AppDbContext db) =>
{
    var existing = await db.Roles.FindAsync(id);
    if (existing == null) return Results.NotFound(new { error = "Role not found" });

    if (existing.Name == "SuperAdmin" && !string.IsNullOrWhiteSpace(req.Name) && req.Name != "SuperAdmin")
    {
        return Results.Json(new { error = "Cannot rename the SuperAdmin role" }, statusCode: 403);
    }

    if (!string.IsNullOrWhiteSpace(req.Name)) existing.Name = req.Name.Trim();
    existing.Description = req.Description ?? existing.Description;
    existing.Permissions = req.Permissions ?? existing.Permissions;
    await db.SaveChangesAsync();
    return Results.Ok(existing);
});

app.MapDelete("/api/roles/{id}", async (string id, AppDbContext db) =>
{
    var target = await db.Roles.FindAsync(id);
    if (target == null) return Results.NotFound(new { error = "Role not found" });
    if (target.Name == "SuperAdmin")
    {
        return Results.Json(new { error = "Cannot delete the SuperAdmin role" }, statusCode: 403);
    }
    db.Roles.Remove(target);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true });
});

// ==================== USERS ====================
app.MapGet("/api/users", async (AppDbContext db) =>
{
    var users = await SelectUserDto(db.Users.AsNoTracking()).ToListAsync();
    return Results.Ok(users);
});

app.MapPost("/api/users", async (CreateUserRequest req, AppDbContext db) =>
{
    var cleanName = (req.Name ?? string.Empty).Trim();
    var cleanEmail = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
    var cleanPassword = req.Password ?? string.Empty;
    var requestedRole = string.IsNullOrWhiteSpace(req.Role) ? "Candidate" : req.Role.Trim();
    var cleanDept = string.IsNullOrWhiteSpace(req.Department) ? "General" : req.Department.Trim();

    if (string.IsNullOrEmpty(cleanName) || string.IsNullOrEmpty(cleanEmail) || string.IsNullOrEmpty(cleanPassword))
    {
        return Results.BadRequest(new { error = "Name, email, and password are required" });
    }
    if (string.Equals(requestedRole, "superadmin", StringComparison.OrdinalIgnoreCase))
    {
        return Results.Json(new { error = "Only one Super Admin (muhrizwan@gmail.com) is allowed." }, statusCode: 403);
    }
    if (await db.Users.AnyAsync(u => u.Email.ToLower() == cleanEmail))
    {
        return Results.BadRequest(new { error = "A user with this email already exists" });
    }

    var newUser = new UserEntity
    {
        Id = $"user-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        Name = cleanName,
        Email = cleanEmail,
        Password = cleanPassword,
        Role = requestedRole,
        Department = cleanDept,
        IsActive = true,
        IsBlocked = false
    };
    db.Users.Add(newUser);
    await db.SaveChangesAsync();
    return Results.Ok(newUser.ToSafeDto());
});

app.MapDelete("/api/users/{id}", async (string id, AppDbContext db) =>
{
    var target = await db.Users.FindAsync(id);
    if (target == null) return Results.Ok(new { success = true });
    if (target.Email.Equals(DbSeeder.SuperAdminEmail, StringComparison.OrdinalIgnoreCase))
    {
        return Results.Json(new { error = "Cannot delete the Super Admin account" }, statusCode: 403);
    }
    db.Users.Remove(target);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true });
});

app.MapPatch("/api/users/{id}/toggle-block", async (string id, AppDbContext db) =>
{
    var user = await db.Users.FindAsync(id);
    if (user == null) return Results.NotFound(new { error = "User not found" });
    if (user.Email.Equals(DbSeeder.SuperAdminEmail, StringComparison.OrdinalIgnoreCase))
    {
        return Results.Json(new { error = "Cannot block the Super Admin account" }, statusCode: 403);
    }
    user.IsBlocked = !user.IsBlocked;
    await db.SaveChangesAsync();
    return Results.Ok(user.ToSafeDto());
});

app.MapPut("/api/users/{id}", async (string id, UpdateUserRequest req, AppDbContext db) =>
{
    var user = await db.Users.FindAsync(id);
    if (user == null) return Results.NotFound(new { error = "User not found" });

    var isProtected = user.Email.Equals(DbSeeder.SuperAdminEmail, StringComparison.OrdinalIgnoreCase);
    if (!string.IsNullOrWhiteSpace(req.Name))
    {
        user.Name = req.Name.Trim();
    }
    if (req.Department != null && !string.IsNullOrWhiteSpace(req.Department))
    {
        user.Department = req.Department.Trim();
    }
    if (!string.IsNullOrWhiteSpace(req.Role) && !isProtected)
    {
        var requestedRole = req.Role.Trim();
        if (string.Equals(requestedRole, "superadmin", StringComparison.OrdinalIgnoreCase))
        {
            return Results.Json(new { error = "Only one Super Admin (muhrizwan@gmail.com) is allowed." }, statusCode: 403);
        }
        user.Role = requestedRole;
    }

    await db.SaveChangesAsync();
    return Results.Ok(user.ToSafeDto());
});

// ==================== PROFILE & CV MANAGEMENT ====================
app.MapGet("/api/profile", async (string? userId, AppDbContext db) =>
{
    var cleanId = (userId ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(cleanId)) return Results.BadRequest(new { error = "userId is required" });
    var user = await SelectUserDto(db.Users.AsNoTracking().Where(u => u.Id == cleanId)).FirstOrDefaultAsync();
    if (user == null) return Results.NotFound(new { error = "User not found" });
    return Results.Ok(user);
});

app.MapPut("/api/profile", async (UpdateProfileRequest req, AppDbContext db) =>
{
    var cleanId = (req.UserId ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(cleanId)) return Results.BadRequest(new { error = "userId is required" });
    var user = await db.Users.FindAsync(cleanId);
    if (user == null) return Results.NotFound(new { error = "User not found" });

    if (!string.IsNullOrWhiteSpace(req.Name)) user.Name = req.Name.Trim();
    user.Phone = req.Phone?.Trim();
    user.Headline = req.Headline?.Trim();
    user.Bio = req.Bio?.Trim();
    await db.SaveChangesAsync();
    return Results.Ok(user.ToSafeDto());
});

app.MapPost("/api/profile/cv", async (UploadProfileCvRequest req, AppDbContext db, CvTextExtractorService extractor) =>
{
    var cleanId = (req.UserId ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(cleanId)) return Results.BadRequest(new { error = "userId is required" });
    var user = await db.Users.FindAsync(cleanId);
    if (user == null) return Results.NotFound(new { error = "User not found" });

    var extracted = (!string.IsNullOrWhiteSpace(req.CvFileBase64) && !string.IsNullOrWhiteSpace(req.CvFileName))
        ? extractor.ExtractText(req.CvFileName, req.CvFileBase64)
        : string.Empty;

    var combined = string.Join("\n\n", new[] { extracted, req.ResumeText ?? string.Empty }.Where(s => !string.IsNullOrWhiteSpace(s))).Trim();
    if (string.IsNullOrWhiteSpace(combined))
    {
        return Results.BadRequest(new { error = "Please provide a valid CV file (PDF, DOC, DOCX) or resume details." });
    }

    user.CvFileName = !string.IsNullOrWhiteSpace(req.CvFileName) ? req.CvFileName.Trim() : "resume.txt";
    user.CvFileBase64 = req.CvFileBase64;
    user.CvText = combined;
    user.CvUpdatedAt = DateTime.UtcNow.ToString("O");
    await db.SaveChangesAsync();
    return Results.Ok(user.ToSafeDto());
});

app.MapGet("/api/profile/recommendations", async (string? userId, AppDbContext db, AiGatewayService aiGateway, AtsEvaluatorService ats) =>
{
    var cleanId = (userId ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(cleanId)) return Results.BadRequest(new { error = "userId is required" });
    var user = await db.Users.AsNoTracking()
        .Where(u => u.Id == cleanId)
        .Select(u => new UserEntity { Id = u.Id, Name = u.Name, Role = u.Role, CvText = u.CvText })
        .FirstOrDefaultAsync();
    if (user == null) return Results.NotFound(new { error = "User not found" });

    var jobs = await db.Jobs.AsNoTracking().Where(j => j.Status == "Published").ToListAsync();
    var cvText = user.CvText ?? string.Empty;
    var recommendations = new List<RecommendedRoleDto>();

    var matchCfg = await aiGateway.GetEffectiveConfigAsync(db, AiGatewayService.FeatureJobMatching);
    var providerLabel = matchCfg.ProviderLabel;

    foreach (var job in jobs)
    {
        var eval = ats.EvaluateResumeAgainstJob(cvText, job.Title, job.Requirements, job.Skills, job.MinAiScore, providerLabel);
        recommendations.Add(new RecommendedRoleDto
        {
            JobId = job.Id,
            Title = job.Title,
            Department = job.Department,
            Location = job.Location,
            MinAiScore = job.MinAiScore,
            Score = eval.Score,
            Qualified = eval.Passed,
            Feedback = eval.Feedback,
            MatchedSkills = eval.Breakdown.MatchedSkills,
            MissingSkills = eval.Breakdown.MissingSkills
        });
    }

    if (jobs.Count > 0 && !string.IsNullOrWhiteSpace(cvText))
    {
        var matchTokens = AiGatewayService.EstimateTokens(cvText);
        await aiGateway.LogUsageAsync(
            db,
            matchCfg,
            new AiCallResult(
                UsedExternalApi: false,
                IsFallback: false,
                Status: string.Equals(matchCfg.Provider, "Local", StringComparison.OrdinalIgnoreCase) ? "Local" : "Fallback",
                Content: null,
                ProviderLabel: providerLabel,
                ModelUsed: matchCfg.Model,
                EndpointUsed: string.IsNullOrWhiteSpace(matchCfg.ApiUrl) ? "local" : matchCfg.ApiUrl,
                PromptTokens: matchTokens,
                CompletionTokens: 0,
                TotalTokens: matchTokens,
                EstimatedCostUsd: 0,
                LatencyMs: 0,
                ErrorMessage: null
            ),
            user,
            $"Job matching ranked {jobs.Count} published roles"
        );
    }

    return Results.Ok(recommendations.OrderByDescending(r => r.Score).ToList());
});

// ==================== JOBS ====================
app.MapGet("/api/jobs", async (AppDbContext db) => Results.Ok(await db.Jobs.AsNoTracking().ToListAsync()));

app.MapGet("/api/jobs/semantic-search", async (string? q, AppDbContext db, LocalVectorSearchService vectorSearch) =>
{
    var cleanQuery = (q ?? string.Empty).Trim();
    var jobs = await db.Jobs.AsNoTracking().ToListAsync();
    if (string.IsNullOrEmpty(cleanQuery))
    {
        return Results.Ok(new
        {
            query = string.Empty,
            engine = vectorSearch.EngineName,
            results = jobs.Select(j => new { jobId = j.Id, similarity = 1.0, matchPercent = 100, exactHit = true }).ToList()
        });
    }

    var queryLower = cleanQuery.ToLowerInvariant();
    var queryTerms = queryLower.Split(new[] { ' ', ',', ';', '\t' }, StringSplitOptions.RemoveEmptyEntries)
        .Where(t => t.Length >= 2)
        .ToList();

    var scored = jobs.Select(job =>
    {
        var docText = $"{job.Title}. {job.Department}. {job.WorkMode} {job.Location}. {job.Type}. {job.Description}. {job.Requirements}. Skills: {string.Join(", ", job.Skills ?? new())}";
        var docLower = docText.ToLowerInvariant();
        var exactHit = docLower.Contains(queryLower, StringComparison.Ordinal)
            || (queryTerms.Count > 0 && queryTerms.All(t => docLower.Contains(t, StringComparison.Ordinal)));

        var chunkSim = vectorSearch.ComputeContextualSimilarity(cleanQuery, docText);
        var directSim = vectorSearch.ComputeSimilarity(cleanQuery, docText);
        var combinedSim = Math.Max(chunkSim, directSim);
        if (exactHit)
        {
            combinedSim = Math.Max(combinedSim, 0.85);
        }

        // Calibrate bge-micro-v2 raw cosine (~0.45 unrelated .. ~0.78+ strong contextual match) into 0..100%
        var normalizedPct = exactHit
            ? Math.Clamp((int)Math.Round(75 + Math.Clamp((combinedSim - 0.50) / 0.40, 0.0, 1.0) * 25), 75, 100)
            : Math.Clamp((int)Math.Round(Math.Clamp((combinedSim - 0.44) / 0.34, 0.0, 1.0) * 100), 0, 99);

        return new
        {
            jobId = job.Id,
            similarity = Math.Round(combinedSim, 4),
            matchPercent = normalizedPct,
            exactHit
        };
    })
    .Where(r => r.exactHit || r.similarity >= 0.555)
    .OrderByDescending(r => r.exactHit)
    .ThenByDescending(r => r.similarity)
    .ToList();

    return Results.Ok(new
    {
        query = cleanQuery,
        engine = vectorSearch.EngineName,
        results = scored
    });
});

app.MapPost("/api/jobs", async (CreateJobRequest req, AppDbContext db, AiGatewayService aiGateway, AtsEvaluatorService ats) =>
{
    if (string.IsNullOrWhiteSpace(req.Title) || string.IsNullOrWhiteSpace(req.Description) || string.IsNullOrWhiteSpace(req.Requirements))
    {
        return Results.BadRequest(new { error = "Job title, description, and requirements are required" });
    }

    var jobId = $"job-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
    var now = DateTime.UtcNow.ToString("O");
    string? linkedQuizId = null;
    QuizEntity? createdQuiz = null;

    if (req.QuizMode == "existing" && !string.IsNullOrWhiteSpace(req.SelectedQuizId))
    {
        var existingQuiz = await db.Quizzes.FindAsync(req.SelectedQuizId);
        if (existingQuiz != null) linkedQuizId = existingQuiz.Id;
    }
    else if (req.QuizMode == "new" && req.NewQuiz != null && !string.IsNullOrWhiteSpace(req.NewQuiz.Title))
    {
        var validQuestions = (req.NewQuiz.Questions ?? new())
            .Where(q => !string.IsNullOrWhiteSpace(q.Text))
            .ToList();

        if (validQuestions.Count > 0)
        {
            var quizId = $"quiz-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
            createdQuiz = new QuizEntity
            {
                Id = quizId,
                JobId = jobId,
                Title = req.NewQuiz.Title.Trim(),
                Description = req.NewQuiz.Description,
                Instructions = req.NewQuiz.Instructions,
                Status = req.NewQuiz.Status ?? "Published",
                DurationMinutes = req.NewQuiz.DurationMinutes ?? 30,
                PassingScore = req.NewQuiz.PassingScore ?? 60,
                MaxAttempts = req.NewQuiz.MaxAttempts ?? 1,
                FocusLossThreshold = req.NewQuiz.FocusLossThreshold ?? 3,
                AvailableFrom = req.NewQuiz.AvailableFrom,
                ShuffleQuestions = req.NewQuiz.ShuffleQuestions ?? false,
                ShuffleOptions = req.NewQuiz.ShuffleOptions ?? false,
                ShowResultsImmediately = req.NewQuiz.ShowResultsImmediately ?? true,
                CreatedAt = now,
                Questions = validQuestions.Select((q, idx) => new QuizQuestion
                {
                    Id = string.IsNullOrWhiteSpace(q.Id) ? $"q_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}_{idx}" : q.Id,
                    Type = q.Type ?? "SingleChoice",
                    Text = q.Text.Trim(),
                    Options = q.Options.Count > 0 ? q.Options.Where(o => !string.IsNullOrWhiteSpace(o)).Select(o => o.Trim()).ToList() : new() { "Option A", "Option B" },
                    Correct = q.Correct,
                    CorrectIndices = q.CorrectIndices ?? new List<int> { q.Correct },
                    Marks = q.Marks ?? 1,
                    Difficulty = q.Difficulty ?? "Medium",
                    Category = q.Category,
                    Explanation = q.Explanation,
                    AwaitingApproval = q.AwaitingApproval
                }).ToList()
            };
            db.Quizzes.Add(createdQuiz);
            linkedQuizId = createdQuiz.Id;
        }
    }

    var resolvedWorkMode = req.WorkMode is "Onsite" or "Hybrid" or "Remote" ? req.WorkMode : "Remote";
    var resolvedLocation = resolvedWorkMode == "Remote"
        ? "Remote"
        : (string.IsNullOrWhiteSpace(req.Location)
            ? (resolvedWorkMode == "Hybrid" ? "Hybrid Office" : "Head Office")
            : req.Location.Trim());

    var newJob = new JobEntity
    {
        Id = jobId,
        Title = req.Title.Trim(),
        Department = string.IsNullOrWhiteSpace(req.Department) ? "Engineering" : req.Department.Trim(),
        WorkMode = resolvedWorkMode,
        Location = resolvedLocation,
        Type = string.IsNullOrWhiteSpace(req.Type) ? "Full-time" : req.Type.Trim(),
        Description = req.Description.Trim(),
        Requirements = req.Requirements.Trim(),
        Skills = req.Skills ?? new(),
        SalaryRange = (req.SalaryRange ?? string.Empty).Trim(),
        ClosingDate = (req.ClosingDate ?? string.Empty).Trim(),
        QuizId = linkedQuizId,
        MinAiScore = req.MinAiScore ?? 70,
        Status = "Published",
        CreatedAt = now
    };

    db.Jobs.Add(newJob);

    if (string.Equals(newJob.Status, "Published", StringComparison.OrdinalIgnoreCase))
    {
        var matchCfg = await aiGateway.GetEffectiveConfigAsync(db, AiGatewayService.FeatureJobMatching);
        var providerLabel = matchCfg.ProviderLabel;
        var candidatesWithCv = await db.Users.AsNoTracking()
            .Where(u => !u.IsBlocked && u.Role == "Candidate" && u.CvText != null && u.CvText != "")
            .Select(u => new { u.Id, u.CvText })
            .ToListAsync();

        foreach (var candidate in candidatesWithCv)
        {
            var eval = ats.EvaluateResumeAgainstJob(
                candidate.CvText!,
                newJob.Title,
                newJob.Requirements,
                newJob.Skills,
                newJob.MinAiScore,
                providerLabel
            );
            if (eval.Passed)
            {
                db.Notifications.Add(ats.BuildNotification(
                    candidate.Id,
                    $"New Job Match: {newJob.Title}",
                    $"A new {newJob.WorkMode} opening \"{newJob.Title}\" ({newJob.Department}) matches your saved CV at {eval.Score}% (min {newJob.MinAiScore}%). Click to view details and apply.",
                    "success",
                    "jobs",
                    "job",
                    newJob.Id
                ));
            }
        }
    }

    await db.SaveChangesAsync();

    return Results.Ok(new { job = newJob, createdQuiz });
});

app.MapPut("/api/jobs/{id}", async (string id, CreateJobRequest req, AppDbContext db) =>
{
    var job = await db.Jobs.FindAsync(id);
    if (job == null) return Results.NotFound(new { error = "Job opening not found" });

    if (!string.IsNullOrWhiteSpace(req.Title)) job.Title = req.Title.Trim();
    if (!string.IsNullOrWhiteSpace(req.Department)) job.Department = req.Department.Trim();
    if (req.WorkMode is "Onsite" or "Hybrid" or "Remote") job.WorkMode = req.WorkMode;
    if (job.WorkMode == "Remote") job.Location = "Remote";
    else if (!string.IsNullOrWhiteSpace(req.Location)) job.Location = req.Location.Trim();
    if (!string.IsNullOrWhiteSpace(req.Type)) job.Type = req.Type.Trim();
    if (!string.IsNullOrWhiteSpace(req.Description)) job.Description = req.Description.Trim();
    if (!string.IsNullOrWhiteSpace(req.Requirements)) job.Requirements = req.Requirements.Trim();
    if (req.Skills != null) job.Skills = req.Skills;
    if (req.SalaryRange != null) job.SalaryRange = req.SalaryRange.Trim();
    if (req.ClosingDate != null) job.ClosingDate = req.ClosingDate.Trim();
    if (req.MinAiScore.HasValue) job.MinAiScore = req.MinAiScore.Value;
    if (!string.IsNullOrWhiteSpace(req.Status)) job.Status = req.Status.Trim();

    QuizEntity? createdQuiz = null;
    if (req.QuizMode == "existing")
    {
        job.QuizId = string.IsNullOrWhiteSpace(req.SelectedQuizId) ? null : req.SelectedQuizId.Trim();
    }
    else if (req.QuizMode == "none")
    {
        job.QuizId = null;
    }
    else if (req.QuizMode == "new" && req.NewQuiz != null && !string.IsNullOrWhiteSpace(req.NewQuiz.Title))
    {
        var validQuestions = (req.NewQuiz.Questions ?? new())
            .Where(q => !string.IsNullOrWhiteSpace(q.Text))
            .ToList();

        if (validQuestions.Count > 0)
        {
            var quizId = $"quiz-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
            createdQuiz = new QuizEntity
            {
                Id = quizId,
                JobId = job.Id,
                Title = req.NewQuiz.Title.Trim(),
                Description = req.NewQuiz.Description,
                Instructions = req.NewQuiz.Instructions,
                Status = req.NewQuiz.Status ?? "Published",
                DurationMinutes = req.NewQuiz.DurationMinutes ?? 30,
                PassingScore = req.NewQuiz.PassingScore ?? 60,
                MaxAttempts = req.NewQuiz.MaxAttempts ?? 1,
                FocusLossThreshold = req.NewQuiz.FocusLossThreshold ?? 3,
                AvailableFrom = req.NewQuiz.AvailableFrom,
                ShuffleQuestions = req.NewQuiz.ShuffleQuestions ?? false,
                ShuffleOptions = req.NewQuiz.ShuffleOptions ?? false,
                ShowResultsImmediately = req.NewQuiz.ShowResultsImmediately ?? true,
                CreatedAt = DateTime.UtcNow.ToString("O"),
                Questions = validQuestions.Select((q, idx) => new QuizQuestion
                {
                    Id = string.IsNullOrWhiteSpace(q.Id) ? $"q_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}_{idx}" : q.Id,
                    Type = q.Type ?? "SingleChoice",
                    Text = q.Text.Trim(),
                    Options = q.Options.Count > 0 ? q.Options.Where(o => !string.IsNullOrWhiteSpace(o)).Select(o => o.Trim()).ToList() : new() { "Option A", "Option B" },
                    Correct = q.Correct,
                    CorrectIndices = q.CorrectIndices ?? new List<int> { q.Correct },
                    Marks = q.Marks ?? 1,
                    Difficulty = q.Difficulty ?? "Medium",
                    Category = q.Category,
                    Explanation = q.Explanation,
                    AwaitingApproval = q.AwaitingApproval
                }).ToList()
            };
            db.Quizzes.Add(createdQuiz);
            job.QuizId = createdQuiz.Id;
        }
    }
    else if (!string.IsNullOrWhiteSpace(req.SelectedQuizId))
    {
        job.QuizId = req.SelectedQuizId.Trim();
    }

    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, job, createdQuiz });
});

app.MapDelete("/api/jobs/{id}", async (string id, AppDbContext db) =>
{
    var job = await db.Jobs.FindAsync(id);
    if (job == null) return Results.NotFound(new { error = "Job opening not found" });

    db.Jobs.Remove(job);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, deletedJobId = id });
});

// ==================== QUIZZES ====================
app.MapGet("/api/quizzes", async (AppDbContext db) => Results.Ok(await db.Quizzes.AsNoTracking().ToListAsync()));

app.MapPost("/api/quizzes", async (QuizEntity req, AppDbContext db) =>
{
    req.Id = string.IsNullOrWhiteSpace(req.Id) ? $"quiz-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}" : req.Id;
    req.Status ??= "Published";
    req.CreatedAt ??= DateTime.UtcNow.ToString("O");
    db.Quizzes.Add(req);
    await db.SaveChangesAsync();
    return Results.Ok(req);
});

app.MapPut("/api/quizzes/{id}", async (string id, QuizEntity req, AppDbContext db) =>
{
    var existing = await db.Quizzes.FindAsync(id);
    if (existing == null) return Results.NotFound(new { error = "Quiz not found" });

    existing.Title = string.IsNullOrWhiteSpace(req.Title) ? existing.Title : req.Title;
    existing.Description = req.Description;
    existing.Instructions = req.Instructions;
    existing.Status = req.Status ?? existing.Status;
    existing.DurationMinutes = req.DurationMinutes ?? existing.DurationMinutes;
    existing.PassingScore = req.PassingScore;
    existing.MaxAttempts = req.MaxAttempts ?? existing.MaxAttempts;
    existing.FocusLossThreshold = req.FocusLossThreshold ?? existing.FocusLossThreshold;
    existing.AvailableFrom = req.AvailableFrom;
    existing.ShuffleQuestions = req.ShuffleQuestions;
    existing.ShuffleOptions = req.ShuffleOptions;
    existing.ShowResultsImmediately = req.ShowResultsImmediately;
    existing.Questions = req.Questions ?? existing.Questions;

    await db.SaveChangesAsync();
    return Results.Ok(existing);
});

app.MapDelete("/api/quizzes/{id}", async (string id, AppDbContext db) =>
{
    var existing = await db.Quizzes.FindAsync(id);
    if (existing == null) return Results.NotFound(new { error = "Quiz not found" });

    db.Quizzes.Remove(existing);
    var linkedJobs = await db.Jobs.Where(j => j.QuizId == id).ToListAsync();
    foreach (var j in linkedJobs) j.QuizId = null;
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, deletedQuizId = id });
});

app.MapPost("/api/quizzes/parse-pdf", (JsonElement body, CvTextExtractorService extractor) =>
{
    var rawText = body.TryGetProperty("text", out var tEl) ? (tEl.GetString() ?? string.Empty) : string.Empty;
    if (string.IsNullOrWhiteSpace(rawText) && body.TryGetProperty("fileBase64", out var b64El))
    {
        var b64 = b64El.GetString() ?? string.Empty;
        var fileName = body.TryGetProperty("fileName", out var fEl) ? (fEl.GetString() ?? "quiz.pdf") : "quiz.pdf";
        rawText = extractor.ExtractText(fileName, b64);
    }
    var lines = rawText.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    var parsed = new List<QuizQuestion>();
    string qText = string.Empty;
    var opts = new Dictionary<string, string>();
    string ans = string.Empty;
    foreach (var line in lines)
    {
        var qm = System.Text.RegularExpressions.Regex.Match(line, @"^(?:Q(?:uestion)?\s*)?(\d{1,3})[\.\)]\s+(.+)$");
        if (qm.Success)
        {
            if (!string.IsNullOrWhiteSpace(qText))
            {
                var optList = new[] { "A", "B", "C", "D" }.Where(opts.ContainsKey).Select(k => opts[k]).ToList();
                if (optList.Count < 2) optList = new() { "True", "False" };
                var cIdx = ans.ToUpperInvariant().Contains("B") ? 1 : ans.ToUpperInvariant().Contains("C") ? 2 : ans.ToUpperInvariant().Contains("D") ? 3 : 0;
                parsed.Add(new QuizQuestion { Id = $"q_pdf_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}_{parsed.Count}", Text = qText, Options = optList, Correct = cIdx, AwaitingApproval = true });
            }
            qText = qm.Groups[2].Value.Trim();
            opts.Clear();
            ans = string.Empty;
            continue;
        }
        var om = System.Text.RegularExpressions.Regex.Match(line, @"^([A-D])[\.\)\:]\s*(.+)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        if (om.Success && !string.IsNullOrWhiteSpace(qText)) { opts[om.Groups[1].Value.ToUpperInvariant()] = om.Groups[2].Value.Trim(); continue; }
        var am = System.Text.RegularExpressions.Regex.Match(line, @"^(?:Correct\s*Answer|Answer|Correct)\s*[:\-]\s*(.+)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        if (am.Success && !string.IsNullOrWhiteSpace(qText)) { ans = am.Groups[1].Value.Trim(); }
    }
    if (!string.IsNullOrWhiteSpace(qText))
    {
        var optList = new[] { "A", "B", "C", "D" }.Where(opts.ContainsKey).Select(k => opts[k]).ToList();
        if (optList.Count < 2) optList = new() { "True", "False" };
        var cIdx = ans.ToUpperInvariant().Contains("B") ? 1 : ans.ToUpperInvariant().Contains("C") ? 2 : ans.ToUpperInvariant().Contains("D") ? 3 : 0;
        parsed.Add(new QuizQuestion { Id = $"q_pdf_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}_{parsed.Count}", Text = qText, Options = optList, Correct = cIdx, AwaitingApproval = true });
    }
    return Results.Ok(new { success = true, questions = parsed, rawText });
});

app.MapPost("/api/quizzes/upload", async (QuizUploadRequest req, AppDbContext db) =>
{
    var lines = (req.Content ?? string.Empty)
        .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    var questions = new List<QuizQuestion>();
    var stamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    if (req.Format == "csv")
    {
        for (int idx = 0; idx < lines.Length; idx++)
        {
            var parts = lines[idx].Split(',').Select(p => p.Trim()).ToArray();
            if (parts.Length >= 6)
            {
                int.TryParse(parts[5], out var correctIdx);
                questions.Add(new QuizQuestion
                {
                    Id = $"q_{stamp}_{idx}",
                    Text = parts[0],
                    Options = new() { parts[1], parts[2], parts[3], parts[4] },
                    Correct = correctIdx
                });
            }
        }
    }
    else
    {
        for (int i = 0; i < lines.Length; i += 3)
        {
            questions.Add(new QuizQuestion
            {
                Id = $"q_{stamp}_{i}",
                Text = lines[i],
                Options = new()
                {
                    i + 1 < lines.Length ? lines[i + 1] : "Option A",
                    i + 2 < lines.Length ? lines[i + 2] : "Option B",
                    "Option C",
                    "Option D"
                },
                Correct = 0
            });
        }
    }

    if (questions.Count == 0)
    {
        questions.Add(new QuizQuestion
        {
            Id = "q_def_1",
            Text = "Sample parsed question from uploaded file?",
            Options = new() { "Yes", "No", "Maybe", "None" },
            Correct = 0
        });
    }

    var newQuiz = new QuizEntity
    {
        Id = $"quiz-{stamp}",
        JobId = string.IsNullOrWhiteSpace(req.JobId) ? "job-1" : req.JobId,
        Title = string.IsNullOrWhiteSpace(req.Title) ? "Imported Assessment Quiz" : req.Title,
        PassingScore = 70,
        Questions = questions
    };

    db.Quizzes.Add(newQuiz);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, quiz = newQuiz });
});

// ==================== NOTIFICATIONS ====================
app.MapGet("/api/notifications", async (string? userId, AppDbContext db) =>
{
    var cleanId = userId ?? string.Empty;
    var list = await db.Notifications
        .AsNoTracking()
        .Where(n => n.UserId == cleanId)
        .ToListAsync();
    var sorted = list.OrderByDescending(n => DateTime.TryParse(n.CreatedAt, out var dt) ? dt : DateTime.MinValue).ToList();
    return Results.Ok(sorted);
});

app.MapPost("/api/notifications/mark-read", async (MarkReadRequest req, AppDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(req.UserId)) return Results.BadRequest(new { error = "userId is required" });
    var list = await db.Notifications.Where(n => n.UserId == req.UserId).ToListAsync();
    if (!string.IsNullOrWhiteSpace(req.NotificationId))
    {
        var single = list.FirstOrDefault(n => n.Id == req.NotificationId);
        if (single != null) single.Read = true;
    }
    else
    {
        foreach (var n in list) n.Read = true;
    }
    await db.SaveChangesAsync();

    var sorted = list.OrderByDescending(n => DateTime.TryParse(n.CreatedAt, out var dt) ? dt : DateTime.MinValue).ToList();
    return Results.Ok(sorted);
});

app.MapDelete("/api/notifications", async (string? userId, string? id, AppDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(userId)) return Results.BadRequest(new { error = "userId is required" });
    var list = await db.Notifications.Where(n => n.UserId == userId).ToListAsync();
    if (!string.IsNullOrWhiteSpace(id))
    {
        var single = list.FirstOrDefault(n => n.Id == id);
        if (single != null) db.Notifications.Remove(single);
    }
    else
    {
        db.Notifications.RemoveRange(list);
    }
    await db.SaveChangesAsync();
    var remaining = await db.Notifications.Where(n => n.UserId == userId).ToListAsync();
    var sorted = remaining.OrderByDescending(n => DateTime.TryParse(n.CreatedAt, out var dt) ? dt : DateTime.MinValue).ToList();
    return Results.Ok(new { success = true, notifications = sorted });
});

// ==================== APPLICATIONS & WORKFLOW ====================
app.MapGet("/api/applications", async (string? candidateId, string? jobId, AppDbContext db) =>
{
    var query = db.Applications.AsNoTracking();
    if (!string.IsNullOrWhiteSpace(candidateId)) query = query.Where(a => a.CandidateId == candidateId);
    if (!string.IsNullOrWhiteSpace(jobId)) query = query.Where(a => a.JobId == jobId);

    // Project only metadata & workflow fields so SQL Server never loads multi-MB VideoDataBase64 / CvFileBase64 blobs on list or poll calls
    var list = await SelectAppMetadata(query).ToListAsync();

    return Results.Ok(list);
});

app.MapPost("/api/applications/apply", async (
    ApplyRequest req,
    HttpRequest httpReq,
    AppDbContext db,
    CvTextExtractorService extractor,
    AiGatewayService aiGateway,
    AtsEvaluatorService ats) =>
{
    var job = await db.Jobs.AsNoTracking().FirstOrDefaultAsync(j => j.Id == (req.JobId ?? "")) ?? new JobEntity
    {
        Id = req.JobId ?? string.Empty,
        Title = "Job Opening",
        Requirements = string.Empty,
        MinAiScore = 70
    };

    var extracted = (!string.IsNullOrWhiteSpace(req.CvFileBase64) && !string.IsNullOrWhiteSpace(req.CvFileName))
        ? extractor.ExtractText(req.CvFileName, req.CvFileBase64)
        : string.Empty;

    var combinedResume = string.Join("\n\n", new[] { extracted, req.ResumeText ?? string.Empty }.Where(s => !string.IsNullOrWhiteSpace(s))).Trim();
    if (string.IsNullOrWhiteSpace(combinedResume))
    {
        return Results.BadRequest(new { error = "Please upload a PDF/DOC/DOCX CV file or enter resume details." });
    }

    var atsCfg = await aiGateway.GetEffectiveConfigAsync(db, AiGatewayService.FeatureAtsScoring);
    var providerLabel = atsCfg.ProviderLabel;
    var evalResult = ats.EvaluateResumeAgainstJob(combinedResume, job.Title, job.Requirements, job.Skills, job.MinAiScore, providerLabel);
    var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);

    var atsPrompt = $"Job Title: {job.Title}\nRequired Skills: {string.Join(", ", job.Skills ?? new())}\nRequirements: {job.Requirements}\nCandidate Resume:\n{(combinedResume.Length > 3500 ? combinedResume[..3500] : combinedResume)}";
    var aiEvalCall = await aiGateway.CallAsync(
        atsCfg,
        "You are an ATS evaluator. Reply with a single concise JSON object only: {\"feedback\": \"1-2 sentence objective resume evaluation\"}.",
        atsPrompt,
        temperature: 0.2,
        maxTokens: 160
    );
    if (!string.IsNullOrWhiteSpace(aiEvalCall.Content))
    {
        try
        {
            var rawJson = aiEvalCall.Content.Trim().Trim('`');
            if (rawJson.StartsWith("json", StringComparison.OrdinalIgnoreCase)) rawJson = rawJson[4..].Trim();
            using var jdoc = JsonDocument.Parse(rawJson);
            if (jdoc.RootElement.TryGetProperty("feedback", out var fbProp) && !string.IsNullOrWhiteSpace(fbProp.GetString()))
            {
                evalResult = evalResult with { Feedback = $"{fbProp.GetString()} ({providerLabel} / {atsCfg.Model})" };
            }
        }
        catch
        {
            // Keep deterministic score & feedback if AI output wasn't strict JSON
        }
    }
    await aiGateway.LogUsageAsync(
        db,
        atsCfg,
        aiEvalCall,
        caller ?? new UserEntity { Id = req.CandidateId ?? "", Name = req.CandidateName ?? "Candidate", Role = "Candidate" },
        $"ATS apply scoring for {job.Title} (Score: {evalResult.Score}%)"
    );

    var quizzes = await db.Quizzes.AsNoTracking().ToListAsync();
    var assignedQuiz = ats.FindQuizForJob(job, quizzes);
    var skipQuiz = evalResult.Passed && assignedQuiz == null;
    var now = DateTime.UtcNow.ToString("O");

    var history = new List<HistoryItem>
    {
        new() { Step = 1, Stage = "Job opening posted", Actor = "System", Title = "Job opening posted", Timestamp = now },
        new() { Step = 2, Stage = "Applied", Actor = req.CandidateName ?? "Candidate", Title = "Applied & registered", Timestamp = now },
        new() { Step = 3, Stage = "Resume uploaded", Actor = req.CandidateName ?? "Candidate", Title = !string.IsNullOrWhiteSpace(req.CvFileName) ? $"CV Uploaded securely ({req.CvFileName})" : "CV Uploaded securely", Timestamp = now },
        new()
        {
            Step = 4,
            Stage = evalResult.Passed ? "AI evaluation" : "Not qualified (resume)",
            Actor = "System",
            Title = evalResult.Passed
                ? $"AI Resume Evaluation Passed [{providerLabel}] ({evalResult.Score}% >= {job.MinAiScore}%)"
                : $"AI resume evaluation: No Match ({evalResult.Score}%, required {job.MinAiScore}%)",
            Timestamp = now
        }
    };

    if (skipQuiz)
    {
        history.Add(new HistoryItem
        {
            Step = 5,
            Stage = "Video submission",
            Actor = "System",
            Title = "No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.",
            Timestamp = now
        });
    }

    var newApp = new ApplicationEntity
    {
        Id = $"app-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        JobId = job.Id,
        CandidateId = string.IsNullOrWhiteSpace(req.CandidateId) ? "6" : req.CandidateId,
        CandidateName = string.IsNullOrWhiteSpace(req.CandidateName) ? "Alex Candidate" : req.CandidateName,
        CandidateEmail = string.IsNullOrWhiteSpace(req.CandidateEmail) ? "candidate@talentacquisition.local" : req.CandidateEmail,
        CurrentStep = skipQuiz ? 5 : 4,
        Status = skipQuiz ? "QuizSkipped" : evalResult.Status,
        ResumeText = combinedResume,
        CvFileName = req.CvFileName,
        CvFileBase64 = req.CvFileBase64,
        AiScore = evalResult.Score,
        AiFeedback = evalResult.Feedback,
        AiBreakdown = evalResult.Breakdown,
        History = history,
        CreatedAt = now
    };

    var notifMsg = evalResult.Passed
        ? (assignedQuiz != null
            ? $"Congratulations! Your CV{(req.CvFileName != null ? $" ({req.CvFileName})" : "")} for \"{job.Title}\" scored {evalResult.Score}% (min {job.MinAiScore}%). Proceed to Step 5: Online Quiz."
            : $"Congratulations! Your CV{(req.CvFileName != null ? $" ({req.CvFileName})" : "")} for \"{job.Title}\" scored {evalResult.Score}% (min {job.MinAiScore}%). No quiz is assigned — proceed directly to Step 6: Video Submission.")
        : $"Your CV{(req.CvFileName != null ? $" ({req.CvFileName})" : "")} for \"{job.Title}\" scored {evalResult.Score}% (minimum required {job.MinAiScore}%). Your application was rejected at Step 4 unless overridden by an Admin.";

    var notif = ats.BuildNotification(
        newApp.CandidateId,
        evalResult.Passed ? "ATS Screening Passed!" : "ATS Screening Result: Rejected",
        notifMsg,
        evalResult.Passed ? "success" : "rejected",
        "applications",
        "application",
        newApp.Id
    );

    db.Applications.Add(newApp);
    db.Notifications.Add(notif);
    await db.SaveChangesAsync();

    return Results.Ok(new { application = newApp, notification = notif, atsPassed = evalResult.Passed, quizAssigned = assignedQuiz != null });
});

app.MapGet("/api/applications/{id}/cv", async (string id, AppDbContext db) =>
{
    var appItem = await db.Applications
        .AsNoTracking()
        .Where(a => a.Id == id)
        .Select(a => new { a.CvFileBase64, a.CvFileName, a.ResumeText, a.CandidateName })
        .FirstOrDefaultAsync();
    if (appItem == null) return Results.NotFound(new { error = "Application not found" });

    if (!string.IsNullOrWhiteSpace(appItem.CvFileBase64) && !string.IsNullOrWhiteSpace(appItem.CvFileName))
    {
        var cleanBase64 = appItem.CvFileBase64.Contains(',') ? appItem.CvFileBase64.Split(',', 2)[1] : appItem.CvFileBase64;
        var buffer = Convert.FromBase64String(cleanBase64);
        var lower = appItem.CvFileName.ToLowerInvariant();
        var mime = lower.EndsWith(".pdf") ? "application/pdf"
            : lower.EndsWith(".docx") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : lower.EndsWith(".doc") ? "application/msword"
            : "text/plain; charset=utf-8";
        return Results.File(buffer, mime, appItem.CvFileName.Replace("\"", ""));
    }

    var fallbackBytes = Encoding.UTF8.GetBytes(string.IsNullOrWhiteSpace(appItem.ResumeText) ? "No CV content recorded." : appItem.ResumeText);
    var safeName = string.Concat((appItem.CandidateName ?? "candidate").Select(ch => char.IsLetterOrDigit(ch) || ch == '-' || ch == '_' ? ch : '_')) + "_CV.txt";
    return Results.File(fallbackBytes, "text/plain; charset=utf-8", safeName);
});

app.MapGet("/api/applications/{id}/video", async (string id, AppDbContext db) =>
{
    var appItem = await db.Applications
        .AsNoTracking()
        .Where(a => a.Id == id)
        .Select(a => new { a.VideoDataBase64, a.VideoMimeType })
        .FirstOrDefaultAsync();
    if (appItem == null || string.IsNullOrWhiteSpace(appItem.VideoDataBase64))
    {
        return Results.NotFound(new { error = "Recorded or uploaded video not found" });
    }

    var cleanBase64 = appItem.VideoDataBase64.Contains(',')
        ? appItem.VideoDataBase64.Split(',', 2)[1]
        : appItem.VideoDataBase64;
    var buffer = Convert.FromBase64String(cleanBase64);
    var contentType = string.IsNullOrWhiteSpace(appItem.VideoMimeType) ? "video/webm" : appItem.VideoMimeType;
    return Results.File(buffer, contentType, enableRangeProcessing: true);
});

app.MapPost("/api/applications/{id}/override-score", async (string id, OverrideScoreRequest req, AppDbContext db, AtsEvaluatorService ats) =>
{
    var appItem = await SelectAppMetadata(db.Applications.AsNoTracking().Where(a => a.Id == id)).FirstOrDefaultAsync();
    if (appItem == null) return Results.NotFound(new { error = "Application not found" });

    var job = await db.Jobs.AsNoTracking().FirstOrDefaultAsync(j => j.Id == appItem.JobId);
    var assignedQuiz = ats.FindQuizForJob(job, await db.Quizzes.AsNoTracking().ToListAsync());
    var minScore = job?.MinAiScore ?? 70;
    var passed = req.NewScore >= minScore;
    var oldScore = appItem.AiScore;
    var now = DateTime.UtcNow.ToString("O");

    appItem.AiScore = req.NewScore;
    appItem.AiFeedback = $"[ADMIN OVERRIDE by Super Admin]: Previous score {oldScore}% overridden to {req.NewScore}%. Reason: {(string.IsNullOrWhiteSpace(req.Reason) ? "Administrative manual review qualification." : req.Reason)}";

    var updatedHistory = new List<HistoryItem>(appItem.History)
    {
        new()
        {
            Step = 4,
            Stage = passed ? "AI evaluation" : "Not qualified (resume)",
            Actor = "Super Admin",
            Title = $"Admin Overrode ATS Score from {oldScore}% to {req.NewScore}% ({(string.IsNullOrWhiteSpace(req.Reason) ? "Manual override" : req.Reason)})",
            Timestamp = now
        }
    };

    if (passed && assignedQuiz == null)
    {
        appItem.CurrentStep = 5;
        appItem.Status = "QuizSkipped";
        updatedHistory.Add(new HistoryItem
        {
            Step = 5,
            Stage = "Video submission",
            Actor = "System",
            Title = "No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.",
            Timestamp = now
        });
    }
    else
    {
        appItem.CurrentStep = 4;
        appItem.Status = passed ? "AiPassed" : "AiRejected";
    }
    appItem.History = updatedHistory;

    db.Notifications.Add(ats.BuildNotification(
        appItem.CandidateId,
        passed ? "ATS Score Overridden — Qualified!" : "ATS Score Updated",
        passed
            ? (assignedQuiz != null
                ? $"An Admin overrode your ATS score for \"{job?.Title ?? "Job Opening"}\" from {oldScore}% to {req.NewScore}%. You can now proceed to Step 5: Online Quiz."
                : $"An Admin overrode your ATS score for \"{job?.Title ?? "Job Opening"}\" from {oldScore}% to {req.NewScore}%. No quiz is assigned, so you can proceed directly to Step 6: Video Submission.")
            : $"An Admin updated your ATS score for \"{job?.Title ?? "Job Opening"}\" to {req.NewScore}% ({(string.IsNullOrWhiteSpace(req.Reason) ? "Manual review" : req.Reason)}).",
        passed ? "success" : "rejected",
        "applications",
        "application",
        appItem.Id
    ));

    AttachAppMetadataModified(db, appItem);
    await db.SaveChangesAsync();
    return Results.Ok(appItem);
});

app.MapPost("/api/applications/{id}/recalculate-ats", async (string id, RecalcAtsRequest? req, HttpRequest httpReq, AppDbContext db, AiGatewayService aiGateway, AtsEvaluatorService ats) =>
{
    var appItem = await SelectAppMetadata(db.Applications.AsNoTracking().Where(a => a.Id == id)).FirstOrDefaultAsync();
    if (appItem == null) return Results.NotFound(new { error = "Application not found" });

    var job = await db.Jobs.AsNoTracking().FirstOrDefaultAsync(j => j.Id == appItem.JobId) ?? new JobEntity
    {
        Id = appItem.JobId,
        Title = "Job Opening",
        Requirements = string.Empty,
        MinAiScore = 70
    };

    var atsCfg = await aiGateway.GetEffectiveConfigAsync(db, AiGatewayService.FeatureAtsScoring);
    var providerLabel = atsCfg.ProviderLabel;
    var evalResult = ats.EvaluateResumeAgainstJob(appItem.ResumeText, job.Title, job.Requirements, job.Skills, job.MinAiScore, providerLabel);
    var caller = await AiGatewayService.ResolveCallerAsync(httpReq, db);

    var atsCall = await aiGateway.CallAsync(
        atsCfg,
        "You are an ATS evaluator. Reply with a single concise JSON object only: {\"feedback\": \"1-2 sentence objective resume evaluation\"}.",
        $"Job Title: {job.Title}\nRequired Skills: {string.Join(", ", job.Skills ?? new())}\nResume:\n{(appItem.ResumeText.Length > 3500 ? appItem.ResumeText[..3500] : appItem.ResumeText)}",
        temperature: 0.2,
        maxTokens: 160
    );
    if (!string.IsNullOrWhiteSpace(atsCall.Content))
    {
        try
        {
            var rawJson = atsCall.Content.Trim().Trim('`');
            if (rawJson.StartsWith("json", StringComparison.OrdinalIgnoreCase)) rawJson = rawJson[4..].Trim();
            using var jdoc = JsonDocument.Parse(rawJson);
            if (jdoc.RootElement.TryGetProperty("feedback", out var fbProp) && !string.IsNullOrWhiteSpace(fbProp.GetString()))
            {
                evalResult = evalResult with { Feedback = $"{fbProp.GetString()} ({providerLabel} / {atsCfg.Model})" };
            }
        }
        catch { }
    }
    await aiGateway.LogUsageAsync(
        db,
        atsCfg,
        atsCall,
        caller ?? new UserEntity { Id = "", Name = req?.ActorName ?? "System", Role = "Admin" },
        $"ATS recalculate for {appItem.CandidateName} ({job.Title}, {evalResult.Score}%)"
    );

    var assignedQuiz = ats.FindQuizForJob(job, await db.Quizzes.AsNoTracking().ToListAsync());
    var now = DateTime.UtcNow.ToString("O");

    appItem.AiScore = evalResult.Score;
    appItem.AiFeedback = evalResult.Feedback;
    appItem.AiBreakdown = evalResult.Breakdown;

    var updatedHistory = new List<HistoryItem>(appItem.History);
    if (appItem.CurrentStep <= 4)
    {
        if (evalResult.Passed && assignedQuiz == null)
        {
            appItem.CurrentStep = 5;
            appItem.Status = "QuizSkipped";
            updatedHistory.Add(new HistoryItem
            {
                Step = 5,
                Stage = "Video submission",
                Actor = "System",
                Title = "No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.",
                Timestamp = now
            });
        }
        else
        {
            appItem.Status = evalResult.Status;
        }
    }

    updatedHistory.Add(new HistoryItem
    {
        Step = 4,
        Stage = "AI evaluation",
        Actor = string.IsNullOrWhiteSpace(req?.ActorName) ? "System" : req.ActorName,
        Title = $"Recalculated ATS score: {evalResult.Score}% (required {job.MinAiScore}%)",
        Timestamp = now
    });
    appItem.History = updatedHistory;

    AttachAppMetadataModified(db, appItem);
    await db.SaveChangesAsync();
    return Results.Ok(appItem);
});

app.MapPost("/api/applications/{id}/notes", async (string id, AddNoteRequest req, AppDbContext db) =>
{
    var appItem = await SelectAppMetadata(db.Applications.AsNoTracking().Where(a => a.Id == id)).FirstOrDefaultAsync();
    if (appItem == null) return Results.NotFound(new { error = "Application not found" });

    var text = (req.Text ?? string.Empty).Trim();
    if (string.IsNullOrEmpty(text)) return Results.BadRequest(new { error = "Note text is required" });

    var author = string.IsNullOrWhiteSpace(req.AuthorName)
        ? (string.IsNullOrWhiteSpace(req.ActorName) ? "Staff" : req.ActorName.Trim())
        : req.AuthorName.Trim();

    var notes = new List<InternalNote>(appItem.InternalNotes);
    notes.Insert(0, new InternalNote
    {
        Id = $"note-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        AuthorName = author,
        Text = text,
        CreatedAt = DateTime.UtcNow.ToString("O")
    });
    appItem.InternalNotes = notes;

    var entry = db.Applications.Attach(appItem);
    entry.State = EntityState.Unchanged;
    entry.Property(a => a.InternalNotes).IsModified = true;
    await db.SaveChangesAsync();
    return Results.Ok(appItem);
});

app.MapPost("/api/applications/{id}/workflow", async (string id, WorkflowActionRequest req, AppDbContext db, AtsEvaluatorService ats) =>
{
    var appItem = await SelectAppMetadata(db.Applications.AsNoTracking().Where(a => a.Id == id)).FirstOrDefaultAsync();
    if (appItem == null) return Results.NotFound(new { error = "Application not found" });

    var job = await db.Jobs.AsNoTracking().FirstOrDefaultAsync(j => j.Id == appItem.JobId);
    var jobTitle = job?.Title ?? "Job Opening";
    var now = DateTime.UtcNow.ToString("O");
    var payload = req.Payload;
    var actorName = GetStr(payload, "actorName") ?? "Super Admin";
    var history = new List<HistoryItem>(appItem.History);
    var videoDataChanged = false;

    switch (req.Action)
    {
        case "manual_ats_decision":
        {
            var proceed = GetBool(payload, "proceed") ?? false;
            var reason = GetStr(payload, "reason") ?? string.Empty;
            var assignedQuiz = ats.FindQuizForJob(job, await db.Quizzes.AsNoTracking().ToListAsync());
            var skipQuiz = proceed && assignedQuiz == null;

            appItem.CurrentStep = skipQuiz ? 5 : 4;
            appItem.Status = proceed ? (skipQuiz ? "QuizSkipped" : "AiPassed") : "AiRejected";
            appItem.AiFeedback = proceed
                ? (skipQuiz
                    ? $"[Manual TA Decision by {actorName}]: Approved to proceed directly to Step 6 Video Submission (no quiz assigned). {reason}".Trim()
                    : $"[Manual TA Decision by {actorName}]: Approved to proceed to Step 5 Online Quiz. {reason}".Trim())
                : $"[Manual TA Decision by {actorName}]: Not advanced. {reason}".Trim();

            history.Add(new HistoryItem
            {
                Step = 4,
                Stage = proceed ? (skipQuiz ? "AI evaluation" : "Online quiz") : "Not qualified (resume)",
                Actor = actorName,
                Title = $"Manual TA decision: {(proceed ? "proceed" : "reject")}{(string.IsNullOrWhiteSpace(reason) ? "" : $". {reason}")}",
                Timestamp = now
            });
            if (skipQuiz)
            {
                history.Add(new HistoryItem
                {
                    Step = 5,
                    Stage = "Video submission",
                    Actor = "System",
                    Title = "No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.",
                    Timestamp = now
                });
            }
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                proceed ? (skipQuiz ? "Manual TA Approval — Proceed to Video" : "Manual TA Approval — Proceed to Quiz") : "Application Update",
                proceed
                    ? (skipQuiz
                        ? $"{actorName} approved your application for \"{jobTitle}\". No quiz is assigned — proceed directly to Step 6: Video Submission."
                        : $"{actorName} approved your application for \"{jobTitle}\" to proceed to Step 5: Online Quiz.")
                    : $"Your application for \"{jobTitle}\" was not advanced.",
                proceed ? "success" : "rejected",
                "applications",
                "application",
                appItem.Id
            ));
            break;
        }

        case "submit_quiz":
        {
            var score = GetDouble(payload, "score") ?? 0;
            var passed = GetBool(payload, "passed") ?? false;
            appItem.QuizScore = score;
            appItem.CurrentStep = 5;
            appItem.Status = passed ? "QuizPassed" : "QuizFailed";
            history.Add(new HistoryItem
            {
                Step = 5,
                Stage = passed ? "Video submission" : "Not qualified (quiz)",
                Actor = appItem.CandidateName,
                Title = $"Quiz {(passed ? "passed" : "failed")} with {score}% (required 70.00%).",
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                passed ? "Step 5 Quiz Passed!" : "Step 5 Quiz Not Passed",
                passed
                    ? $"You scored {score}% on the \"{jobTitle}\" quiz. You can now proceed to Step 6: Video Interview."
                    : $"You scored {score}% on the \"{jobTitle}\" quiz (70% required to pass).",
                passed ? "success" : "rejected",
                "applications",
                "application",
                appItem.Id
            ));
            break;
        }

        case "submit_video":
        {
            var videoData = GetStr(payload, "videoDataBase64");
            var videoFileName = GetStr(payload, "videoFileName");
            var videoMimeType = GetStr(payload, "videoMimeType");
            var mode = GetStr(payload, "videoSubmissionMode") ?? "record";
            if (!string.IsNullOrWhiteSpace(videoData))
            {
                appItem.VideoDataBase64 = videoData;
                videoDataChanged = true;
                appItem.VideoMimeType = string.IsNullOrWhiteSpace(videoMimeType) ? "video/webm" : videoMimeType;
                appItem.VideoFileName = string.IsNullOrWhiteSpace(videoFileName)
                    ? (mode == "upload" ? "uploaded_video.mp4" : "live_recorded_video.webm")
                    : videoFileName;
                appItem.VideoSubmissionMode = mode;
                appItem.VideoUrl = $"/api/applications/{appItem.Id}/video?t={DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
            }
            else
            {
                appItem.VideoFileName = videoFileName;
                appItem.VideoMimeType = videoMimeType;
                appItem.VideoSubmissionMode = mode;
                appItem.VideoUrl = GetStr(payload, "videoUrl") ?? "recorded_video_session.webm";
            }
            appItem.VideoDurationSec = GetInt(payload, "durationSec") ?? 35;
            appItem.CurrentStep = 6;
            appItem.Status = "VideoSubmitted";
            var modeLabel = mode == "upload" ? "uploaded file" : "live recording";
            history.Add(new HistoryItem
            {
                Step = 6,
                Stage = "TA review",
                Actor = appItem.CandidateName,
                Title = $"Video submitted via {modeLabel} ({appItem.VideoDurationSec}s).",
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                "Step 6 Video Interview Submitted",
                $"Your video interview for \"{jobTitle}\" ({modeLabel}) has been submitted and is now awaiting Step 7: TA Review.",
                "info",
                "applications",
                "application",
                appItem.Id
            ));
            break;
        }

        case "delete_video":
        {
            appItem.VideoUrl = null;
            appItem.VideoDataBase64 = null;
            videoDataChanged = true;
            appItem.VideoFileName = null;
            appItem.VideoMimeType = null;
            appItem.VideoSubmissionMode = null;
            appItem.VideoDurationSec = null;
            appItem.VideoReview = null;
            appItem.CurrentStep = 6;
            appItem.Status = "VideoRequested";
            history.Add(new HistoryItem
            {
                Step = 6,
                Stage = "Video submission",
                Actor = actorName,
                Title = $"Video submission deleted by {actorName}. Candidate can re-record or re-upload.",
                Timestamp = now
            });
            break;
        }

        case "ta_review":
        {
            var approved = GetBool(payload, "approved") ?? true;
            var notes = GetStr(payload, "notes") ?? string.Empty;
            appItem.CurrentStep = 7;
            appItem.VideoReview = new VideoReviewInfo { ReviewerName = actorName, Approved = approved, ReviewedAt = now };
            appItem.Status = approved ? "TaApproved" : "Rejected";
            history.Add(new HistoryItem
            {
                Step = 7,
                Stage = approved ? "TA interview" : "Not selected",
                Actor = actorName,
                Title = $"TA review: {(approved ? "approved for interview." : "rejected.")} {(string.IsNullOrWhiteSpace(notes) ? "" : $"({notes})")}".Trim(),
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                approved ? "Step 7: TA Review Approved" : "Step 7: Application Not Selected",
                approved
                    ? $"Talent Acquisition approved your application for \"{jobTitle}\". Proceeding to Step 8: TA Interview."
                    : $"Your application for \"{jobTitle}\" was not selected during TA review.",
                approved ? "success" : "rejected",
                "applications",
                "application",
                appItem.Id
            ));
            break;
        }

        case "schedule_ta_interview":
        {
            var date = GetStr(payload, "date") ?? string.Empty;
            var time = GetStr(payload, "time") ?? string.Empty;
            var location = GetStr(payload, "location") ?? string.Empty;
            var mode = GetStr(payload, "mode") is "Online" or "Onsite"
                ? GetStr(payload, "mode")!
                : (location.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? "Online" : "Onsite");
            appItem.TaInterview = new InterviewDetails
            {
                Stage = "TA",
                Status = "Scheduled",
                Mode = mode,
                Date = date,
                Time = time,
                Location = location,
                Interviewer = GetStr(payload, "interviewer") ?? "Talent Acquisition Team",
                Notes = GetStr(payload, "notes") ?? string.Empty,
                UpdatedAt = now
            };
            appItem.Status = "TaInterviewScheduled";
            history.Add(new HistoryItem { Step = 8, Title = $"TA {mode} Interview Scheduled for {date} at {time} ({location})", Timestamp = now });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                "Step 8: TA Interview Scheduled",
                $"Your {mode} TA interview for \"{jobTitle}\" is scheduled on {date} at {time} ({location}). Confirm attendance or propose another time if you are unavailable.",
                "info",
                "applications",
                "interview",
                appItem.Id
            ));
            break;
        }

        case "schedule_hiring_interview":
        {
            var date = GetStr(payload, "date") ?? string.Empty;
            var time = GetStr(payload, "time") ?? string.Empty;
            var location = GetStr(payload, "location") ?? string.Empty;
            var mode = GetStr(payload, "mode") is "Online" or "Onsite"
                ? GetStr(payload, "mode")!
                : (location.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? "Online" : "Onsite");
            appItem.HiringInterview = new InterviewDetails
            {
                Stage = "HiringDepartment",
                Status = "Scheduled",
                Mode = mode,
                Date = date,
                Time = time,
                Location = location,
                Interviewer = GetStr(payload, "interviewer") ?? "Hiring Department Lead",
                Notes = GetStr(payload, "notes") ?? string.Empty,
                UpdatedAt = now
            };
            appItem.Status = "HiringInterviewScheduled";
            history.Add(new HistoryItem { Step = 9, Title = $"Hiring Dept {mode} Interview Scheduled for {date} at {time} ({location})", Timestamp = now });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                "Step 9: Hiring Department Interview Scheduled",
                $"Your {mode} Hiring Department interview for \"{jobTitle}\" is scheduled on {date} at {time} ({location}). Confirm attendance or propose another time if you are unavailable.",
                "info",
                "applications",
                "interview",
                appItem.Id
            ));
            break;
        }

        case "respond_interview":
        {
            var isHiring = GetStr(payload, "stage") == "HiringDepartment";
            var response = GetStr(payload, "response") ?? "confirm";
            var stepNum = isHiring ? 9 : 8;
            var stageLabel = isHiring ? "Hiring Dept" : "TA";
            var existing = (isHiring ? appItem.HiringInterview : appItem.TaInterview) ?? new InterviewDetails { Stage = isHiring ? "HiringDepartment" : "TA" };

            var candidateUsersForNotify = await db.Users.AsNoTracking()
                .Where(u => !u.IsBlocked)
                .Select(u => new { u.Id, u.Role, u.Name, u.IsBlocked })
                .ToListAsync();
            var recipientIds = ats.ResolveInterviewRecipientIds(
                candidateUsersForNotify.Select(u => (u.Id, u.Role, u.Name, u.IsBlocked)),
                isHiring,
                existing.Interviewer,
                appItem.CandidateId
            );

            if (response == "confirm")
            {
                var candidateNote = GetStr(payload, "candidateNote") ?? "Candidate confirmed availability.";
                existing.Status = "Confirmed";
                existing.CandidateNote = candidateNote;
                existing.UpdatedAt = now;
                appItem.Status = isHiring ? "HiringInterviewConfirmed" : "TaInterviewConfirmed";
                history.Add(new HistoryItem { Step = stepNum, Title = $"Candidate Confirmed {stageLabel} Interview ({existing.Date} at {existing.Time})", Timestamp = now });

                foreach (var staffId in recipientIds)
                {
                    db.Notifications.Add(ats.BuildNotification(
                        staffId,
                        $"Step {stepNum}: {stageLabel} Interview Confirmed",
                        $"{appItem.CandidateName} confirmed attendance for the {existing.Mode ?? "scheduled"} interview for \"{jobTitle}\" on {existing.Date} at {existing.Time} ({existing.Location}).",
                        "success",
                        "applications",
                        "interview",
                        appItem.Id
                    ));
                }
            }
            else
            {
                var proposedDate = GetStr(payload, "proposedDate") ?? string.Empty;
                var proposedTime = GetStr(payload, "proposedTime") ?? string.Empty;
                var note = GetStr(payload, "candidateNote") ?? "Not available on scheduled date/time.";
                existing.Status = "RescheduleRequested";
                existing.ProposedDate = proposedDate;
                existing.ProposedTime = proposedTime;
                existing.CandidateNote = note;
                existing.UpdatedAt = now;
                appItem.Status = isHiring ? "HiringInterviewRescheduleRequested" : "TaInterviewRescheduleRequested";
                history.Add(new HistoryItem { Step = stepNum, Title = $"Candidate Requested Reschedule ({proposedDate} {proposedTime} — {note})", Timestamp = now });
                db.Notifications.Add(ats.BuildNotification(
                    appItem.CandidateId,
                    $"Reschedule Request Sent ({(isHiring ? "Step 9" : "Step 8")})",
                    $"Your proposed availability ({proposedDate} {proposedTime}) for \"{jobTitle}\" has been shared with the interview team.",
                    "info",
                    "applications",
                    "interview",
                    appItem.Id
                ));

                foreach (var staffId in recipientIds)
                {
                    db.Notifications.Add(ats.BuildNotification(
                        staffId,
                        $"Step {stepNum}: {stageLabel} Reschedule Requested",
                        $"{appItem.CandidateName} requested to reschedule the interview for \"{jobTitle}\". Proposed: {proposedDate} {proposedTime}. {note}".Trim(),
                        "info",
                        "applications",
                        "interview",
                        appItem.Id
                    ));
                }
            }

            if (isHiring) appItem.HiringInterview = existing;
            else appItem.TaInterview = existing;
            break;
        }

        case "update_interview":
        {
            var isHiring = GetStr(payload, "stage") == "HiringDepartment";
            var stepNum = isHiring ? 9 : 8;
            var date = GetStr(payload, "date") ?? string.Empty;
            var time = GetStr(payload, "time") ?? string.Empty;
            var location = GetStr(payload, "location") ?? string.Empty;
            var existing = (isHiring ? appItem.HiringInterview : appItem.TaInterview) ?? new InterviewDetails { Stage = isHiring ? "HiringDepartment" : "TA" };
            var mode = GetStr(payload, "mode") is "Online" or "Onsite"
                ? GetStr(payload, "mode")!
                : (existing.Mode ?? (location.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? "Online" : "Onsite"));

            existing.Status = "Scheduled";
            existing.Mode = mode;
            existing.Date = date;
            existing.Time = time;
            existing.Location = location;
            existing.Notes = GetStr(payload, "notes") ?? existing.Notes ?? string.Empty;
            existing.ProposedDate = null;
            existing.ProposedTime = null;
            existing.UpdatedAt = now;

            if (isHiring) appItem.HiringInterview = existing;
            else appItem.TaInterview = existing;

            appItem.Status = isHiring ? "HiringInterviewScheduled" : "TaInterviewScheduled";
            history.Add(new HistoryItem { Step = stepNum, Title = $"{mode} Interview Schedule Updated to {date} at {time} ({location})", Timestamp = now });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                $"Interview Rescheduled ({(isHiring ? "Step 9" : "Step 8")})",
                $"Your {mode} interview for \"{jobTitle}\" has been updated to {date} at {time} ({location}).",
                "info",
                "applications",
                "interview",
                appItem.Id
            ));
            break;
        }

        case "ta_interview":
        case "complete_ta_interview":
        {
            if (appItem.TaInterview?.Status != "Confirmed")
            {
                return Results.BadRequest(new { error = "Cannot complete TA interview until the candidate confirms attendance." });
            }
            var recommended = GetBool(payload, "recommended") ?? true;
            var rating = GetInt(payload, "rating") ?? 4;
            var feedback = GetStr(payload, "feedback") ?? "Recommended to advance.";
            appItem.CurrentStep = 8;
            var existing = appItem.TaInterview ?? new InterviewDetails { Stage = "TA" };
            existing.Stage = "TA";
            existing.Status = "Completed";
            existing.Date = GetStr(payload, "date") ?? (string.IsNullOrWhiteSpace(existing.Date) ? "Completed" : existing.Date);
            existing.Time = GetStr(payload, "time") ?? existing.Time;
            existing.Location = GetStr(payload, "location") ?? (string.IsNullOrWhiteSpace(existing.Location) ? "Onsite / Video" : existing.Location);
            existing.ReviewerName = actorName;
            existing.Rating = rating;
            existing.Feedback = feedback;
            existing.Recommended = recommended;
            existing.UpdatedAt = now;
            appItem.TaInterview = existing;
            appItem.Status = recommended ? "TaInterviewCompleted" : "Rejected";
            history.Add(new HistoryItem
            {
                Step = 8,
                Stage = recommended ? "Hiring dept. interview" : "Not selected",
                Actor = actorName,
                Title = recommended ? "TA interview passed. Forwarded to the hiring department." : "TA interview completed: Not recommended.",
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                recommended ? "Step 8: TA Interview Passed" : "Step 8: TA Interview Outcome",
                recommended
                    ? $"Your TA interview for \"{jobTitle}\" is complete and recommended. Advancing to Step 9: Hiring Department Interview."
                    : $"Your TA interview for \"{jobTitle}\" was not recommended to advance.",
                recommended ? "success" : "rejected",
                "applications",
                "interview",
                appItem.Id
            ));
            break;
        }

        case "hiring_interview":
        case "complete_hiring_interview":
        {
            if (appItem.HiringInterview?.Status != "Confirmed")
            {
                return Results.BadRequest(new { error = "Cannot complete Hiring Department interview until the candidate confirms attendance." });
            }
            var approved = GetBool(payload, "approved") ?? true;
            var rating = GetInt(payload, "rating") ?? 4;
            var feedback = GetStr(payload, "feedback") ?? "Approved by Hiring Department.";
            appItem.CurrentStep = 9;
            var existing = appItem.HiringInterview ?? new InterviewDetails { Stage = "HiringDepartment" };
            existing.Stage = "HiringDepartment";
            existing.Status = "Completed";
            existing.Date = GetStr(payload, "date") ?? (string.IsNullOrWhiteSpace(existing.Date) ? "Completed" : existing.Date);
            existing.Time = GetStr(payload, "time") ?? existing.Time;
            existing.Location = GetStr(payload, "location") ?? (string.IsNullOrWhiteSpace(existing.Location) ? "Onsite / Video" : existing.Location);
            existing.ReviewerName = actorName;
            existing.Rating = rating;
            existing.Feedback = feedback;
            existing.Approved = approved;
            existing.UpdatedAt = now;
            appItem.HiringInterview = existing;
            appItem.Status = approved ? "HiringDeptApproved" : "Rejected";
            history.Add(new HistoryItem
            {
                Step = 9,
                Stage = approved ? "Final approval" : "Not selected",
                Actor = actorName,
                Title = approved ? "Hiring department approved the candidate." : "Hiring department did not approve the candidate.",
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                approved ? "Step 9: Hiring Dept Approved!" : "Step 9: Hiring Dept Decision",
                approved
                    ? $"Hiring Department approved your interview for \"{jobTitle}\". Advancing to HR & LMS pre-onboarding."
                    : $"Hiring Department did not approve the application for \"{jobTitle}\".",
                approved ? "success" : "rejected",
                "applications",
                "interview",
                appItem.Id
            ));
            break;
        }

        case "forward_to_hr":
        {
            appItem.CurrentStep = 11;
            appItem.ForwardToHr = true;
            appItem.LmsEnrolled = true;
            appItem.FinalApproval = new FinalApprovalInfo { ApprovedBy = actorName, ApprovedAt = now };
            appItem.Status = "ForwardedToHr";
            history.Add(new HistoryItem
            {
                Step = 10,
                Stage = "Final approval",
                Actor = actorName,
                Title = "Final approval granted and forwarded to HR & Pre-Onboarding LMS.",
                Timestamp = now
            });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                "Steps 10-11: Forwarded to HR & LMS Enrolled",
                $"You are enrolled in the Pre-Onboarding Learning Portal for \"{jobTitle}\". HR will issue your formal offer letter in Step 12.",
                "success",
                "learning",
                "application",
                appItem.Id
            ));
            break;
        }

        case "issue_offer":
        {
            var wasIssuedOrNegotiating = appItem.OfferIssued || appItem.OfferNegotiation != null;
            appItem.CurrentStep = 12;
            appItem.OfferIssued = true;
            appItem.OfferAccepted = false;
            appItem.Status = "OfferIssued";
            if (appItem.OfferNegotiation != null) appItem.OfferNegotiation.Status = "Reviewed";
            var opName = GetStr(payload, "operatorName") ?? actorName ?? "HR Officer";
            appItem.OfferLetter = new OfferLetter
            {
                CandidateName = appItem.CandidateName,
                CandidateEmail = appItem.CandidateEmail,
                JobTitle = GetStr(payload, "title") ?? jobTitle,
                Department = GetStr(payload, "department") ?? job?.Department ?? "Engineering",
                EmploymentType = GetStr(payload, "employmentType") ?? job?.Type ?? "Full-time",
                Salary = GetStr(payload, "salary") ?? "$135,000 / yr",
                StartDate = GetStr(payload, "startDate") ?? DateTime.UtcNow.AddDays(14).ToString("yyyy-MM-dd"),
                ValidUntil = GetStr(payload, "validUntil") ?? DateTime.UtcNow.AddDays(7).ToString("yyyy-MM-dd"),
                Location = GetStr(payload, "location") ?? job?.Location ?? "Remote / Hybrid",
                OperatorName = opName,
                AdditionalTerms = GetStr(payload, "additionalTerms") ?? string.Empty,
                Body = GetStr(payload, "body") ?? string.Empty,
                IssuedAt = now
            };
            history.Add(new HistoryItem { Step = 12, Stage = "Offer extended", Actor = opName, Title = wasIssuedOrNegotiating ? "Revised offer letter issued." : "Offer letter issued.", Timestamp = now });
            db.Notifications.Add(ats.BuildNotification(
                appItem.CandidateId,
                wasIssuedOrNegotiating ? "Step 12: Revised Offer Letter Issued!" : "Step 12: Formal Offer Letter Issued!",
                $"You have received a {(wasIssuedOrNegotiating ? "revised " : "")}formal offer letter for \"{appItem.OfferLetter.JobTitle}\" ({appItem.OfferLetter.Salary}). Open your application to review the full letter and accept, negotiate, or decline.",
                "success",
                "applications",
                "offer",
                appItem.Id
            ));
            break;
        }

        case "respond_offer":
        {
            var negotiate = GetBool(payload, "negotiate") ?? false;
            if (negotiate)
            {
                var requestedSalary = (GetStr(payload, "requestedSalary") ?? string.Empty).Trim();
                if (string.IsNullOrWhiteSpace(requestedSalary))
                {
                    return Results.BadRequest(new { error = "Please enter a counter-offer compensation amount." });
                }
                if (ats.IsSameOfferCompensation(appItem.OfferLetter?.Salary, requestedSalary))
                {
                    return Results.BadRequest(new
                    {
                        error = $"Counter-offer compensation cannot be the same as the offered amount ({appItem.OfferLetter?.Salary}). Please enter a different figure or accept the offer."
                    });
                }
                var note = (GetStr(payload, "note") ?? string.Empty).Trim();
                appItem.OfferAccepted = false;
                appItem.CurrentStep = 12;
                appItem.Status = "OfferNegotiating";
                appItem.OfferNegotiation = new OfferNegotiationInfo
                {
                    RequestedSalary = requestedSalary,
                    Note = note,
                    RequestedAt = now,
                    Status = "Pending"
                };
                history.Add(new HistoryItem { Step = 12, Stage = "Offer negotiation", Actor = appItem.CandidateName, Title = $"Candidate requested offer negotiation ({requestedSalary})", Timestamp = now });
                db.Notifications.Add(ats.BuildNotification(
                    appItem.CandidateId,
                    "Step 12: Counter-Offer Submitted",
                    $"Your negotiation request ({requestedSalary}) for \"{jobTitle}\" has been sent to HR for review.",
                    "info",
                    "applications",
                    "offer",
                    appItem.Id
                ));
                var hrStaffIds = await db.Users.AsNoTracking()
                    .Where(u => u.Role == "HR" || u.Role == "SuperAdmin")
                    .Select(u => u.Id)
                    .ToListAsync();
                foreach (var staffId in hrStaffIds)
                {
                    db.Notifications.Add(ats.BuildNotification(
                        staffId,
                        "Offer Negotiation Requested",
                        $"{appItem.CandidateName} proposed {requestedSalary} for \"{jobTitle}\". {note}".Trim(),
                        "info",
                        "applications",
                        "offer",
                        appItem.Id
                    ));
                }
            }
            else
            {
                var accepted = GetBool(payload, "accepted") ?? false;
                appItem.OfferAccepted = accepted;
                if (accepted)
                {
                    appItem.CurrentStep = 13;
                    appItem.Status = "OnboardedEmployee";
                    history.Add(new HistoryItem { Step = 13, Stage = "Onboarding", Actor = appItem.CandidateName, Title = "Candidate accepted the offer.", Timestamp = now });
                    db.Notifications.Add(ats.BuildNotification(
                        appItem.CandidateId,
                        "Step 13: Welcome Onboard!",
                        $"Congratulations! You accepted the formal offer for \"{jobTitle}\" and are now onboarded.",
                        "success",
                        "applications",
                        "offer",
                        appItem.Id
                    ));
                }
                else
                {
                    appItem.Status = "OfferDeclined";
                    history.Add(new HistoryItem { Step = 13, Stage = "Offer declined", Actor = appItem.CandidateName, Title = "Offer declined by candidate.", Timestamp = now });
                    db.Notifications.Add(ats.BuildNotification(
                        appItem.CandidateId,
                        "Step 13: Offer Declined",
                        $"You declined the offer for \"{jobTitle}\".",
                        "info",
                        "applications",
                        "offer",
                        appItem.Id
                    ));
                }
            }
            break;
        }

        default:
            return Results.BadRequest(new { error = "Unknown workflow action" });
    }

    appItem.History = history;
    AttachAppMetadataModified(db, appItem, videoDataChanged);
    await db.SaveChangesAsync();
    return Results.Ok(appItem);
});

// ==================== LEARNING MODULES ====================
app.MapGet("/api/learning", async (AppDbContext db) => Results.Ok(await db.LearningModules.AsNoTracking().ToListAsync()));

app.MapPost("/api/learning", async (LearningModuleUpsertRequest req, AppDbContext db) =>
{
    var title = (req.Title ?? string.Empty).Trim();
    if (string.IsNullOrWhiteSpace(title))
    {
        return Results.BadRequest(new { error = "Module title is required" });
    }

    var mod = new LearningModuleEntity
    {
        Id = $"mod-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
        Title = title,
        Description = (req.Description ?? string.Empty).Trim(),
        Duration = string.IsNullOrWhiteSpace(req.Duration) ? "30 mins" : req.Duration.Trim(),
        DueDate = string.IsNullOrWhiteSpace(req.DueDate) ? null : req.DueDate.Trim(),
        AssignedRoles = req.AssignedRoles?.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim()).Distinct().ToList() ?? new(),
        Completed = false
    };

    db.LearningModules.Add(mod);
    await db.SaveChangesAsync();
    return Results.Ok(new { module = mod, modules = await db.LearningModules.ToListAsync() });
});

app.MapPut("/api/learning/{id}", async (string id, LearningModuleUpsertRequest req, AppDbContext db) =>
{
    var mod = await db.LearningModules.FindAsync(id);
    if (mod == null)
    {
        return Results.NotFound(new { error = "Learning module not found" });
    }

    if (!string.IsNullOrWhiteSpace(req.Title)) mod.Title = req.Title.Trim();
    if (req.Description != null) mod.Description = req.Description.Trim();
    if (!string.IsNullOrWhiteSpace(req.Duration)) mod.Duration = req.Duration.Trim();
    mod.DueDate = string.IsNullOrWhiteSpace(req.DueDate) ? null : req.DueDate.Trim();
    if (req.AssignedRoles != null)
    {
        mod.AssignedRoles = req.AssignedRoles.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim()).Distinct().ToList();
    }
    if (req.Completed.HasValue) mod.Completed = req.Completed.Value;

    await db.SaveChangesAsync();
    return Results.Ok(new { module = mod, modules = await db.LearningModules.ToListAsync() });
});

app.MapDelete("/api/learning/{id}", async (string id, AppDbContext db) =>
{
    var mod = await db.LearningModules.FindAsync(id);
    if (mod == null)
    {
        return Results.NotFound(new { error = "Learning module not found" });
    }
    db.LearningModules.Remove(mod);
    await db.SaveChangesAsync();
    return Results.Ok(new { success = true, modules = await db.LearningModules.ToListAsync() });
});

app.MapPost("/api/learning/{id}/complete", async (string id, AppDbContext db) =>
{
    var mod = await db.LearningModules.FindAsync(id);
    if (mod != null)
    {
        mod.Completed = true;
        await db.SaveChangesAsync();
    }
    return Results.Ok(await db.LearningModules.ToListAsync());
});

if (spaStaticRoot != null)
{
    app.MapFallback(async context =>
    {
        var indexFile = Path.Combine(spaStaticRoot, "index.html");
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.SendFileAsync(indexFile);
    });
}
else
{
    app.MapGet("/", () => Results.Text(
        "TalentAcquisition ASP.NET Core API + SQL Server is running on /api/*. Run 'npm run build' in the repository root so Visual Studio serves the compiled React frontend directly, or run Vite dev server with DOTNET_BACKEND_URL=http://localhost:5050.",
        "text/plain"
    ));
}

app.Run();

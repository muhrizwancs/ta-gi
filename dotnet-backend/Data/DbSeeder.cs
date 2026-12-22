using Microsoft.EntityFrameworkCore;
using TalentAcquisition.Api.Models;

namespace TalentAcquisition.Api.Data;

public static class DbSeeder
{
    public const string SuperAdminEmail = "muhrizwan@gmail.com";

    public static async Task SeedAsync(AppDbContext db, IConfiguration config)
    {
        await db.Database.EnsureCreatedAsync();
        await EnsureAiSchemaAsync(db);

        // Ensure new Video/OfferNegotiation/WorkMode/User/LearningModules columns exist on SQL Server databases created before this update
        if (db.Database.IsSqlServer())
        {
            await db.Database.ExecuteSqlRawAsync(@"
                IF COL_LENGTH('Applications', 'VideoFileName') IS NULL ALTER TABLE Applications ADD VideoFileName nvarchar(max) NULL;
                IF COL_LENGTH('Applications', 'VideoMimeType') IS NULL ALTER TABLE Applications ADD VideoMimeType nvarchar(max) NULL;
                IF COL_LENGTH('Applications', 'VideoSubmissionMode') IS NULL ALTER TABLE Applications ADD VideoSubmissionMode nvarchar(max) NULL;
                IF COL_LENGTH('Applications', 'VideoDataBase64') IS NULL ALTER TABLE Applications ADD VideoDataBase64 nvarchar(max) NULL;
                IF COL_LENGTH('Applications', 'OfferNegotiation') IS NULL ALTER TABLE Applications ADD OfferNegotiation nvarchar(max) NULL;
                IF COL_LENGTH('Jobs', 'WorkMode') IS NULL ALTER TABLE Jobs ADD WorkMode nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'Phone') IS NULL ALTER TABLE Users ADD Phone nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'Headline') IS NULL ALTER TABLE Users ADD Headline nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'Bio') IS NULL ALTER TABLE Users ADD Bio nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'CvFileName') IS NULL ALTER TABLE Users ADD CvFileName nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'CvFileBase64') IS NULL ALTER TABLE Users ADD CvFileBase64 nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'CvText') IS NULL ALTER TABLE Users ADD CvText nvarchar(max) NULL;
                IF COL_LENGTH('Users', 'CvUpdatedAt') IS NULL ALTER TABLE Users ADD CvUpdatedAt nvarchar(max) NULL;
                IF COL_LENGTH('LearningModules', 'DueDate') IS NULL ALTER TABLE LearningModules ADD DueDate nvarchar(max) NULL;
                IF COL_LENGTH('LearningModules', 'AssignedRoles') IS NULL ALTER TABLE LearningModules ADD AssignedRoles nvarchar(max) NULL;
                IF COL_LENGTH('Notifications', 'ActionTab') IS NULL ALTER TABLE Notifications ADD ActionTab nvarchar(max) NULL;
                IF COL_LENGTH('Notifications', 'TargetType') IS NULL ALTER TABLE Notifications ADD TargetType nvarchar(max) NULL;
                IF COL_LENGTH('Notifications', 'TargetId') IS NULL ALTER TABLE Notifications ADD TargetId nvarchar(max) NULL;
                IF OBJECT_ID('AiFeatureConfigs', 'U') IS NULL
                CREATE TABLE AiFeatureConfigs (
                    FeatureKey nvarchar(100) NOT NULL PRIMARY KEY,
                    DisplayName nvarchar(max) NOT NULL DEFAULT '',
                    Description nvarchar(max) NOT NULL DEFAULT '',
                    Enabled bit NOT NULL DEFAULT 1,
                    Provider nvarchar(100) NOT NULL DEFAULT 'Gemini',
                    CustomProviderName nvarchar(max) NOT NULL DEFAULT '',
                    Model nvarchar(200) NOT NULL DEFAULT 'gemini-2.5-flash',
                    ApiUrl nvarchar(max) NOT NULL DEFAULT '',
                    ApiKey nvarchar(max) NOT NULL DEFAULT '',
                    UseSharedKey bit NOT NULL DEFAULT 1,
                    FallbackToLocal bit NOT NULL DEFAULT 1,
                    InputCostPerMillion float NOT NULL DEFAULT 0,
                    OutputCostPerMillion float NOT NULL DEFAULT 0,
                    UpdatedAt nvarchar(100) NOT NULL DEFAULT '',
                    UpdatedBy nvarchar(200) NULL
                );
                IF OBJECT_ID('AiUsageLogs', 'U') IS NULL
                CREATE TABLE AiUsageLogs (
                    Id nvarchar(100) NOT NULL PRIMARY KEY,
                    FeatureKey nvarchar(100) NOT NULL DEFAULT '',
                    FeatureName nvarchar(200) NOT NULL DEFAULT '',
                    Provider nvarchar(100) NOT NULL DEFAULT '',
                    Model nvarchar(200) NOT NULL DEFAULT '',
                    EndpointUsed nvarchar(max) NOT NULL DEFAULT '',
                    UserId nvarchar(100) NULL,
                    UserName nvarchar(200) NULL,
                    UserRole nvarchar(100) NULL,
                    PromptTokens int NOT NULL DEFAULT 0,
                    CompletionTokens int NOT NULL DEFAULT 0,
                    TotalTokens int NOT NULL DEFAULT 0,
                    EstimatedCostUsd float NOT NULL DEFAULT 0,
                    LatencyMs bigint NOT NULL DEFAULT 0,
                    Status nvarchar(50) NOT NULL DEFAULT 'Success',
                    IsFallback bit NOT NULL DEFAULT 0,
                    Summary nvarchar(max) NULL,
                    ErrorMessage nvarchar(max) NULL,
                    CreatedAt nvarchar(100) NOT NULL DEFAULT ''
                );
            ");
        }
        else if (db.Database.IsSqlite())
        {
            await EnsureSqliteColumnsAsync(db, "Users", new Dictionary<string, string>
            {
                ["AssignedPermissions"] = "TEXT NOT NULL DEFAULT '[]'"
            });
            await EnsureSqliteColumnsAsync(db, "LearningModules", new Dictionary<string, string>
            {
                ["DueDate"] = "TEXT NULL",
                ["AssignedRoles"] = "TEXT NOT NULL DEFAULT '[]'"
            });
            await EnsureSqliteColumnsAsync(db, "Notifications", new Dictionary<string, string>
            {
                ["ActionTab"] = "TEXT NULL",
                ["TargetType"] = "TEXT NULL",
                ["TargetId"] = "TEXT NULL"
            });
            await db.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS AiFeatureConfigs (
                    FeatureKey TEXT NOT NULL PRIMARY KEY,
                    DisplayName TEXT NOT NULL DEFAULT '',
                    Description TEXT NOT NULL DEFAULT '',
                    Enabled INTEGER NOT NULL DEFAULT 1,
                    Provider TEXT NOT NULL DEFAULT 'Gemini',
                    CustomProviderName TEXT NOT NULL DEFAULT '',
                    Model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
                    ApiUrl TEXT NOT NULL DEFAULT '',
                    ApiKey TEXT NOT NULL DEFAULT '',
                    UseSharedKey INTEGER NOT NULL DEFAULT 1,
                    FallbackToLocal INTEGER NOT NULL DEFAULT 1,
                    InputCostPerMillion REAL NOT NULL DEFAULT 0,
                    OutputCostPerMillion REAL NOT NULL DEFAULT 0,
                    UpdatedAt TEXT NOT NULL DEFAULT '',
                    UpdatedBy TEXT NULL
                );
                CREATE TABLE IF NOT EXISTS AiUsageLogs (
                    Id TEXT NOT NULL PRIMARY KEY,
                    FeatureKey TEXT NOT NULL DEFAULT '',
                    FeatureName TEXT NOT NULL DEFAULT '',
                    Provider TEXT NOT NULL DEFAULT '',
                    Model TEXT NOT NULL DEFAULT '',
                    EndpointUsed TEXT NOT NULL DEFAULT '',
                    UserId TEXT NULL,
                    UserName TEXT NULL,
                    UserRole TEXT NULL,
                    PromptTokens INTEGER NOT NULL DEFAULT 0,
                    CompletionTokens INTEGER NOT NULL DEFAULT 0,
                    TotalTokens INTEGER NOT NULL DEFAULT 0,
                    EstimatedCostUsd REAL NOT NULL DEFAULT 0,
                    LatencyMs INTEGER NOT NULL DEFAULT 0,
                    Status TEXT NOT NULL DEFAULT 'Success',
                    IsFallback INTEGER NOT NULL DEFAULT 0,
                    Summary TEXT NULL,
                    ErrorMessage TEXT NULL,
                    CreatedAt TEXT NOT NULL DEFAULT ''
                );
            ");
        }

        AiConfigEntity? legacyAiCfg = await db.AiConfigs.OrderBy(c => c.Id).FirstOrDefaultAsync();
        if (legacyAiCfg == null)
        {
            legacyAiCfg = new AiConfigEntity
            {
                Provider = config["AiConfig:Provider"] ?? "Gemini",
                CustomProviderName = config["AiConfig:CustomProviderName"] ?? string.Empty,
                Model = config["AiConfig:Model"] ?? "gemini-2.5-flash",
                ApiUrl = config["AiConfig:ApiUrl"] ?? "https://generativelanguage.googleapis.com/v1beta/openai/",
                ApiKey = config["AiConfig:ApiKey"] ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? string.Empty
            };
            db.AiConfigs.Add(legacyAiCfg);
        }

        if (!await db.AiFeatureConfigs.AnyAsync())
        {
            db.AiFeatureConfigs.AddRange(TalentAcquisition.Api.Services.AiGatewayService.BuildDefaultFeatureConfigs(legacyAiCfg));
        }
        else
        {
            var removedInterviewAssist = await db.AiFeatureConfigs
                .Where(f => f.FeatureKey == "interview_assist")
                .ToListAsync();
            if (removedInterviewAssist.Count > 0)
            {
                db.AiFeatureConfigs.RemoveRange(removedInterviewAssist);
            }
        }

        if (!await db.Roles.AnyAsync())
        {
            db.Roles.AddRange(
                new RoleEntity
                {
                    Id = "r1",
                    Name = "SuperAdmin",
                    Description = "Full system access and settings configuration.",
                    Permissions = new() { "manage_jobs", "review_applications", "issue_offers", "manage_users", "manage_quizzes", "manage_lms", "ai_models", "ai_logs", "override_ats" }
                },
                new RoleEntity
                {
                    Id = "r2",
                    Name = "TalentAcquisition",
                    Description = "Manages job postings and candidate screening.",
                    Permissions = new() { "manage_jobs", "review_applications", "manage_quizzes", "override_ats" }
                },
                new RoleEntity
                {
                    Id = "r3",
                    Name = "Management",
                    Description = "Executive video review and strategic oversight.",
                    Permissions = new() { "review_applications" }
                },
                new RoleEntity
                {
                    Id = "r4",
                    Name = "HiringDepartment",
                    Description = "Department technical interviews and final approvals.",
                    Permissions = new() { "review_applications" }
                },
                new RoleEntity
                {
                    Id = "r5",
                    Name = "HR",
                    Description = "Issues offer letters and manages onboarding.",
                    Permissions = new() { "issue_offers", "review_applications" }
                },
                new RoleEntity
                {
                    Id = "r6",
                    Name = "Candidate",
                    Description = "Applies for jobs, takes quizzes, records video.",
                    Permissions = new() { "take_quizzes", "view_jobs" }
                }
            );
        }
        else
        {
            var superAdminRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "SuperAdmin");
            if (superAdminRole != null)
            {
                var updatedPerms = new List<string>(superAdminRole.Permissions);
                var changed = false;
                foreach (var p in new[] { "manage_lms", "ai_models", "ai_logs" })
                {
                    if (!updatedPerms.Contains(p))
                    {
                        updatedPerms.Add(p);
                        changed = true;
                    }
                }
                if (changed) superAdminRole.Permissions = updatedPerms;
            }
        }

        if (!await db.Users.AnyAsync())
        {
            db.Users.AddRange(
                new UserEntity { Id = "1", Name = "Mohammad Rizwan", Email = SuperAdminEmail, Password = "rizwan1234", Role = "SuperAdmin", Department = "Executive", IsActive = true, IsBlocked = false },
                new UserEntity { Id = "2", Name = "TA Manager", Email = "demo.talentacquisition@talentacquisition.local", Password = "rizwan1234", Role = "TalentAcquisition", Department = "Talent Acquisition", IsActive = true, IsBlocked = false },
                new UserEntity { Id = "3", Name = "Executive Director", Email = "demo.management@talentacquisition.local", Password = "rizwan1234", Role = "Management", Department = "Executive", IsActive = true, IsBlocked = false },
                new UserEntity { Id = "4", Name = "Lead Engineer", Email = "demo.hiringdepartment@talentacquisition.local", Password = "rizwan1234", Role = "HiringDepartment", Department = "Engineering", IsActive = true, IsBlocked = false },
                new UserEntity { Id = "5", Name = "HR Officer", Email = "demo.hrdepartment@talentacquisition.local", Password = "rizwan1234", Role = "HR", Department = "Human Resources", IsActive = true, IsBlocked = false },
                new UserEntity
                {
                    Id = "6",
                    Name = "Alex Candidate",
                    Email = "demo.candidate@talentacquisition.local",
                    Password = "rizwan1234",
                    Role = "Candidate",
                    Department = "Applicant",
                    IsActive = true,
                    IsBlocked = false,
                    Phone = "+1 (555) 349-2810",
                    Headline = "Senior Full Stack .NET & React Engineer",
                    Bio = "Passionate full-stack developer with 6+ years building distributed cloud applications and enterprise platforms.",
                    CvFileName = "Alex_Candidate_CV.pdf",
                    CvText = "Alex Candidate\nSenior Software Engineer with 6 years experience in C#, .NET Core, ASP.NET Core, React, TypeScript, and SQL Server. Microservices and cloud architecture.",
                    CvUpdatedAt = DateTime.UtcNow.AddDays(-2).ToString("O")
                }
            );
        }

        if (!await db.Jobs.AnyAsync())
        {
            var now = DateTime.UtcNow.ToString("O");
            db.Jobs.AddRange(
                new JobEntity
                {
                    Id = "job-1",
                    Title = "Senior .NET & React Engineer",
                    Department = "Engineering",
                    WorkMode = "Remote",
                    Location = "Remote",
                    Type = "Full-time",
                    Description = "We are looking for an experienced Senior Full Stack Engineer with expertise in .NET Core, C#, React, and Cloud Infrastructure.",
                    Requirements = "5+ years experience with C#, .NET, ASP.NET Core, React, TypeScript, SQL Server.",
                    Skills = new() { "C#", ".NET", "ASP.NET Core", "React", "TypeScript", "SQL Server" },
                    QuizId = "quiz-1",
                    MinAiScore = 70,
                    Status = "Published",
                    CreatedAt = now
                },
                new JobEntity
                {
                    Id = "job-2",
                    Title = "Product Manager - AI Platform",
                    Department = "Product",
                    WorkMode = "Onsite",
                    Location = "New York, NY",
                    Type = "Full-time",
                    Description = "Lead product strategy and execution for our AI-powered hiring and talent acquisition workflow platform.",
                    Requirements = "4+ years in product management, experience with AI/ML products, agile methodologies.",
                    Skills = new() { "Product Management", "AI/ML", "Agile" },
                    MinAiScore = 65,
                    Status = "Published",
                    CreatedAt = now
                }
            );
        }

        if (!await db.Quizzes.AnyAsync())
        {
            db.Quizzes.Add(new QuizEntity
            {
                Id = "quiz-1",
                JobId = "job-1",
                Title = ".NET & System Architecture Assessment",
                PassingScore = 70,
                Questions = new()
                {
                    new QuizQuestion
                    {
                        Id = "q1",
                        Text = "What is the primary benefit of Dependency Injection in ASP.NET Core?",
                        Options = new() { "Tight coupling", "Loose coupling and testability", "Faster database queries", "Smaller bundle size" },
                        Correct = 1
                    },
                    new QuizQuestion
                    {
                        Id = "q2",
                        Text = "Which HTTP status code indicates resource creation successfully?",
                        Options = new() { "200 OK", "201 Created", "204 No Content", "400 Bad Request" },
                        Correct = 1
                    },
                    new QuizQuestion
                    {
                        Id = "q3",
                        Text = "What is async/await used for in C#?",
                        Options = new() { "Multi-threading", "Non-blocking asynchronous I/O operations", "Garbage collection", "Memory allocation" },
                        Correct = 1
                    }
                }
            });
        }

        if (!await db.Applications.AnyAsync())
        {
            var twoDaysAgo = DateTime.UtcNow.AddDays(-2).ToString("O");
            var threeDaysAgo = DateTime.UtcNow.AddDays(-3).ToString("O");
            db.Applications.Add(new ApplicationEntity
            {
                Id = "app-1",
                JobId = "job-1",
                CandidateId = "6",
                CandidateName = "Alex Candidate",
                CandidateEmail = "demo.candidate@talentacquisition.local",
                CurrentStep = 4,
                Status = "AiEvaluated",
                ResumeText = "Senior software engineer with 6 years of experience building scalable enterprise applications using C#, .NET Core, React, TypeScript, and SQL Server. Led migration to cloud and optimized microservices.",
                AiScore = 88,
                AiFeedback = "Strong match for .NET and React requirements. Excellent enterprise architecture background.",
                History = new()
                {
                    new HistoryItem { Step = 1, Stage = "Job opening posted", Actor = "System", Title = "Job opening posted", Timestamp = threeDaysAgo },
                    new HistoryItem { Step = 2, Stage = "Applied", Actor = "Alex Candidate", Title = "Applied & registered", Timestamp = twoDaysAgo },
                    new HistoryItem { Step = 3, Stage = "Resume uploaded", Actor = "Alex Candidate", Title = "CV Uploaded", Timestamp = twoDaysAgo },
                    new HistoryItem { Step = 4, Stage = "AI evaluation", Actor = "System", Title = "AI Resume Evaluation Completed (Score: 88)", Timestamp = twoDaysAgo }
                },
                CreatedAt = twoDaysAgo
            });
        }

        if (!await db.LearningModules.AnyAsync())
        {
            var defaultDueDate = DateTime.UtcNow.AddDays(30).ToString("yyyy-MM-dd");
            db.LearningModules.AddRange(
                new LearningModuleEntity
                {
                    Id = "m1",
                    Title = "Company Culture & Values",
                    Description = "Understand our mission, core values, and remote-first collaboration culture.",
                    Duration = "30 mins",
                    DueDate = defaultDueDate,
                    AssignedRoles = new() { "Candidate", "HR", "TalentAcquisition", "HiringDepartment", "Management" },
                    Completed = false
                },
                new LearningModuleEntity
                {
                    Id = "m2",
                    Title = "Engineering Best Practices & Security",
                    Description = "Review our secure coding standards, CI/CD pipelines, and git workflow.",
                    Duration = "45 mins",
                    DueDate = defaultDueDate,
                    AssignedRoles = new() { "Candidate", "HiringDepartment", "HR" },
                    Completed = false
                },
                new LearningModuleEntity
                {
                    Id = "m3",
                    Title = "Security Awareness & Compliance",
                    Description = "Mandatory data privacy, SOC2 compliance, and cybersecurity training.",
                    Duration = "30 mins",
                    DueDate = defaultDueDate,
                    AssignedRoles = new() { "Candidate", "HR", "TalentAcquisition", "HiringDepartment", "Management" },
                    Completed = false
                }
            );
        }

        await db.SaveChangesAsync();
    }

    private static async Task EnsureSqliteColumnsAsync(
        AppDbContext db,
        string tableName,
        Dictionary<string, string> requiredColumns)
    {
        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != System.Data.ConnectionState.Open;
        if (shouldClose) await conn.OpenAsync();
        try
        {
            var existing = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            await using (var cmd = conn.CreateCommand())
            {
                cmd.CommandText = $"PRAGMA table_info({tableName});";
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    if (!reader.IsDBNull(1))
                    {
                        existing.Add(reader.GetString(1));
                    }
                }
            }

            foreach (var kvp in requiredColumns)
            {
                if (!existing.Contains(kvp.Key))
                {
                    await using var alterCmd = conn.CreateCommand();
                    alterCmd.CommandText = $"ALTER TABLE {tableName} ADD COLUMN {kvp.Key} {kvp.Value};";
                    await alterCmd.ExecuteNonQueryAsync();
                }
            }
        }
        finally
        {
            if (shouldClose) await conn.CloseAsync();
        }
    }

    public static async Task EnsureAiSchemaAsync(AppDbContext db)
    {
        if (db.Database.IsSqlServer())
        {
            await db.Database.ExecuteSqlRawAsync(@"
                IF COL_LENGTH('Users', 'AssignedPermissions') IS NULL
                    ALTER TABLE Users ADD AssignedPermissions nvarchar(max) NOT NULL DEFAULT '[]';
                IF OBJECT_ID('AiFeatureConfigs', 'U') IS NULL
                CREATE TABLE AiFeatureConfigs (
                    FeatureKey nvarchar(100) NOT NULL PRIMARY KEY,
                    DisplayName nvarchar(max) NOT NULL DEFAULT '',
                    Description nvarchar(max) NOT NULL DEFAULT '',
                    Enabled bit NOT NULL DEFAULT 1,
                    Provider nvarchar(100) NOT NULL DEFAULT 'Gemini',
                    CustomProviderName nvarchar(max) NOT NULL DEFAULT '',
                    Model nvarchar(200) NOT NULL DEFAULT 'gemini-2.5-flash',
                    ApiUrl nvarchar(max) NOT NULL DEFAULT '',
                    ApiKey nvarchar(max) NOT NULL DEFAULT '',
                    UseSharedKey bit NOT NULL DEFAULT 1,
                    FallbackToLocal bit NOT NULL DEFAULT 1,
                    InputCostPerMillion float NOT NULL DEFAULT 0,
                    OutputCostPerMillion float NOT NULL DEFAULT 0,
                    UpdatedAt nvarchar(100) NOT NULL DEFAULT '',
                    UpdatedBy nvarchar(200) NULL
                );
                IF OBJECT_ID('AiUsageLogs', 'U') IS NULL
                CREATE TABLE AiUsageLogs (
                    Id nvarchar(100) NOT NULL PRIMARY KEY,
                    FeatureKey nvarchar(100) NOT NULL DEFAULT '',
                    FeatureName nvarchar(200) NOT NULL DEFAULT '',
                    Provider nvarchar(100) NOT NULL DEFAULT '',
                    Model nvarchar(200) NOT NULL DEFAULT '',
                    EndpointUsed nvarchar(max) NOT NULL DEFAULT '',
                    UserId nvarchar(100) NULL,
                    UserName nvarchar(200) NULL,
                    UserRole nvarchar(100) NULL,
                    PromptTokens int NOT NULL DEFAULT 0,
                    CompletionTokens int NOT NULL DEFAULT 0,
                    TotalTokens int NOT NULL DEFAULT 0,
                    EstimatedCostUsd float NOT NULL DEFAULT 0,
                    LatencyMs bigint NOT NULL DEFAULT 0,
                    Status nvarchar(50) NOT NULL DEFAULT 'Success',
                    IsFallback bit NOT NULL DEFAULT 0,
                    Summary nvarchar(max) NULL,
                    ErrorMessage nvarchar(max) NULL,
                    CreatedAt nvarchar(100) NOT NULL DEFAULT ''
                );
                UPDATE AiFeatureConfigs
                SET Model = 'local-semantic-embeddings',
                    Description = 'Ranks published jobs for candidates and powers semantic vector search.'
                WHERE Provider = 'Local' AND Model = 'local-keyword-matcher';
            ");
        }
        else if (db.Database.IsSqlite())
        {
            await EnsureSqliteColumnsAsync(db, "Users", new Dictionary<string, string>
            {
                ["AssignedPermissions"] = "TEXT NOT NULL DEFAULT '[]'"
            });
            await db.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS AiFeatureConfigs (
                    FeatureKey TEXT NOT NULL PRIMARY KEY,
                    DisplayName TEXT NOT NULL DEFAULT '',
                    Description TEXT NOT NULL DEFAULT '',
                    Enabled INTEGER NOT NULL DEFAULT 1,
                    Provider TEXT NOT NULL DEFAULT 'Gemini',
                    CustomProviderName TEXT NOT NULL DEFAULT '',
                    Model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
                    ApiUrl TEXT NOT NULL DEFAULT '',
                    ApiKey TEXT NOT NULL DEFAULT '',
                    UseSharedKey INTEGER NOT NULL DEFAULT 1,
                    FallbackToLocal INTEGER NOT NULL DEFAULT 1,
                    InputCostPerMillion REAL NOT NULL DEFAULT 0,
                    OutputCostPerMillion REAL NOT NULL DEFAULT 0,
                    UpdatedAt TEXT NOT NULL DEFAULT '',
                    UpdatedBy TEXT NULL
                );
                CREATE TABLE IF NOT EXISTS AiUsageLogs (
                    Id TEXT NOT NULL PRIMARY KEY,
                    FeatureKey TEXT NOT NULL DEFAULT '',
                    FeatureName TEXT NOT NULL DEFAULT '',
                    Provider TEXT NOT NULL DEFAULT '',
                    Model TEXT NOT NULL DEFAULT '',
                    EndpointUsed TEXT NOT NULL DEFAULT '',
                    UserId TEXT NULL,
                    UserName TEXT NULL,
                    UserRole TEXT NULL,
                    PromptTokens INTEGER NOT NULL DEFAULT 0,
                    CompletionTokens INTEGER NOT NULL DEFAULT 0,
                    TotalTokens INTEGER NOT NULL DEFAULT 0,
                    EstimatedCostUsd REAL NOT NULL DEFAULT 0,
                    LatencyMs INTEGER NOT NULL DEFAULT 0,
                    Status TEXT NOT NULL DEFAULT 'Success',
                    IsFallback INTEGER NOT NULL DEFAULT 0,
                    Summary TEXT NULL,
                    ErrorMessage TEXT NULL,
                    CreatedAt TEXT NOT NULL DEFAULT ''
                );
                UPDATE AiFeatureConfigs
                SET Model = 'local-semantic-embeddings',
                    Description = 'Ranks published jobs for candidates and powers semantic vector search.'
                WHERE Provider = 'Local' AND Model = 'local-keyword-matcher';
            ");
        }
    }
}

using System.Text;
using Microsoft.EntityFrameworkCore;
using TalentAcquisition.Api.Data;
using TalentAcquisition.Api.Models;
using TalentAcquisition.Api.Services;
using Xunit;

namespace TalentAcquisition.Tests;

public class TalentAcquisitionTests
{
    private readonly AtsEvaluatorService _atsEvaluator = new();
    private readonly CvTextExtractorService _extractor = new();

    [Fact]
    public void AtsEvaluator_PassesMatchingResume()
    {
        var resume = "Senior Software Engineer with 6 years experience in C#, .NET, ASP.NET Core, React, TypeScript, and SQL Server. Led cloud migrations.";
        var jobSkills = new List<string> { "C#", ".NET", "ASP.NET Core", "React", "TypeScript", "SQL Server" };

        var result = _atsEvaluator.EvaluateResumeAgainstJob(
            resume,
            "Senior .NET & React Engineer",
            "5+ years with C#, .NET, ASP.NET Core, React, SQL Server",
            jobSkills,
            70,
            "Gemini"
        );

        Assert.True(result.Passed);
        Assert.Equal("AiPassed", result.Status);
        Assert.True(result.Score >= 70);
        Assert.Contains("C#", result.Breakdown.MatchedSkills, StringComparer.OrdinalIgnoreCase);
    }

    [Fact]
    public void AtsEvaluator_RejectsUnrelatedResume()
    {
        var resume = "Pastry chef with experience in baking bread, croissants, and wedding cakes. Kitchen inventory management.";
        var jobSkills = new List<string> { "C#", ".NET", "ASP.NET Core", "React", "TypeScript", "SQL Server" };

        var result = _atsEvaluator.EvaluateResumeAgainstJob(
            resume,
            "Senior .NET & React Engineer",
            "5+ years with C#, .NET, ASP.NET Core, React, SQL Server",
            jobSkills,
            70,
            "Gemini"
        );

        Assert.False(result.Passed);
        Assert.Equal("AiRejected", result.Status);
        Assert.True(result.Score < 70);
    }

    [Fact]
    public void FindQuizForJob_ReturnsQuizMatchingExplicitQuizId()
    {
        var job = new JobEntity { Id = "job-1", Title = "Engineer", QuizId = "quiz-1" };
        var quizzes = new List<QuizEntity>
        {
            new() { Id = "quiz-1", JobId = "job-1", Title = "Architecture Assessment" },
            new() { Id = "quiz-2", JobId = "job-2", Title = "Product Assessment" }
        };

        var found = _atsEvaluator.FindQuizForJob(job, quizzes);
        Assert.NotNull(found);
        Assert.Equal("quiz-1", found.Id);
    }

    [Fact]
    public void FindQuizForJob_ReturnsNullWhenJobHasNoQuizAssigned()
    {
        var job = new JobEntity { Id = "job-2", Title = "Product Manager", QuizId = null };
        var quizzes = new List<QuizEntity>
        {
            new() { Id = "quiz-1", JobId = "job-1", Title = "Architecture Assessment" }
        };

        var found = _atsEvaluator.FindQuizForJob(job, quizzes);
        Assert.Null(found);
    }

    [Fact]
    public void SuperAdminEmail_IsConstantAndProtected()
    {
        Assert.Equal("muhrizwan@gmail.com", DbSeeder.SuperAdminEmail);
    }

    [Fact]
    public void CvTextExtractor_ExtractsPlainTextBase64()
    {
        var rawText = "John Doe - Senior .NET Developer. C#, EF Core, SQL Server expertise.";
        var base64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(rawText));

        var extracted = _extractor.ExtractText("resume.txt", base64);
        Assert.Equal(rawText, extracted);
    }

    [Fact]
    public void BuildNotification_CreatesValidNotificationEntity()
    {
        var notif = _atsEvaluator.BuildNotification("user-1", "Welcome", "Application submitted", "success");

        Assert.NotNull(notif.Id);
        Assert.Equal("user-1", notif.UserId);
        Assert.Equal("Welcome", notif.Title);
        Assert.False(notif.Read);
    }

    [Fact]
    public async Task DbSeeder_CreatesSchemaAndSeedsDataInSqlite()
    {
        var dbPath = Path.Combine(Path.GetTempPath(), $"ta_test_{Guid.NewGuid():N}.db");
        try
        {
            var options = new Microsoft.EntityFrameworkCore.DbContextOptionsBuilder<AppDbContext>()
                .UseSqlite($"Data Source={dbPath}")
                .Options;
            var config = new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build();

            await using var db = new AppDbContext(options);
            await DbSeeder.SeedAsync(db, config);

            Assert.Equal(6, await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.CountAsync(db.Users));
            Assert.Equal(2, await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.CountAsync(db.Jobs));
            Assert.Single(await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(db.Applications));

            var modules = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ToListAsync(db.LearningModules);
            Assert.Equal(3, modules.Count);
            Assert.All(modules, m => Assert.NotEmpty(m.AssignedRoles));
            Assert.All(modules, m => Assert.False(string.IsNullOrWhiteSpace(m.DueDate)));
        }
        finally
        {
            if (File.Exists(dbPath))
            {
                File.Delete(dbPath);
            }
        }
    }

    [Fact]
    public void IsSameOfferCompensation_DetectsSameNumericAmountWithDifferentFormatting()
    {
        Assert.True(_atsEvaluator.IsSameOfferCompensation("$140,000 / yr", "140,000"));
        Assert.True(_atsEvaluator.IsSameOfferCompensation("PKR 140,000", "140000"));
        Assert.False(_atsEvaluator.IsSameOfferCompensation("$140,000 / yr", "$155,000 / yr"));
        Assert.False(_atsEvaluator.IsSameOfferCompensation("$140,000 / yr", "$140,000 / month"));
    }

    [Fact]
    public void BuildDynamicChatReply_RespondsInRomanUrduWithLiveData()
    {
        Assert.True(_atsEvaluator.IsRomanUrdu("Meri application ka status kya hai?"));
        Assert.False(_atsEvaluator.IsRomanUrdu("What is my application status?"));

        var jobs = new List<JobEntity>
        {
            new() { Id = "job-1", Title = "Senior .NET Engineer", Department = "Engineering", WorkMode = "Remote", Location = "Remote", Type = "Full-time", MinAiScore = 70, Status = "Published" }
        };
        var apps = new List<ApplicationEntity>
        {
            new() { Id = "app-1", JobId = "job-1", CandidateId = "6", CurrentStep = 5, Status = "QuizPassed", AiScore = 88, QuizScore = 95 }
        };
        var reply = _atsEvaluator.BuildDynamicChatReply(
            "Meri application ka status kya hai?",
            new UserEntity { Id = "6", Name = "Alex Candidate", Role = "Candidate" },
            apps,
            jobs,
            new List<QuizEntity>(),
            new List<LearningModuleEntity>(),
            "Gemini"
        );

        Assert.Contains("Senior .NET Engineer", reply);
        Assert.Contains("Step 5/13", reply);
        Assert.Contains("tafseel", reply, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void BuildNotification_StoresOptionalNavigationTargetFields()
    {
        var notif = _atsEvaluator.BuildNotification(
            "user-2",
            "Step 8: TA Interview Confirmed",
            "Confirmed attendance",
            "success",
            "applications",
            "interview",
            "app-42"
        );

        Assert.Equal("applications", notif.ActionTab);
        Assert.Equal("interview", notif.TargetType);
        Assert.Equal("app-42", notif.TargetId);
    }

    [Fact]
    public void ResolveInterviewRecipientIds_TargetsStageRoleSuperAdminAndInterviewer()
    {
        var users = new List<(string Id, string Role, string Name, bool IsBlocked)>
        {
            ("1", "SuperAdmin", "Mohammad Rizwan", false),
            ("2", "TalentAcquisition", "TA Manager", false),
            ("4", "HiringDepartment", "Lead Engineer", false),
            ("5", "HR", "HR Officer", false),
            ("6", "Candidate", "Alex Candidate", false),
            ("7", "Management", "Sara Director", false),
            ("8", "TalentAcquisition", "Blocked TA", true),
        };

        var taRecipients = _atsEvaluator.ResolveInterviewRecipientIds(users, isHiringStage: false, interviewerName: "Sara Director", excludeCandidateId: "6");
        Assert.Contains("1", taRecipients);
        Assert.Contains("2", taRecipients);
        Assert.Contains("7", taRecipients);
        Assert.DoesNotContain("4", taRecipients);
        Assert.DoesNotContain("6", taRecipients);
        Assert.DoesNotContain("8", taRecipients);

        var hiringRecipients = _atsEvaluator.ResolveInterviewRecipientIds(users, isHiringStage: true, interviewerName: "Lead Engineer", excludeCandidateId: "6");
        Assert.Contains("1", hiringRecipients);
        Assert.Contains("4", hiringRecipients);
        Assert.DoesNotContain("2", hiringRecipients);
        Assert.DoesNotContain("6", hiringRecipients);
    }

    [Fact]
    public void AiGateway_MasksKeysAndCalculatesCostAndValidatesUrls()
    {
        Assert.Equal("••••1234", AiGatewayService.MaskApiKey("sk-test-key-1234"));
        Assert.Equal("••••", AiGatewayService.MaskApiKey("abc"));
        Assert.Equal(string.Empty, AiGatewayService.MaskApiKey(""));

        var cost = AiGatewayService.CalculateCostUsd(1000, 500, 2.0, 4.0);
        Assert.Equal(0.004, cost);

        Assert.True(AiGatewayService.ValidateEndpointUrl("https://api.openai.com/v1/chat/completions", out _));
        Assert.False(AiGatewayService.ValidateEndpointUrl("http://127.0.0.1:8080/v1/chat/completions", out _));
        Assert.False(AiGatewayService.ValidateEndpointUrl("http://169.254.169.254/latest/meta-data/", out _));
        Assert.False(AiGatewayService.ValidateEndpointUrl("ftp://example.com/model", out _));
    }

    [Fact]
    public void AiGateway_BuildsThreeDistinctFeatureConfigs()
    {
        var defaults = AiGatewayService.BuildDefaultFeatureConfigs(null);
        Assert.Equal(3, defaults.Count);
        Assert.Contains(defaults, f => f.FeatureKey == AiGatewayService.FeatureChatbot);
        Assert.Contains(defaults, f => f.FeatureKey == AiGatewayService.FeatureAtsScoring);
        Assert.Contains(defaults, f => f.FeatureKey == AiGatewayService.FeatureJobMatching);
        Assert.DoesNotContain(defaults, f => f.FeatureKey == "interview_assist");
    }

    [Fact]
    public void GroqAndGeminiFreeModelsResolveExpectedEndpointsAndZeroDefaultCosts()
    {
        Assert.Equal("https://api.groq.com/openai/v1/chat/completions", AiGatewayService.GetDefaultEndpoint("Groq"));
        Assert.Equal(
            "https://api.groq.com/openai/v1/chat/completions",
            AiGatewayService.NormalizeChatEndpoint("Groq", "https://api.groq.com/openai/v1"));
        Assert.Equal(0, AiGatewayService.GetDefaultInputCost("qwen/qwen3-32b"));
        Assert.Equal(0, AiGatewayService.GetDefaultOutputCost("qwen/qwen3-32b"));
        Assert.Equal(0, AiGatewayService.GetDefaultInputCost("gemini-2.0-flash"));
        Assert.Equal(0, AiGatewayService.GetDefaultOutputCost("gemini-1.5-flash"));
    }

    [Fact]
    public void LocalVectorSearch_MatchesBySemanticContextRatherThanLiteralKeywords()
    {
        using var vectorService = new LocalVectorSearchService();
        Assert.True(vectorService.IsNeuralOnnxActive, $"Expected ONNX engine active, got: {vectorService.EngineName}");

        var jobQuery = "Cloud Infrastructure & Cybersecurity Architect. Requirements: Container orchestration with Kubernetes, automated CI/CD delivery, and perimeter defense.";
        var contextualResume = "Principal DevSecOps specialist who automated continuous integration pipelines, hardened production k8s clusters in containers, and implemented zero-trust network access.";
        var unrelatedResume = "Pastry chef specializing in French croissants, artisan sourdough bread, wedding cake decorating, and bakery kitchen inventory.";

        var contextualSim = vectorService.ComputeContextualSimilarity(jobQuery, contextualResume);
        var unrelatedSim = vectorService.ComputeContextualSimilarity(jobQuery, unrelatedResume);

        Assert.True(
            contextualSim > unrelatedSim + 0.12,
            $"Expected contextual sim ({contextualSim:F3}) >> unrelated sim ({unrelatedSim:F3})");

        var chunks = vectorService.BuildResumeChunkVectors(contextualResume);
        var k8sMatch = vectorService.EvaluateSkillMatch("Kubernetes", contextualResume.ToLowerInvariant(), chunks, 0.61);
        var pastryMatch = vectorService.EvaluateSkillMatch("Kubernetes", unrelatedResume.ToLowerInvariant(), vectorService.BuildResumeChunkVectors(unrelatedResume), 0.61);

        Assert.True(k8sMatch.IsMatched, $"Expected Kubernetes to match k8s containers contextually (sim={k8sMatch.Similarity:F3})");
        Assert.False(pastryMatch.IsMatched, $"Expected Kubernetes NOT to match pastry CV (sim={pastryMatch.Similarity:F3})");
        Assert.True(k8sMatch.Similarity > pastryMatch.Similarity + 0.10,
            $"Expected k8s semantic sim ({k8sMatch.Similarity:F3}) > pastry sim ({pastryMatch.Similarity:F3})");
    }

    [Fact]
    public void AtsEvaluator_PassesContextualResumeAndRejectsUnrelatedResume()
    {
        using var vectorService = new LocalVectorSearchService();
        var ats = new AtsEvaluatorService(vectorService);

        var synonymousCv = "Staff Software Architect with 8 years designing cloud microservices using ASP.NET server backends, Microsoft relational databases, modern TypeScript SPAs, and automated delivery pipelines.";
        var unrelatedCv = "Commercial airline pilot with 10 years flying Boeing 777 international routes, cabin safety inspections, and flight dispatch.";

        var synResult = ats.EvaluateResumeAgainstJob(
            synonymousCv,
            "Senior .NET & React Engineer",
            "5+ years building distributed enterprise platforms with C#, .NET Core, React, and SQL Server.",
            new[] { "C#", "ASP.NET Core", "SQL Server" },
            65,
            "Local");

        var unrelatedResult = ats.EvaluateResumeAgainstJob(
            unrelatedCv,
            "Senior .NET & React Engineer",
            "5+ years building distributed enterprise platforms with C#, .NET Core, React, and SQL Server.",
            new[] { "C#", "ASP.NET Core", "SQL Server" },
            65,
            "Local");

        Assert.True(synResult.Score > unrelatedResult.Score + 20,
            $"Expected synonymous CV score ({synResult.Score}) >> unrelated CV score ({unrelatedResult.Score})");
        Assert.True(synResult.Passed, $"Expected contextual CV to pass >=65 (actual {synResult.Score}: {synResult.Feedback})");
        Assert.False(unrelatedResult.Passed);
    }

    [Fact]
    public void DynamicChatReply_RoutesKeywordFreeQueriesBySemanticContext()
    {
        using var vectorService = new LocalVectorSearchService();
        var ats = new AtsEvaluatorService(vectorService);

        var jobs = new List<JobEntity>
        {
            new()
            {
                Id = "job-cloud",
                Title = "Senior .NET & React Engineer",
                Department = "Engineering",
                WorkMode = "Remote",
                Location = "Remote",
                Type = "Full-time",
                Description = "Cloud microservices, containers, ASP.NET Core, and TypeScript.",
                Requirements = "Distributed architecture and container orchestration.",
                Skills = new() { "C#", ".NET Core", "React" },
                MinAiScore = 70,
                Status = "Published"
            },
            new()
            {
                Id = "job-pm",
                Title = "Product Manager - AI Platform",
                Department = "Product",
                WorkMode = "Onsite",
                Location = "Karachi",
                Type = "Full-time",
                Description = "Lead agile roadmap for generative AI hiring workflows.",
                Requirements = "Product strategy, agile delivery, AI/ML products.",
                Skills = new() { "Product Management", "Agile" },
                MinAiScore = 65,
                Status = "Published"
            }
        };

        var videoReply = ats.BuildDynamicChatReply(
            "Where can I submit my recorded intro presentation?",
            null,
            new List<ApplicationEntity>(),
            jobs,
            new List<QuizEntity>(),
            new List<LearningModuleEntity>(),
            "Local");
        Assert.Contains("Step 6", videoReply);

        var jobSearchReply = ats.BuildDynamicChatReply(
            "agile roadmap for generative AI products",
            null,
            new List<ApplicationEntity>(),
            jobs,
            new List<QuizEntity>(),
            new List<LearningModuleEntity>(),
            "Local");
        var pmIndex = jobSearchReply.IndexOf("Product Manager - AI Platform", StringComparison.Ordinal);
        var netIndex = jobSearchReply.IndexOf("Senior .NET & React Engineer", StringComparison.Ordinal);
        Assert.True(pmIndex >= 0 && (netIndex < 0 || pmIndex < netIndex),
            $"Expected Product Manager job ranked first for semantic AI PM query. Reply:\n{jobSearchReply}");
    }
}

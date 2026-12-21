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
}

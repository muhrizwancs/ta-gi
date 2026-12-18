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
        }
        finally
        {
            if (File.Exists(dbPath))
            {
                File.Delete(dbPath);
            }
        }
    }
}

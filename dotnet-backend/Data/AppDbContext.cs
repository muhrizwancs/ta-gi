using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TalentAcquisition.Api.Models;

namespace TalentAcquisition.Api.Data;

public class AppDbContext : DbContext
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<AiConfigEntity> AiConfigs => Set<AiConfigEntity>();
    public DbSet<AiFeatureConfigEntity> AiFeatureConfigs => Set<AiFeatureConfigEntity>();
    public DbSet<AiUsageLogEntity> AiUsageLogs => Set<AiUsageLogEntity>();
    public DbSet<RoleEntity> Roles => Set<RoleEntity>();
    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<JobEntity> Jobs => Set<JobEntity>();
    public DbSet<QuizEntity> Quizzes => Set<QuizEntity>();
    public DbSet<ApplicationEntity> Applications => Set<ApplicationEntity>();
    public DbSet<LearningModuleEntity> LearningModules => Set<LearningModuleEntity>();
    public DbSet<NotificationEntity> Notifications => Set<NotificationEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<UserEntity>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<ApplicationEntity>()
            .HasIndex(a => a.JobId);
        modelBuilder.Entity<ApplicationEntity>()
            .HasIndex(a => a.CandidateId);
        modelBuilder.Entity<QuizEntity>()
            .HasIndex(q => q.JobId);
        modelBuilder.Entity<NotificationEntity>()
            .HasIndex(n => n.UserId);
        modelBuilder.Entity<AiUsageLogEntity>()
            .HasIndex(l => l.FeatureKey);

        ConfigureJsonProperty<RoleEntity, List<string>>(modelBuilder, r => r.Permissions, new());
        ConfigureJsonProperty<UserEntity, List<string>>(modelBuilder, u => u.AssignedPermissions, new());
        ConfigureJsonProperty<JobEntity, List<string>>(modelBuilder, j => j.Skills, new());
        ConfigureJsonProperty<QuizEntity, List<QuizQuestion>>(modelBuilder, q => q.Questions, new());
        ConfigureJsonProperty<LearningModuleEntity, List<string>>(modelBuilder, m => m.AssignedRoles, new());

        ConfigureNullableJsonProperty<ApplicationEntity, AtsBreakdown>(modelBuilder, a => a.AiBreakdown);
        ConfigureNullableJsonProperty<ApplicationEntity, VideoReviewInfo>(modelBuilder, a => a.VideoReview);
        ConfigureNullableJsonProperty<ApplicationEntity, InterviewDetails>(modelBuilder, a => a.TaInterview);
        ConfigureNullableJsonProperty<ApplicationEntity, InterviewDetails>(modelBuilder, a => a.HiringInterview);
        ConfigureNullableJsonProperty<ApplicationEntity, FinalApprovalInfo>(modelBuilder, a => a.FinalApproval);
        ConfigureNullableJsonProperty<ApplicationEntity, OfferLetter>(modelBuilder, a => a.OfferLetter);
        ConfigureNullableJsonProperty<ApplicationEntity, OfferNegotiationInfo>(modelBuilder, a => a.OfferNegotiation);

        ConfigureJsonProperty<ApplicationEntity, List<InternalNote>>(modelBuilder, a => a.InternalNotes, new());
        ConfigureJsonProperty<ApplicationEntity, List<HistoryItem>>(modelBuilder, a => a.History, new());
    }

    private void ConfigureJsonProperty<TEntity, TProp>(
        ModelBuilder modelBuilder,
        System.Linq.Expressions.Expression<Func<TEntity, TProp>> propertyExpression,
        TProp defaultValue) where TEntity : class
    {
        var converter = new ValueConverter<TProp, string>(
            v => JsonSerializer.Serialize(v, JsonOptions),
            v => string.IsNullOrWhiteSpace(v)
                ? defaultValue
                : JsonSerializer.Deserialize<TProp>(v, JsonOptions) ?? defaultValue
        );

        var comparer = new ValueComparer<TProp>(
            (l, r) => JsonSerializer.Serialize(l, JsonOptions) == JsonSerializer.Serialize(r, JsonOptions),
            v => JsonSerializer.Serialize(v, JsonOptions).GetHashCode(),
            v => JsonSerializer.Deserialize<TProp>(JsonSerializer.Serialize(v, JsonOptions), JsonOptions)!
        );

        var propBuilder = modelBuilder.Entity<TEntity>().Property(propertyExpression);
        propBuilder.HasConversion(converter);
        propBuilder.HasColumnType("nvarchar(max)");
        propBuilder.Metadata.SetValueComparer(comparer);
    }

    private void ConfigureNullableJsonProperty<TEntity, TProp>(
        ModelBuilder modelBuilder,
        System.Linq.Expressions.Expression<Func<TEntity, TProp?>> propertyExpression) where TEntity : class where TProp : class
    {
        var converter = new ValueConverter<TProp?, string?>(
            v => v == null ? null : JsonSerializer.Serialize(v, JsonOptions),
            v => string.IsNullOrWhiteSpace(v) ? null : JsonSerializer.Deserialize<TProp>(v, JsonOptions)
        );

        var comparer = new ValueComparer<TProp?>(
            (l, r) => JsonSerializer.Serialize(l, JsonOptions) == JsonSerializer.Serialize(r, JsonOptions),
            v => v == null ? 0 : JsonSerializer.Serialize(v, JsonOptions).GetHashCode(),
            v => v == null ? null : JsonSerializer.Deserialize<TProp>(JsonSerializer.Serialize(v, JsonOptions), JsonOptions)
        );

        var propBuilder = modelBuilder.Entity<TEntity>().Property(propertyExpression);
        propBuilder.HasConversion(converter);
        propBuilder.HasColumnType("nvarchar(max)");
        propBuilder.Metadata.SetValueComparer(comparer);
    }
}

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace FlickLite.Api.Data;

public class FlickDbContext(DbContextOptions<FlickDbContext> options) : DbContext(options)
{
    public DbSet<Merchant> Merchants => Set<Merchant>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<PaymentStatusHistory> StatusHistory => Set<PaymentStatusHistory>();
    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Everything is stored as UTC; make sure values read back are flagged as UTC so they serialise with a "Z".
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Merchant>(e =>
        {
            e.ToTable("merchants");
            e.HasKey(x => x.Id);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.SecretKeyHash).HasMaxLength(64).IsRequired();
            e.Property(x => x.DashboardTokenHash).HasMaxLength(64).IsRequired();
            e.HasIndex(x => x.SecretKeyHash).IsUnique();
            e.HasIndex(x => x.DashboardTokenHash).IsUnique();
        });

        b.Entity<Payment>(e =>
        {
            e.ToTable("payments");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasMaxLength(40);
            e.Property(x => x.Currency).HasMaxLength(3).IsRequired();
            e.Property(x => x.Reference).HasMaxLength(100).IsRequired();
            e.Property(x => x.CustomerEmail).HasMaxLength(254);
            e.Property(x => x.Description).HasMaxLength(500);
            e.Property(x => x.ProcessorRef).HasMaxLength(100);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20).IsRequired();
            e.Property(x => x.Version).IsConcurrencyToken();

            e.HasOne<Merchant>().WithMany().HasForeignKey(x => x.MerchantId).OnDelete(DeleteBehavior.Restrict);

            // Reference is unique per merchant.
            e.HasIndex(x => new { x.MerchantId, x.Reference }).IsUnique();
            // Supports the merchant list (filter by status, newest first).
            e.HasIndex(x => new { x.MerchantId, x.Status, x.CreatedAt });
        });

        b.Entity<PaymentStatusHistory>(e =>
        {
            e.ToTable("payment_status_history");
            e.HasKey(x => x.Id);
            e.Property(x => x.PaymentId).HasMaxLength(40).IsRequired();
            e.Property(x => x.FromStatus).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ToStatus).HasConversion<string>().HasMaxLength(20).IsRequired();
            e.Property(x => x.Cause).HasMaxLength(300).IsRequired();
            e.HasOne<Payment>().WithMany(p => p.History).HasForeignKey(x => x.PaymentId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => x.PaymentId);
        });

        b.Entity<IdempotencyRecord>(e =>
        {
            e.ToTable("idempotency_records");
            e.HasKey(x => x.Id);
            e.Property(x => x.Scope).HasMaxLength(20).IsRequired();
            e.Property(x => x.Key).HasMaxLength(255).IsRequired();
            e.Property(x => x.RequestHash).HasMaxLength(64).IsRequired();
            e.Property(x => x.ResponseBody).IsRequired();
            e.HasIndex(x => new { x.MerchantId, x.Scope, x.Key }).IsUnique();
        });
    }
}

public sealed class UtcDateTimeConverter : ValueConverter<DateTime, DateTime>
{
    public UtcDateTimeConverter()
        : base(v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(), v => DateTime.SpecifyKind(v, DateTimeKind.Utc))
    {
    }
}

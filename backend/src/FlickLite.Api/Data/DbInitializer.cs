using FlickLite.Api.Security;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Api.Data;

/// <summary>
/// Development/test data. The credentials below are TEST VALUES ONLY: they exist so the README can list
/// keys a reviewer can use. They are not real secrets. Only their SHA-256 hashes are stored in the database.
/// </summary>
public static class DevSeed
{
    public const string MerchantAName = "Mama Put Kitchen";
    public const string MerchantASecretKey = "sk_test_Qm4Zr8LxT2vN7pYc9KdWb5HaJ3Fe6UsG";
    public const string MerchantADashboardToken = "dash_test_aT7Lk2Pq9XvB4mZc8RnY5dWe3HsJ6UfG";

    public const string MerchantBName = "Lagos Gadgets Ltd";
    public const string MerchantBSecretKey = "sk_test_Hn6Bw3VdR9yKq2MtXc5LpZ8aEj4FuSgT";
    public const string MerchantBDashboardToken = "dash_test_Zc9Rm4KtW7bXq2NvLd5YpHe8AjS3UfGg";
}

public static class DbInitializer
{
    /// <summary>Applies EF migrations (or creates the schema if no migrations have been generated yet).</summary>
    public static async Task EnsureSchemaAsync(FlickDbContext db, CancellationToken ct = default)
    {
        if (db.Database.GetMigrations().Any())
        {
            await db.Database.MigrateAsync(ct);
        }
        else
        {
            await db.Database.EnsureCreatedAsync(ct);
        }
    }

    /// <summary>Seeds the two test merchants if they do not exist. Logs the plaintext test keys once, at creation.</summary>
    public static async Task SeedAsync(FlickDbContext db, ILogger? logger = null, CancellationToken ct = default)
    {
        await SeedMerchantAsync(db, logger, DevSeed.MerchantAName, DevSeed.MerchantASecretKey, DevSeed.MerchantADashboardToken, ct);
        await SeedMerchantAsync(db, logger, DevSeed.MerchantBName, DevSeed.MerchantBSecretKey, DevSeed.MerchantBDashboardToken, ct);
    }

    private static async Task SeedMerchantAsync(
        FlickDbContext db, ILogger? logger, string name, string secretKey, string dashboardToken, CancellationToken ct)
    {
        if (await db.Merchants.AnyAsync(m => m.Name == name, ct))
        {
            return;
        }

        db.Merchants.Add(new Merchant
        {
            Id = Guid.NewGuid(),
            Name = name,
            SecretKeyHash = Hashing.Sha256Hex(secretKey),
            DashboardTokenHash = Hashing.Sha256Hex(dashboardToken),
        });
        await db.SaveChangesAsync(ct);

        logger?.LogInformation(
            "Seeded merchant {Name} (TEST CREDENTIALS, shown once). Secret key: {SecretKey}  Dashboard token: {DashboardToken}",
            name, secretKey, dashboardToken);
    }
}

using FlickLite.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace FlickLite.Tests;

/// <summary>
/// Boots the real ASP.NET Core pipeline (routing, middleware, JSON, problem details) in-process.
/// Only the database provider differs from production: an in-memory SQLite database instead of MySQL.
/// </summary>
public class FlickFactory : WebApplicationFactory<Program>
{
    /// <summary>Test-only processor secret. Not a real secret.</summary>
    public const string ProcessorSecret = "whsec_test_integration_only";

    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Processor:Secret", ProcessorSecret);
        builder.ConfigureServices(services =>
        {
            _connection.Open();
            services.AddDbContext<FlickDbContext>(options => options.UseSqlite(_connection));
        });
    }

    protected override IHost CreateHost(IHostBuilder builder)
    {
        var host = base.CreateHost(builder);

        using var scope = host.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<FlickDbContext>();
        DbInitializer.EnsureSchemaAsync(db).GetAwaiter().GetResult();
        DbInitializer.SeedAsync(db).GetAwaiter().GetResult();

        return host;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
        }
    }
}

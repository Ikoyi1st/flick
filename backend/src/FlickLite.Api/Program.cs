using System.Text.Json;
using System.Text.Json.Serialization;
using FlickLite.Api.Data;
using FlickLite.Api.Endpoints;
using FlickLite.Api.Security;
using FlickLite.Api.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// JSON on the wire is snake_case with snake_case string enums, as described in openapi.yaml.
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower));
});

// RFC 7807 problem details for exceptions and for bare 4xx/5xx responses.
builder.Services.AddProblemDetails();

// Integration tests register their own (SQLite) DbContext in the "Testing" environment.
if (!builder.Environment.IsEnvironment("Testing"))
{
    var connectionString = builder.Configuration.GetConnectionString("Default")
        ?? throw new InvalidOperationException("ConnectionStrings:Default is not configured.");
    builder.Services.AddDbContext<FlickDbContext>(options =>
        options.UseMySql(connectionString, new MySqlServerVersion(new Version(8, 0, 36))));
}

builder.Services.AddScoped<PaymentService>();
builder.Services.AddScoped<CallbackProcessor>();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

// Bearer authentication runs before model binding, so unauthenticated requests are always 401.
app.UseWhen(
    ctx => ctx.Request.Path.StartsWithSegments("/v1/payments"),
    branch => branch.UseMiddleware<ApiAuthMiddleware>(CredentialKind.SecretKey));
app.UseWhen(
    ctx => ctx.Request.Path.StartsWithSegments("/v1/merchant") || ctx.Request.Path.StartsWithSegments("/v1/dev"),
    branch => branch.UseMiddleware<ApiAuthMiddleware>(CredentialKind.DashboardToken));

app.MapPublicApi();
app.MapProcessorApi();
app.MapMerchantApi();

if (app.Environment.IsDevelopment())
{
    app.MapDevApi();

    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<FlickDbContext>();
    await DbInitializer.EnsureSchemaAsync(db);
    await DbInitializer.SeedAsync(db, app.Logger);
}

app.Run();

// Exposed for WebApplicationFactory<Program> in the integration tests.
public partial class Program;

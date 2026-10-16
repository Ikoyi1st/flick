using FlickLite.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Api.Security;

public enum CredentialKind
{
    SecretKey,
    DashboardToken,
}

/// <summary>
/// Resolves the calling merchant from "Authorization: Bearer ..." and stores it on the request. Runs as middleware
/// (before model binding) so an unauthenticated request always gets 401, whatever its body looks like.
/// </summary>
public sealed class ApiAuthMiddleware(RequestDelegate next, CredentialKind kind)
{
    public const string ItemKey = "flick.merchant";

    public async Task InvokeAsync(HttpContext http, FlickDbContext db)
    {
        var header = http.Request.Headers.Authorization.ToString();
        const string prefix = "Bearer ";

        if (!header.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) || header.Length == prefix.Length)
        {
            await Problems.Unauthorized("Missing or malformed Authorization header. Expected 'Bearer <credential>'.").ExecuteAsync(http);
            return;
        }

        var token = header[prefix.Length..].Trim();
        var hash = Hashing.Sha256Hex(token);

        var merchant = kind == CredentialKind.SecretKey
            ? await db.Merchants.AsNoTracking().FirstOrDefaultAsync(m => m.SecretKeyHash == hash, http.RequestAborted)
            : await db.Merchants.AsNoTracking().FirstOrDefaultAsync(m => m.DashboardTokenHash == hash, http.RequestAborted);

        if (merchant is null)
        {
            await Problems.Unauthorized("Invalid credentials.").ExecuteAsync(http);
            return;
        }

        http.Items[ItemKey] = merchant;
        await next(http);
    }
}

public static class HttpContextMerchantExtensions
{
    /// <summary>The authenticated merchant. Only valid on endpoints behind <see cref="ApiAuthMiddleware"/>.</summary>
    public static Merchant GetMerchant(this HttpContext http) =>
        (Merchant)(http.Items[ApiAuthMiddleware.ItemKey]
                   ?? throw new InvalidOperationException("No authenticated merchant on this request."));
}

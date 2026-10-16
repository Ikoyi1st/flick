using FlickLite.Api.Contracts;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using FlickLite.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Api.Endpoints;

/// <summary>The dashboard's API, authenticated with a dashboard token. Every query is scoped to the caller.</summary>
public static class MerchantEndpoints
{
    private const int DefaultPageSize = 20;
    private const int MaxPageSize = 100;

    public static void MapMerchantApi(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/v1/merchant").WithTags("Merchant API");

        group.MapGet("/payments", async (
            HttpContext http,
            FlickDbContext db,
            string? status,
            int? page,
            [FromQuery(Name = "page_size")] int? pageSize,
            CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();

            PaymentStatus? statusFilter = null;
            if (!string.IsNullOrEmpty(status))
            {
                if (TryParseStatus(status, out var parsed)) statusFilter = parsed;
                else errors["status"] = ["status must be one of: pending, succeeded, failed, expired."];
            }

            var pageNumber = page ?? 1;
            var size = pageSize ?? DefaultPageSize;
            if (pageNumber < 1) errors["page"] = ["page must be 1 or greater."];
            if (size is < 1 or > MaxPageSize) errors["page_size"] = [$"page_size must be between 1 and {MaxPageSize}."];
            if (errors.Count > 0) return Problems.Validation(errors);

            var merchantId = http.GetMerchant().Id;

            // Scoped to the authenticated merchant: this is the tenant-isolation boundary.
            var query = db.Payments.AsNoTracking().Where(p => p.MerchantId == merchantId);
            if (statusFilter is { } s)
            {
                query = query.Where(p => p.Status == s);
            }

            var total = await query.LongCountAsync(ct);
            var items = await query
                .OrderByDescending(p => p.CreatedAt)
                .ThenByDescending(p => p.Id)
                .Skip((pageNumber - 1) * size)
                .Take(size)
                .ToListAsync(ct);

            return Results.Ok(new PaymentListDto(items.Select(p => p.ToDto()).ToList(), pageNumber, size, total));
        });

        group.MapGet("/payments/{id}", async (HttpContext http, string id, FlickDbContext db, CancellationToken ct) =>
        {
            var merchantId = http.GetMerchant().Id;

            // Another merchant's payment is indistinguishable from a missing one: 404, never 403.
            var payment = await db.Payments.AsNoTracking()
                .Include(p => p.History)
                .FirstOrDefaultAsync(p => p.MerchantId == merchantId && p.Id == id, ct);

            return payment is null
                ? Problems.NotFound($"Payment '{id}' was not found.")
                : Results.Ok(payment.ToDetailDto());
        });

        group.MapPost("/payments", async (
            HttpContext http,
            CreatePaymentRequest request,
            [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
            PaymentService payments,
            CancellationToken ct) =>
        {
            var outcome = await payments.CreateAsync(http.GetMerchant(), IdempotencyScopes.Merchant, idempotencyKey, request, ct);
            if (outcome.Replayed)
            {
                http.Response.Headers["Idempotent-Replayed"] = "true";
            }

            return outcome.Result;
        });
    }

    private static bool TryParseStatus(string value, out PaymentStatus status) =>
        Enum.TryParse(value, ignoreCase: true, out status) && Enum.IsDefined(status) && !int.TryParse(value, out _);
}

using FlickLite.Api.Contracts;
using FlickLite.Api.Data;
using FlickLite.Api.Security;
using FlickLite.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Api.Endpoints;

/// <summary>Server-to-server API, authenticated with a merchant secret key.</summary>
public static class PublicEndpoints
{
    public static void MapPublicApi(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/v1/payments").WithTags("Public API");

        group.MapPost("", async (
            HttpContext http,
            CreatePaymentRequest request,
            [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
            PaymentService payments,
            CancellationToken ct) =>
        {
            var outcome = await payments.CreateAsync(http.GetMerchant(), IdempotencyScopes.Public, idempotencyKey, request, ct);
            if (outcome.Replayed)
            {
                http.Response.Headers["Idempotent-Replayed"] = "true";
            }

            return outcome.Result;
        });

        group.MapGet("/{id}", async (HttpContext http, string id, FlickDbContext db, CancellationToken ct) =>
        {
            var merchant = http.GetMerchant();

            // The one deliberately unscoped payment lookup on the Public API: the brief requires 403 (not 404)
            // when the payment exists but belongs to someone else. See DECISIONS.md for why this is debatable.
            var payment = await db.Payments.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct);
            if (payment is null)
            {
                return Problems.NotFound($"Payment '{id}' was not found.");
            }

            if (payment.MerchantId != merchant.Id)
            {
                return Problems.Forbidden("This payment belongs to another merchant.");
            }

            return Results.Ok(payment.ToDto());
        });
    }
}

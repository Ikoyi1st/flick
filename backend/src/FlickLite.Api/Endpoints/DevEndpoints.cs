using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FlickLite.Api.Contracts;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using FlickLite.Api.Services;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FlickLite.Api.Endpoints;

/// <summary>
/// Development-only processor simulator: builds a callback for one of the caller's own payments, signs it with the
/// configured processor secret and feeds it through exactly the same code path as a real callback.
/// Only mapped when the environment is Development.
/// </summary>
public static class DevEndpoints
{
    public static void MapDevApi(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/dev/payments/{id}/simulate-callback", async (
            HttpContext http,
            string id,
            SimulateCallbackRequest request,
            FlickDbContext db,
            CallbackProcessor processor,
            IConfiguration config,
            IOptions<JsonOptions> json,
            CancellationToken ct) =>
        {
            if (request.Event is not (CallbackProcessor.SucceededEvent or CallbackProcessor.FailedEvent))
            {
                return Problems.Validation("event", "event must be 'charge.succeeded' or 'charge.failed'.");
            }

            var merchantId = http.GetMerchant().Id;
            var payment = await db.Payments.AsNoTracking().FirstOrDefaultAsync(p => p.MerchantId == merchantId && p.Id == id, ct);
            if (payment is null)
            {
                return Problems.NotFound($"Payment '{id}' was not found.");
            }

            var secret = config["Processor:Secret"] ?? throw new InvalidOperationException("Processor:Secret is not configured.");

            var body = JsonSerializer.SerializeToUtf8Bytes(new ProcessorCallbackRequest(
                payment.Id,
                request.Event,
                NairaAmount.FormatKobo(payment.Amount),
                "prc_sim_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant()),
                json.Value.SerializerOptions);

            return await processor.ProcessAsync(body, Hashing.HmacSha256Hex(secret, body), ct);
        }).WithTags("Dev");
    }
}

using System.Text.Json;
using FlickLite.Api.Contracts;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FlickLite.Api.Services;

/// <summary>
/// Handles a result reported by the card processor.
/// Order matters: verify the signature over the raw bytes first, only then parse anything.
/// </summary>
public class CallbackProcessor(FlickDbContext db, IConfiguration config, IOptions<JsonOptions> json)
{
    public const string SucceededEvent = "charge.succeeded";
    public const string FailedEvent = "charge.failed";

    private readonly JsonSerializerOptions _json = json.Value.SerializerOptions;

    public async Task<IResult> ProcessAsync(byte[] rawBody, string? signature, CancellationToken ct)
    {
        var secret = config["Processor:Secret"];
        if (string.IsNullOrEmpty(secret))
        {
            // Fail closed: without a secret nothing can be authenticated.
            throw new InvalidOperationException("Processor:Secret is not configured.");
        }

        if (string.IsNullOrWhiteSpace(signature) || !Hashing.HexEquals(Hashing.HmacSha256Hex(secret, rawBody), signature.Trim()))
        {
            return Problems.Unauthorized("Missing or invalid X-Processor-Signature.");
        }

        ProcessorCallbackRequest? callback;
        try
        {
            callback = JsonSerializer.Deserialize<ProcessorCallbackRequest>(rawBody, _json);
        }
        catch (JsonException)
        {
            return Problems.Validation("body", "The request body is not valid JSON.");
        }

        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(callback?.PaymentId)) errors["payment_id"] = ["payment_id is required."];
        if (callback?.Event is not (SucceededEvent or FailedEvent)) errors["event"] = [$"event must be '{SucceededEvent}' or '{FailedEvent}'."];
        if (string.IsNullOrWhiteSpace(callback?.Amount)) errors["amount"] = ["amount is required."];
        if (string.IsNullOrWhiteSpace(callback?.ProcessorRef)) errors["processor_ref"] = ["processor_ref is required."];
        if (errors.Count > 0)
        {
            return Problems.Validation(errors);
        }

        // Intentionally not scoped to a merchant: the processor has no merchant context. The HMAC is the authentication.
        var payment = await db.Payments.Include(p => p.History).FirstOrDefaultAsync(p => p.Id == callback!.PaymentId, ct);
        if (payment is null)
        {
            return Problems.NotFound($"Payment '{callback!.PaymentId}' was not found.");
        }

        if (!NairaAmount.TryParseToKobo(callback!.Amount, out var callbackKobo))
        {
            return Problems.Validation("amount", "amount must be a naira decimal string such as \"5000.00\".");
        }

        if (callbackKobo != payment.Amount)
        {
            return Problems.Unprocessable(
                "Amount mismatch",
                $"Callback amount {callback.Amount} does not match the payment amount {NairaAmount.FormatKobo(payment.Amount)}.");
        }

        var target = callback.Event == SucceededEvent ? PaymentStatus.Succeeded : PaymentStatus.Failed;

        // A retried callback: already applied, change nothing.
        if (payment.Status == target)
        {
            return Ok(payment, duplicate: true);
        }

        if (!PaymentStateMachine.CanTransition(payment.Status, target))
        {
            return Problems.Conflict(
                "Invalid status transition",
                $"A payment that is {ToWire(payment.Status)} cannot become {ToWire(target)}.");
        }

        var now = DateTime.UtcNow;
        var from = payment.Status;
        payment.Status = target;
        payment.ProcessorRef = callback.ProcessorRef;
        payment.UpdatedAt = now;
        payment.Version++;
        db.StatusHistory.Add(new PaymentStatusHistory
        {
            Id = Guid.NewGuid(),
            PaymentId = payment.Id,
            FromStatus = from,
            ToStatus = target,
            Cause = $"processor callback {callback.Event} ({callback.ProcessorRef})",
            CreatedAt = now,
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Another request changed this payment between our read and write (e.g. a simultaneous duplicate
            // callback). Re-read the truth and answer accordingly.
            db.ChangeTracker.Clear();
            var current = await db.Payments.AsNoTracking().FirstAsync(p => p.Id == callback.PaymentId, ct);
            return current.Status == target
                ? Ok(current, duplicate: true)
                : Problems.Conflict("Invalid status transition", $"The payment is already {ToWire(current.Status)}.");
        }

        return Ok(payment, duplicate: false);
    }

    private static IResult Ok(Payment payment, bool duplicate) =>
        Results.Ok(new CallbackResultDto(payment.Id, payment.Status, duplicate));

    private static string ToWire(PaymentStatus status) => status.ToString().ToLowerInvariant();
}

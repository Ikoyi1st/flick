using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FlickLite.Api.Contracts;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FlickLite.Api.Services;

public static class IdempotencyScopes
{
    public const string Public = "public";
    public const string Merchant = "merchant";
}

public sealed record CreateOutcome(IResult Result, bool Replayed);

/// <summary>
/// Creates payments. Shared by the Public API and the Merchant API so fee, validation and idempotency
/// rules are identical.
/// </summary>
public class PaymentService(FlickDbContext db, IOptions<JsonOptions> json)
{
    private readonly JsonSerializerOptions _json = json.Value.SerializerOptions;

    public async Task<CreateOutcome> CreateAsync(
        Merchant merchant, string scope, string? idempotencyKey, CreatePaymentRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
        {
            return Fail(Problems.Validation("Idempotency-Key", "The Idempotency-Key header is required."));
        }

        if (idempotencyKey.Length > 255)
        {
            return Fail(Problems.Validation("Idempotency-Key", "The Idempotency-Key must be at most 255 characters."));
        }

        var errors = Validate(req);
        if (errors.Count > 0)
        {
            return Fail(Problems.Validation(errors));
        }

        var requestHash = HashRequest(req);

        var existing = await FindRecordAsync(merchant.Id, scope, idempotencyKey, ct);
        if (existing is not null)
        {
            return Replay(existing, requestHash);
        }

        // Friendly 409 for the common case; the unique index is the real guarantee (see the catch below).
       var referenceNowTaken = await db.Payments.AnyAsync(p => p.MerchantId == merchant.Id && p.Reference == req.Reference, ct);
            if (referenceNowTaken)
            {
                return Fail(ReferenceConflict(req.Reference!));
            }


        var now = DateTime.UtcNow;
        var fee = FeeCalculator.Calculate(req.Amount);
        var payment = new Payment
        {
            Id = NewPaymentId(),
            MerchantId = merchant.Id,
            Amount = req.Amount,
            Fee = fee,
            Net = req.Amount - fee,
            Currency = "NGN",
            Reference = req.Reference!,
            CustomerEmail = NullIfBlank(req.CustomerEmail),
            Description = NullIfBlank(req.Description),
            Status = PaymentStatus.Pending,
            CreatedAt = now,
            UpdatedAt = now,
            Version = 0,
        };
        payment.History.Add(new PaymentStatusHistory
        {
            Id = Guid.NewGuid(),
            FromStatus = null,
            ToStatus = PaymentStatus.Pending,
            Cause = "payment created",
            CreatedAt = now,
        });

        var body = JsonSerializer.Serialize(payment.ToDto(), _json);
        db.Payments.Add(payment);
        db.IdempotencyRecords.Add(new IdempotencyRecord
        {
            Id = Guid.NewGuid(),
            MerchantId = merchant.Id,
            Scope = scope,
            Key = idempotencyKey,
            RequestHash = requestHash,
            ResponseStatus = StatusCodes.Status201Created,
            ResponseBody = body,
            CreatedAt = now,
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Lost a race: a concurrent request committed first. Either it used the same idempotency key
            // (replay its response) or the same reference (conflict). The unique indexes guarantee one winner.
            db.ChangeTracker.Clear();
            var winner = await FindRecordAsync(merchant.Id, scope, idempotencyKey, ct);
            if (winner is not null)
            {
                return Replay(winner, requestHash);
            }

            return Fail(ReferenceConflict(req.Reference!));
        }

        return new CreateOutcome(Results.Text(body, "application/json", Encoding.UTF8, StatusCodes.Status201Created), false);
    }

    public static Dictionary<string, string[]> Validate(CreatePaymentRequest req)
    {
        var errors = new Dictionary<string, string[]>();

        if (req.Amount < NairaAmount.MinKobo || req.Amount > NairaAmount.MaxKobo)
        {
            errors["amount"] = [$"amount must be between {NairaAmount.MinKobo} and {NairaAmount.MaxKobo} kobo."];
        }

        if (req.Currency != "NGN")
        {
            errors["currency"] = ["currency must be NGN."];
        }

        if (string.IsNullOrWhiteSpace(req.Reference))
        {
            errors["reference"] = ["reference is required."];
        }
        else if (req.Reference.Length > 100)
        {
            errors["reference"] = ["reference must be at most 100 characters."];
        }

        if (!string.IsNullOrWhiteSpace(req.CustomerEmail) && !IsValidEmail(req.CustomerEmail))
        {
            errors["customer_email"] = ["customer_email is not a valid email address."];
        }

        if (req.Description is { Length: > 500 })
        {
            errors["description"] = ["description must be at most 500 characters."];
        }

        return errors;
    }

    private static bool IsValidEmail(string email) =>
        email.Length <= 254 && MailAddress.TryCreate(email, out var addr) && addr.Address == email;

    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

    private static string NewPaymentId() => "pay_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant();

    private static string HashRequest(CreatePaymentRequest r) =>
        Hashing.Sha256Hex(string.Join('\u001f', r.Amount, r.Currency, r.Reference, r.CustomerEmail ?? "", r.Description ?? ""));

    private Task<IdempotencyRecord?> FindRecordAsync(Guid merchantId, string scope, string key, CancellationToken ct) =>
        db.IdempotencyRecords.AsNoTracking()
            .FirstOrDefaultAsync(r => r.MerchantId == merchantId && r.Scope == scope && r.Key == key, ct);

    private static CreateOutcome Replay(IdempotencyRecord record, string requestHash)
    {
        if (record.RequestHash != requestHash)
        {
            return Fail(Problems.Unprocessable(
                "Idempotency key reuse",
                "This Idempotency-Key was already used with a different request body."));
        }

        return new CreateOutcome(
            Results.Text(record.ResponseBody, "application/json", Encoding.UTF8, record.ResponseStatus),
            Replayed: true);
    }

    private static IResult ReferenceConflict(string reference) =>
        Problems.Conflict("Duplicate reference", $"A payment with reference '{reference}' already exists.");

    private static CreateOutcome Fail(IResult result) => new(result, false);
}

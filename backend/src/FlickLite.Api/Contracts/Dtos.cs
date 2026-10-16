using FlickLite.Api.Data;
using FlickLite.Api.Domain;

namespace FlickLite.Api.Contracts;

// JSON is snake_case and enums are snake_case strings (configured in Program.cs), matching openapi.yaml.

public sealed record CreatePaymentRequest(
    long Amount, string? Currency, string? Reference, string? CustomerEmail, string? Description);

public sealed record PaymentDto(
    string Id,
    PaymentStatus Status,
    long Amount,
    long Fee,
    long Net,
    string Currency,
    string Reference,
    string? CustomerEmail,
    string? Description,
    DateTime CreatedAt);

public sealed record StatusHistoryDto(PaymentStatus? FromStatus, PaymentStatus ToStatus, string Cause, DateTime CreatedAt);

public sealed record PaymentDetailDto(
    string Id,
    PaymentStatus Status,
    long Amount,
    long Fee,
    long Net,
    string Currency,
    string Reference,
    string? CustomerEmail,
    string? Description,
    DateTime CreatedAt,
    string? ProcessorRef,
    IReadOnlyList<StatusHistoryDto> StatusHistory);

public sealed record PaymentListDto(IReadOnlyList<PaymentDto> Data, int Page, int PageSize, long Total);

public sealed record ProcessorCallbackRequest(string? PaymentId, string? Event, string? Amount, string? ProcessorRef);

public sealed record CallbackResultDto(string PaymentId, PaymentStatus Status, bool Duplicate);

public sealed record SimulateCallbackRequest(string? Event);

public static class PaymentMapping
{
    public static PaymentDto ToDto(this Payment p) => new(
        p.Id, p.Status, p.Amount, p.Fee, p.Net, p.Currency, p.Reference, p.CustomerEmail, p.Description, p.CreatedAt);

    public static PaymentDetailDto ToDetailDto(this Payment p) => new(
        p.Id, p.Status, p.Amount, p.Fee, p.Net, p.Currency, p.Reference, p.CustomerEmail, p.Description, p.CreatedAt,
        p.ProcessorRef,
        p.History
            .OrderBy(h => h.CreatedAt)
            .ThenBy(h => h.FromStatus is null ? 0 : 1)
            .Select(h => new StatusHistoryDto(h.FromStatus, h.ToStatus, h.Cause, h.CreatedAt))
            .ToList());
}

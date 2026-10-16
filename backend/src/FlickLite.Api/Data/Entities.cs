using FlickLite.Api.Domain;

namespace FlickLite.Api.Data;

public class Merchant
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";

    /// <summary>Lowercase hex SHA-256 of the secret key. The plaintext key is never stored.</summary>
    public string SecretKeyHash { get; set; } = "";

    /// <summary>Lowercase hex SHA-256 of the dashboard token.</summary>
    public string DashboardTokenHash { get; set; } = "";
}

public class Payment
{
    public string Id { get; set; } = "";
    public Guid MerchantId { get; set; }

    /// <summary>Kobo.</summary>
    public long Amount { get; set; }
    public long Fee { get; set; }
    public long Net { get; set; }

    public string Currency { get; set; } = "NGN";
    public string Reference { get; set; } = "";
    public string? CustomerEmail { get; set; }
    public string? Description { get; set; }

    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;
    public string? ProcessorRef { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    /// <summary>Optimistic concurrency token, incremented on every status change.</summary>
    public int Version { get; set; }

    public List<PaymentStatusHistory> History { get; set; } = [];
}

public class PaymentStatusHistory
{
    public Guid Id { get; set; }
    public string PaymentId { get; set; } = "";
    public PaymentStatus? FromStatus { get; set; }
    public PaymentStatus ToStatus { get; set; }
    public string Cause { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

public class IdempotencyRecord
{
    public Guid Id { get; set; }
    public Guid MerchantId { get; set; }

    /// <summary>"public" or "merchant": the same key may be used on both APIs independently.</summary>
    public string Scope { get; set; } = "";
    public string Key { get; set; } = "";

    /// <summary>SHA-256 of the canonical request, to detect key reuse with a different body.</summary>
    public string RequestHash { get; set; } = "";
    public int ResponseStatus { get; set; }
    public string ResponseBody { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

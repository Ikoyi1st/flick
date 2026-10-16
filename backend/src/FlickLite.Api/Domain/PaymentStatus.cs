namespace FlickLite.Api.Domain;

public enum PaymentStatus
{
    Pending,
    Succeeded,
    Failed,
    Expired,
}

/// <summary>
/// pending -> succeeded | failed | expired. Everything else is rejected.
/// </summary>
public static class PaymentStateMachine
{
    public static bool CanTransition(PaymentStatus from, PaymentStatus to) =>
        from == PaymentStatus.Pending && to != PaymentStatus.Pending;
}

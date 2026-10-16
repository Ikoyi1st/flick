using FlickLite.Api.Domain;

namespace FlickLite.Tests;

public class PaymentStateMachineTests
{
    [Theory]
    [InlineData(PaymentStatus.Succeeded)]
    [InlineData(PaymentStatus.Failed)]
    [InlineData(PaymentStatus.Expired)]
    public void Pending_can_move_to_any_terminal_status(PaymentStatus to)
    {
        Assert.True(PaymentStateMachine.CanTransition(PaymentStatus.Pending, to));
    }

    [Theory]
    [InlineData(PaymentStatus.Pending, PaymentStatus.Pending)]
    [InlineData(PaymentStatus.Succeeded, PaymentStatus.Pending)]
    [InlineData(PaymentStatus.Succeeded, PaymentStatus.Succeeded)]
    [InlineData(PaymentStatus.Succeeded, PaymentStatus.Failed)]
    [InlineData(PaymentStatus.Succeeded, PaymentStatus.Expired)]
    [InlineData(PaymentStatus.Failed, PaymentStatus.Pending)]
    [InlineData(PaymentStatus.Failed, PaymentStatus.Succeeded)]
    [InlineData(PaymentStatus.Failed, PaymentStatus.Failed)]
    [InlineData(PaymentStatus.Failed, PaymentStatus.Expired)]
    [InlineData(PaymentStatus.Expired, PaymentStatus.Pending)]
    [InlineData(PaymentStatus.Expired, PaymentStatus.Succeeded)]
    [InlineData(PaymentStatus.Expired, PaymentStatus.Failed)]
    [InlineData(PaymentStatus.Expired, PaymentStatus.Expired)]
    public void Every_other_transition_is_rejected(PaymentStatus from, PaymentStatus to)
    {
        Assert.False(PaymentStateMachine.CanTransition(from, to));
    }
}

public class NairaAmountTests
{
    [Theory]
    [InlineData("5000.00", 500_000)]
    [InlineData("5000", 500_000)]
    [InlineData("12.5", 1_250)]
    [InlineData("0.01", 1)]
    [InlineData("1.00", 100)]
    [InlineData("5000.000", 500_000)] // trailing zeros are still an exact number of kobo
    [InlineData("10000000.00", 1_000_000_000)]
    public void Parses_exact_naira_to_kobo(string naira, long expected)
    {
        Assert.True(NairaAmount.TryParseToKobo(naira, out var kobo));
        Assert.Equal(expected, kobo);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" 5000.00")]
    [InlineData("5,000.00")]
    [InlineData("-1.00")]
    [InlineData("5000.005")] // not a whole number of kobo
    [InlineData("1e3")]
    [InlineData("abc")]
    [InlineData("12.")]
    [InlineData(".5")]
    public void Rejects_anything_that_is_not_an_exact_naira_decimal(string? naira)
    {
        Assert.False(NairaAmount.TryParseToKobo(naira, out _));
    }

    [Theory]
    [InlineData(500_000, "5000.00")]
    [InlineData(1_250, "12.50")]
    [InlineData(1, "0.01")]
    [InlineData(100, "1.00")]
    public void Formats_kobo_as_naira_string(long kobo, string expected)
    {
        Assert.Equal(expected, NairaAmount.FormatKobo(kobo));
    }
}

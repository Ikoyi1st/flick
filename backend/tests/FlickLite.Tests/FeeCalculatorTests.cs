using FlickLite.Api.Domain;

namespace FlickLite.Tests;

public class FeeCalculatorTests
{
    // The five rows of the fee table in the brief; each one is its own test case.
    [Theory]
    [InlineData(10_000, 150)]        // 1.5% exactly
    [InlineData(100, 2)]             // 1.5 is a midpoint -> nearest even is 2
    [InlineData(300, 4)]             // 4.5 is a midpoint -> nearest even is 4, not 5
    [InlineData(166_700, 2_500)]     // 2500.5 -> even 2500
    [InlineData(20_000_000, 200_000)] // 300,000 is over the cap
    public void Fee_matches_the_brief(long amount, long expectedFee)
    {
        Assert.Equal(expectedFee, FeeCalculator.Calculate(amount));
    }

    [Theory]
    [InlineData(13_333_000, 199_995)]    // just under the cap: not capped
    [InlineData(13_333_333, 200_000)]    // 199999.995 rounds up to exactly the cap
    [InlineData(13_333_334, 200_000)]    // 200000.01 -> capped
    [InlineData(1_000_000_000, 200_000)] // max amount is capped
    public void Fee_is_capped_at_200_000_kobo(long amount, long expectedFee)
    {
        Assert.Equal(expectedFee, FeeCalculator.Calculate(amount));
    }

    [Theory]
    [InlineData(100)]
    [InlineData(101)]
    [InlineData(166_700)]
    [InlineData(500_000)]
    [InlineData(1_000_000_000)]
    public void Net_is_amount_minus_fee_and_never_negative(long amount)
    {
        var fee = FeeCalculator.Calculate(amount);
        Assert.InRange(amount - fee, 0, amount);
    }

    [Fact]
    public void Negative_amounts_are_rejected()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => FeeCalculator.Calculate(-1));
    }
}

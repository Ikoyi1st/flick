namespace FlickLite.Api.Domain;

/// <summary>
/// Flick's fee: 1.5% of the amount, capped at NGN 2,000 (200,000 kobo).
/// All arithmetic is done in <see cref="decimal"/> and rounded to whole kobo with banker's rounding.
/// </summary>
public static class FeeCalculator
{
    public const decimal Rate = 0.015m;
    public const long CapKobo = 200_000;

    public static long Calculate(long amountKobo)
    {
        if (amountKobo < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(amountKobo), "Amount cannot be negative.");
        }

        var raw = amountKobo * Rate; // long -> decimal is exact
        var rounded = Math.Round(raw, 0, MidpointRounding.ToEven);
        return (long)Math.Min(rounded, CapKobo);
    }
}

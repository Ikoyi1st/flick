using System.Globalization;
using System.Text.RegularExpressions;

namespace FlickLite.Api.Domain;

/// <summary>
/// Conversions between the processor's naira decimal strings ("5000.00") and integer kobo.
/// Only <see cref="decimal"/> and integer arithmetic is used; never floating point.
/// </summary>
public static partial class NairaAmount
{
    public const long MinKobo = 100;
    public const long MaxKobo = 1_000_000_000;

    [GeneratedRegex(@"\A\d{1,12}(\.\d{1,10})?\z")]
    private static partial Regex NairaPattern();

    /// <summary>
    /// Parses a naira decimal string to whole kobo. Fails when the string is not a plain non-negative
    /// decimal, or when it is not an exact number of kobo (e.g. "5000.005").
    /// </summary>
    public static bool TryParseToKobo(string? naira, out long kobo)
    {
        kobo = 0;
        if (string.IsNullOrEmpty(naira) || !NairaPattern().IsMatch(naira))
        {
            return false;
        }

        var value = decimal.Parse(naira, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture);
        var scaled = value * 100m;
        if (scaled != decimal.Truncate(scaled))
        {
            return false;
        }

        kobo = (long)scaled;
        return true;
    }

    /// <summary>Formats kobo as a naira decimal string with exactly two decimals, e.g. 500000 -> "5000.00".</summary>
    public static string FormatKobo(long kobo)
    {
        if (kobo < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(kobo));
        }

        return $"{kobo / 100}.{kobo % 100:D2}";
    }
}

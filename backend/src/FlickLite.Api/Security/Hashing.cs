using System.Security.Cryptography;
using System.Text;

namespace FlickLite.Api.Security;

public static class Hashing
{
    /// <summary>
    /// Lowercase hex SHA-256. Used for API credentials, which are long random strings (so a fast hash is
    /// appropriate: there is nothing to brute-force, unlike a human-chosen password).
    /// </summary>
    public static string Sha256Hex(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value))).ToLowerInvariant();

    public static string HmacSha256Hex(string secret, ReadOnlySpan<byte> body) =>
        Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), body)).ToLowerInvariant();

    /// <summary>Constant-time comparison of two hex strings (case-insensitive).</summary>
    public static bool HexEquals(string a, string b) =>
        CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(a.ToLowerInvariant()),
            Encoding.ASCII.GetBytes(b.ToLowerInvariant()));
}

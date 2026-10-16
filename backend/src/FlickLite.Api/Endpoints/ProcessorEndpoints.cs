using FlickLite.Api.Services;

namespace FlickLite.Api.Endpoints;

/// <summary>Called by the card processor. No bearer auth: the HMAC signature of the raw body is the authentication.</summary>
public static class ProcessorEndpoints
{
    public const string SignatureHeader = "X-Processor-Signature";

    public static void MapProcessorApi(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/processor/callbacks", async (HttpContext http, CallbackProcessor processor, CancellationToken ct) =>
        {
            // Read the raw bytes untouched: the signature covers exactly what was sent, not a re-serialisation.
            using var buffer = new MemoryStream();
            await http.Request.Body.CopyToAsync(buffer, ct);

            return await processor.ProcessAsync(buffer.ToArray(), http.Request.Headers[SignatureHeader].ToString(), ct);
        }).WithTags("Processor");
    }
}

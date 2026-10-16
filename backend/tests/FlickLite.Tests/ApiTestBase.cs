using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using Microsoft.Extensions.DependencyInjection;

namespace FlickLite.Tests;

public abstract class ApiTestBase(FlickFactory factory)
{
    protected FlickFactory Factory { get; } = factory;

    protected HttpClient Client { get; } = factory.CreateClient();

    protected static string NewReference() => "ref-" + Guid.NewGuid().ToString("N");

    protected async Task<HttpResponseMessage> SendAsync(
        HttpMethod method, string url, string? bearer = null, string? jsonBody = null, string? idempotencyKey = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (bearer is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        }

        if (idempotencyKey is not null)
        {
            request.Headers.Add("Idempotency-Key", idempotencyKey);
        }

        if (jsonBody is not null)
        {
            request.Content = new StringContent(jsonBody, Encoding.UTF8, "application/json");
        }

        return await Client.SendAsync(request);
    }

    protected static string PaymentJson(long amount = 500_000, string? reference = null, string currency = "NGN") =>
        JsonSerializer.Serialize(new
        {
            amount,
            currency,
            reference = reference ?? NewReference(),
            customer_email = "ada@example.com",
            description = "2 x jollof",
        });

    protected static async Task<JsonElement> JsonAsync(HttpResponseMessage response)
    {
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return doc.RootElement.Clone();
    }

    /// <summary>Creates a payment through the Public API and returns its id.</summary>
    protected async Task<string> CreatePublicPaymentAsync(string secretKey, long amount = 500_000, string? reference = null)
    {
        var response = await SendAsync(
            HttpMethod.Post, "/v1/payments", secretKey, PaymentJson(amount, reference), Guid.NewGuid().ToString());
        Assert.Equal(System.Net.HttpStatusCode.Created, response.StatusCode);
        return (await JsonAsync(response)).GetProperty("id").GetString()!;
    }

    protected static string CallbackJson(string paymentId, string eventName, long amountKobo, string processorRef = "prc_8812") =>
        JsonSerializer.Serialize(new
        {
            payment_id = paymentId,
            @event = eventName,
            amount = NairaAmount.FormatKobo(amountKobo),
            processor_ref = processorRef,
        });

    /// <summary>Posts a callback signed over its exact body bytes with the test processor secret.</summary>
    protected async Task<HttpResponseMessage> PostSignedCallbackAsync(string body)
    {
        var signature = Hashing.HmacSha256Hex(FlickFactory.ProcessorSecret, Encoding.UTF8.GetBytes(body));
        return await PostCallbackAsync(body, signature);
    }

    protected async Task<HttpResponseMessage> PostCallbackAsync(string body, string? signature)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/v1/processor/callbacks")
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };
        if (signature is not null)
        {
            request.Headers.Add("X-Processor-Signature", signature);
        }

        return await Client.SendAsync(request);
    }

    protected async Task<T> WithDbAsync<T>(Func<FlickDbContext, Task<T>> action)
    {
        using var scope = Factory.Services.CreateScope();
        return await action(scope.ServiceProvider.GetRequiredService<FlickDbContext>());
    }
}

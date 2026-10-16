using System.Net;
using System.Text;
using FlickLite.Api.Data;
using FlickLite.Api.Domain;
using FlickLite.Api.Security;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Tests;

public class CallbackTests(FlickFactory factory) : ApiTestBase(factory), IClassFixture<FlickFactory>
{
    private const string KeyA = DevSeed.MerchantASecretKey;

    private Task<PaymentStatus> StatusOfAsync(string paymentId) =>
        WithDbAsync(async db => (await db.Payments.AsNoTracking().FirstAsync(p => p.Id == paymentId)).Status);

    private Task<int> HistoryCountAsync(string paymentId) =>
        WithDbAsync(db => db.StatusHistory.CountAsync(h => h.PaymentId == paymentId));

    [Fact]
    public async Task Missing_signature_is_401_and_changes_nothing()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);

        var response = await PostCallbackAsync(CallbackJson(id, "charge.succeeded", 500_000), signature: null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(PaymentStatus.Pending, await StatusOfAsync(id));
    }

    [Fact]
    public async Task Wrong_signature_is_401_and_changes_nothing()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);
        var body = CallbackJson(id, "charge.succeeded", 500_000);
        var signedWithWrongSecret = Hashing.HmacSha256Hex("some_other_secret", Encoding.UTF8.GetBytes(body));

        var response = await PostCallbackAsync(body, signedWithWrongSecret);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(PaymentStatus.Pending, await StatusOfAsync(id));
    }

    [Fact]
    public async Task Body_changed_after_signing_is_401_and_changes_nothing()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);

        // The processor signed a *failed* callback...
        var signedBody = CallbackJson(id, "charge.failed", 500_000);
        var signature = Hashing.HmacSha256Hex(FlickFactory.ProcessorSecret, Encoding.UTF8.GetBytes(signedBody));

        // ...and an attacker flips it to "succeeded" in transit, keeping the old signature.
        var tamperedBody = CallbackJson(id, "charge.succeeded", 500_000);

        var response = await PostCallbackAsync(tamperedBody, signature);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(PaymentStatus.Pending, await StatusOfAsync(id));
    }

    [Fact]
    public async Task Whitespace_change_after_signing_is_also_401()
    {
        // The signature covers the raw bytes, not the parsed JSON.
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);
        var body = CallbackJson(id, "charge.succeeded", 500_000);
        var signature = Hashing.HmacSha256Hex(FlickFactory.ProcessorSecret, Encoding.UTF8.GetBytes(body));

        var response = await PostCallbackAsync(body + " ", signature);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Valid_success_callback_marks_the_payment_succeeded_and_records_history()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);

        var response = await PostSignedCallbackAsync(CallbackJson(id, "charge.succeeded", 500_000, "prc_8812"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await JsonAsync(response);
        Assert.Equal("succeeded", json.GetProperty("status").GetString());
        Assert.False(json.GetProperty("duplicate").GetBoolean());

        Assert.Equal(PaymentStatus.Succeeded, await StatusOfAsync(id));

        var detail = await JsonAsync(await SendAsync(HttpMethod.Get, $"/v1/merchant/payments/{id}", DevSeed.MerchantADashboardToken));
        var history = detail.GetProperty("status_history").EnumerateArray().ToList();
        Assert.Equal(2, history.Count);
        Assert.Equal("pending", history[0].GetProperty("to_status").GetString());
        Assert.Equal("pending", history[1].GetProperty("from_status").GetString());
        Assert.Equal("succeeded", history[1].GetProperty("to_status").GetString());
        Assert.Contains("charge.succeeded", history[1].GetProperty("cause").GetString());
        Assert.Contains("prc_8812", history[1].GetProperty("cause").GetString());
    }

    [Fact]
    public async Task Valid_failure_callback_marks_the_payment_failed()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 250_000);

        var response = await PostSignedCallbackAsync(CallbackJson(id, "charge.failed", 250_000));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(PaymentStatus.Failed, await StatusOfAsync(id));
    }

    [Fact]
    public async Task Duplicate_callback_is_accepted_and_changes_nothing()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);
        var body = CallbackJson(id, "charge.succeeded", 500_000);

        await PostSignedCallbackAsync(body);
        var historyAfterFirst = await HistoryCountAsync(id);
        var updatedAtAfterFirst = await WithDbAsync(async db => (await db.Payments.AsNoTracking().FirstAsync(p => p.Id == id)).UpdatedAt);

        var second = await PostSignedCallbackAsync(body);
        var third = await PostSignedCallbackAsync(body);

        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.True((await JsonAsync(second)).GetProperty("duplicate").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, third.StatusCode);
        Assert.Equal(PaymentStatus.Succeeded, await StatusOfAsync(id));
        Assert.Equal(historyAfterFirst, await HistoryCountAsync(id));
        Assert.Equal(
            updatedAtAfterFirst,
            await WithDbAsync(async db => (await db.Payments.AsNoTracking().FirstAsync(p => p.Id == id)).UpdatedAt));
    }

    [Theory]
    [InlineData(499_999)]   // 4999.99 - one kobo short
    [InlineData(500_001)]   // 5000.01 - one kobo over
    [InlineData(5_000)]     // 50.00 - the "I forgot naira is not kobo" mistake
    public async Task Amount_mismatch_is_rejected_and_the_payment_is_not_marked_successful(long wrongAmountKobo)
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);

        var response = await PostSignedCallbackAsync(CallbackJson(id, "charge.succeeded", wrongAmountKobo));

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(PaymentStatus.Pending, await StatusOfAsync(id));
        Assert.Equal(1, await HistoryCountAsync(id));
    }

    [Fact]
    public async Task Amount_that_is_not_a_naira_decimal_is_400()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);
        var body = $$"""{"payment_id":"{{id}}","event":"charge.succeeded","amount":"5,000.00","processor_ref":"prc_1"}""";

        var response = await PostSignedCallbackAsync(body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(PaymentStatus.Pending, await StatusOfAsync(id));
    }

    [Fact]
    public async Task Conflicting_callback_after_success_is_a_rejected_transition()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);
        await PostSignedCallbackAsync(CallbackJson(id, "charge.succeeded", 500_000));

        var response = await PostSignedCallbackAsync(CallbackJson(id, "charge.failed", 500_000));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(PaymentStatus.Succeeded, await StatusOfAsync(id));
        Assert.Equal(2, await HistoryCountAsync(id));
    }

    [Fact]
    public async Task Unknown_event_is_400()
    {
        var id = await CreatePublicPaymentAsync(KeyA, 500_000);

        var response = await PostSignedCallbackAsync(CallbackJson(id, "charge.refunded", 500_000));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Unknown_payment_is_404()
    {
        var response = await PostSignedCallbackAsync(CallbackJson("pay_doesnotexist", "charge.succeeded", 500_000));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Malformed_json_with_a_valid_signature_is_400()
    {
        var response = await PostSignedCallbackAsync("{not json");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}

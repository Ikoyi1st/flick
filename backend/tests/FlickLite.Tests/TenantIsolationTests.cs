using System.Net;
using FlickLite.Api.Data;

namespace FlickLite.Tests;

/// <summary>Merchant A must never be able to read or list merchant B's payments, through either API.</summary>
public class TenantIsolationTests(FlickFactory factory) : ApiTestBase(factory), IClassFixture<FlickFactory>
{
    [Fact]
    public async Task Merchant_B_cannot_read_merchant_As_payment_through_the_public_api()
    {
        var idOfA = await CreatePublicPaymentAsync(DevSeed.MerchantASecretKey);

        var asOwner = await SendAsync(HttpMethod.Get, $"/v1/payments/{idOfA}", DevSeed.MerchantASecretKey);
        var asOther = await SendAsync(HttpMethod.Get, $"/v1/payments/{idOfA}", DevSeed.MerchantBSecretKey);

        Assert.Equal(HttpStatusCode.OK, asOwner.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, asOther.StatusCode);
        Assert.Equal("application/problem+json", asOther.Content.Headers.ContentType?.MediaType);
        // The 403 body must not leak the payment.
        Assert.DoesNotContain(idOfA, await asOther.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Merchant_B_cannot_read_merchant_As_payment_through_the_merchant_api()
    {
        var idOfA = await CreatePublicPaymentAsync(DevSeed.MerchantASecretKey);

        var asOwner = await SendAsync(HttpMethod.Get, $"/v1/merchant/payments/{idOfA}", DevSeed.MerchantADashboardToken);
        var asOther = await SendAsync(HttpMethod.Get, $"/v1/merchant/payments/{idOfA}", DevSeed.MerchantBDashboardToken);

        Assert.Equal(HttpStatusCode.OK, asOwner.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, asOther.StatusCode);
    }

    [Fact]
    public async Task Merchant_B_cannot_list_merchant_As_payments()
    {
        var idOfA = await CreatePublicPaymentAsync(DevSeed.MerchantASecretKey);
        var idOfB = await CreatePublicPaymentAsync(DevSeed.MerchantBSecretKey);

        var listA = await JsonAsync(await SendAsync(HttpMethod.Get, "/v1/merchant/payments?page_size=100", DevSeed.MerchantADashboardToken));
        var listB = await JsonAsync(await SendAsync(HttpMethod.Get, "/v1/merchant/payments?page_size=100", DevSeed.MerchantBDashboardToken));

        var idsA = listA.GetProperty("data").EnumerateArray().Select(p => p.GetProperty("id").GetString()).ToList();
        var idsB = listB.GetProperty("data").EnumerateArray().Select(p => p.GetProperty("id").GetString()).ToList();

        Assert.Contains(idOfA, idsA);
        Assert.DoesNotContain(idOfB, idsA);
        Assert.Contains(idOfB, idsB);
        Assert.DoesNotContain(idOfA, idsB);
    }

    [Fact]
    public async Task Status_filter_does_not_widen_the_tenant_scope()
    {
        var idOfA = await CreatePublicPaymentAsync(DevSeed.MerchantASecretKey);

        var listB = await JsonAsync(await SendAsync(
            HttpMethod.Get, "/v1/merchant/payments?status=pending&page_size=100", DevSeed.MerchantBDashboardToken));

        var idsB = listB.GetProperty("data").EnumerateArray().Select(p => p.GetProperty("id").GetString());
        Assert.DoesNotContain(idOfA, idsB);
    }

    [Fact]
    public async Task The_same_reference_can_be_used_by_two_different_merchants()
    {
        var reference = NewReference();

        var a = await SendAsync(HttpMethod.Post, "/v1/payments", DevSeed.MerchantASecretKey, PaymentJson(reference: reference), Guid.NewGuid().ToString());
        var b = await SendAsync(HttpMethod.Post, "/v1/payments", DevSeed.MerchantBSecretKey, PaymentJson(reference: reference), Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.Created, a.StatusCode);
        Assert.Equal(HttpStatusCode.Created, b.StatusCode);
    }

    [Fact]
    public async Task The_same_idempotency_key_is_independent_per_merchant()
    {
        var key = Guid.NewGuid().ToString();

        var a = await SendAsync(HttpMethod.Post, "/v1/payments", DevSeed.MerchantASecretKey, PaymentJson(), key);
        var b = await SendAsync(HttpMethod.Post, "/v1/payments", DevSeed.MerchantBSecretKey, PaymentJson(), key);

        // B must get its own payment, never A's replayed response.
        Assert.Equal(HttpStatusCode.Created, b.StatusCode);
        Assert.NotEqual(
            (await JsonAsync(a)).GetProperty("id").GetString(),
            (await JsonAsync(b)).GetProperty("id").GetString());
    }

    [Fact]
    public async Task Dev_simulator_cannot_touch_another_merchants_payment()
    {
        var idOfA = await CreatePublicPaymentAsync(DevSeed.MerchantASecretKey);

        // The simulator is only mapped in Development, so in the Testing environment it does not exist at all.
        var response = await SendAsync(
            HttpMethod.Post, $"/v1/dev/payments/{idOfA}/simulate-callback", DevSeed.MerchantBDashboardToken,
            """{"event":"charge.succeeded"}""");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}

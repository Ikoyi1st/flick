using System.Net;
using FlickLite.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace FlickLite.Tests;

public class PaymentApiTests(FlickFactory factory) : ApiTestBase(factory), IClassFixture<FlickFactory>
{
    private const string KeyA = DevSeed.MerchantASecretKey;

    [Fact]
    public async Task Create_returns_201_with_fee_and_net_and_pending_status()
    {
        var response = await SendAsync(
            HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(amount: 166_700), Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var json = await JsonAsync(response);
        Assert.StartsWith("pay_", json.GetProperty("id").GetString());
        Assert.Equal("pending", json.GetProperty("status").GetString());
        Assert.Equal(166_700, json.GetProperty("amount").GetInt64());
        Assert.Equal(2_500, json.GetProperty("fee").GetInt64());
        Assert.Equal(164_200, json.GetProperty("net").GetInt64());
    }

    [Fact]
    public async Task Create_without_idempotency_key_is_400_problem_json()
    {
        var response = await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, PaymentJson());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData(99)]
    [InlineData(1_000_000_001)]
    public async Task Create_rejects_amounts_outside_the_allowed_range(long amount)
    {
        var response = await SendAsync(
            HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(amount), Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData(100)]
    [InlineData(1_000_000_000)]
    public async Task Create_accepts_the_boundary_amounts(long amount)
    {
        var response = await SendAsync(
            HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(amount), Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Create_rejects_a_fractional_amount()
    {
        var body = """{"amount": 100.5, "currency": "NGN", "reference": "frac-1"}""";
        var response = await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, body, Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Idempotent_replay_returns_the_original_response_and_creates_one_payment()
    {
        var reference = NewReference();
        var key = Guid.NewGuid().ToString();
        var body = PaymentJson(reference: reference);

        var first = await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, body, key);
        var second = await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, body, key);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        Assert.Equal(
            (await JsonAsync(first)).GetProperty("id").GetString(),
            (await JsonAsync(second)).GetProperty("id").GetString());
        Assert.False(first.Headers.Contains("Idempotent-Replayed"));
        Assert.True(second.Headers.Contains("Idempotent-Replayed"));

        var count = await WithDbAsync(db => db.Payments.CountAsync(p => p.Reference == reference));
        Assert.Equal(1, count);
    }

    [Fact]
    public async Task Reusing_a_key_with_a_different_body_is_422()
    {
        var key = Guid.NewGuid().ToString();
        await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(amount: 1_000), key);

        var response = await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(amount: 2_000), key);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
    }

    [Fact]
    public async Task Duplicate_reference_with_a_new_key_is_409()
    {
        var reference = NewReference();
        await SendAsync(HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(reference: reference), Guid.NewGuid().ToString());

        var response = await SendAsync(
            HttpMethod.Post, "/v1/payments", KeyA, PaymentJson(reference: reference), Guid.NewGuid().ToString());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Get_returns_the_payment_for_its_owner()
    {
        var id = await CreatePublicPaymentAsync(KeyA);

        var response = await SendAsync(HttpMethod.Get, $"/v1/payments/{id}", KeyA);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(id, (await JsonAsync(response)).GetProperty("id").GetString());
    }

    [Fact]
    public async Task Get_unknown_payment_is_404()
    {
        var response = await SendAsync(HttpMethod.Get, "/v1/payments/pay_doesnotexist", KeyA);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Merchant_create_applies_the_same_fee_and_idempotency_rules()
    {
        var key = Guid.NewGuid().ToString();
        var body = PaymentJson(amount: 300);

        var first = await SendAsync(HttpMethod.Post, "/v1/merchant/payments", DevSeed.MerchantADashboardToken, body, key);
        var second = await SendAsync(HttpMethod.Post, "/v1/merchant/payments", DevSeed.MerchantADashboardToken, body, key);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(4, (await JsonAsync(first)).GetProperty("fee").GetInt64()); // 4.5 -> 4 (banker's rounding)
        Assert.Equal(
            (await JsonAsync(first)).GetProperty("id").GetString(),
            (await JsonAsync(second)).GetProperty("id").GetString());
    }

    [Fact]
    public async Task Requests_without_valid_credentials_are_401()
    {
        var noHeader = await SendAsync(HttpMethod.Get, "/v1/payments/pay_x");
        var wrongKey = await SendAsync(HttpMethod.Get, "/v1/payments/pay_x", "sk_test_not_a_real_key");
        // A dashboard token is not a secret key, and vice versa.
        var tokenOnPublicApi = await SendAsync(HttpMethod.Get, "/v1/payments/pay_x", DevSeed.MerchantADashboardToken);
        var keyOnMerchantApi = await SendAsync(HttpMethod.Get, "/v1/merchant/payments", KeyA);
        var noHeaderMerchant = await SendAsync(HttpMethod.Get, "/v1/merchant/payments");

        Assert.All(
            new[] { noHeader, wrongKey, tokenOnPublicApi, keyOnMerchantApi, noHeaderMerchant },
            r => Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode));
        Assert.Equal("application/problem+json", noHeader.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Merchant_list_is_newest_first_paginated_and_filterable_by_status()
    {
        var token = DevSeed.MerchantBDashboardToken;
        var keyB = DevSeed.MerchantBSecretKey;

        var older = await CreatePublicPaymentAsync(keyB, 1_000);
        await Task.Delay(20);
        var middle = await CreatePublicPaymentAsync(keyB, 2_000);
        await Task.Delay(20);
        var newest = await CreatePublicPaymentAsync(keyB, 3_000);

        // Newest first, paginated.
        var page1 = await JsonAsync(await SendAsync(HttpMethod.Get, "/v1/merchant/payments?page=1&page_size=2", token));
        Assert.Equal(2, page1.GetProperty("data").GetArrayLength());
        Assert.Equal(newest, page1.GetProperty("data")[0].GetProperty("id").GetString());
        Assert.Equal(middle, page1.GetProperty("data")[1].GetProperty("id").GetString());
        Assert.True(page1.GetProperty("total").GetInt64() >= 3);

        var page2 = await JsonAsync(await SendAsync(HttpMethod.Get, "/v1/merchant/payments?page=2&page_size=2", token));
        Assert.Contains(page2.GetProperty("data").EnumerateArray(), p => p.GetProperty("id").GetString() == older);

        // Status filter.
        await PostSignedCallbackAsync(CallbackJson(older, "charge.succeeded", 1_000));
        var succeeded = await JsonAsync(await SendAsync(HttpMethod.Get, "/v1/merchant/payments?status=succeeded&page_size=100", token));
        var succeededIds = succeeded.GetProperty("data").EnumerateArray().Select(p => p.GetProperty("id").GetString()).ToList();
        Assert.Contains(older, succeededIds);
        Assert.DoesNotContain(newest, succeededIds);

        var bad = await SendAsync(HttpMethod.Get, "/v1/merchant/payments?status=bogus", token);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }
}

#!/usr/bin/env node
// Fires a correctly signed processor callback at a locally running Flick Lite API.
//
//   node scripts/simulate-callback.mjs <payment_id> <amount_kobo> [charge.succeeded|charge.failed] [processor_ref]
//
// The secret defaults to the dev-only test value in appsettings.Development.json (not a real secret).
// Override with PROCESSOR_SECRET and API_URL.
import { createHmac } from 'node:crypto';

const [paymentId, amountKobo, event = 'charge.succeeded', processorRef = `prc_${Date.now()}`] = process.argv.slice(2);

if (!paymentId || !/^\d+$/.test(amountKobo ?? '') || !['charge.succeeded', 'charge.failed'].includes(event)) {
  console.error('usage: node scripts/simulate-callback.mjs <payment_id> <amount_kobo> [charge.succeeded|charge.failed] [processor_ref]');
  process.exit(2);
}

const secret = process.env.PROCESSOR_SECRET ?? 'whsec_test_dev_only_not_a_real_secret';
const baseUrl = process.env.API_URL ?? 'http://localhost:5080';

// Kobo -> naira decimal string with integer math only (the processor sends e.g. "5000.00").
const kobo = BigInt(amountKobo);
const amount = `${kobo / 100n}.${String(kobo % 100n).padStart(2, '0')}`;

// Sign the exact bytes we send: the server verifies the raw body, not re-serialised JSON.
const body = JSON.stringify({ payment_id: paymentId, event, amount, processor_ref: processorRef });
const signature = createHmac('sha256', secret).update(body).digest('hex');

const response = await fetch(`${baseUrl}/v1/processor/callbacks`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Processor-Signature': signature },
  body,
});

console.log(`${response.status} ${response.statusText}`);
console.log(await response.text());
process.exit(response.ok ? 0 : 1);

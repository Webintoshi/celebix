import { CELEBIX_SERVICE } from '../lib/platform-checkout/celebix-service.mjs';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import * as server from '../lib/platform-checkout/server.ts';
import { TOSHI_LICENSE } from '../lib/platform-checkout/toshi-license.mjs';

const entryFile = new URL('../lib/platform-checkout/license-entry.ts', import.meta.url);
const localRequire = createRequire(entryFile);
const ts = localRequire('typescript');
const module = { exports: {} };
const compiled = ts.transpileModule(readFileSync(entryFile, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
new Function('require', 'module', 'exports', compiled)(
  path => path === './server' ? server : localRequire(path), module, module.exports,
);
const { createLicenseEntryHandler, createLicenseForm } = module.exports;
const id = '8fa9f2b4-3bd4-4ed2-84c5-311747e922d7';
const operationId = 'b77a7eb5-bd97-4d2f-879b-7b9131163396';
const key = Buffer.alloc(32, 9);
const now = new Date('2026-11-29T08:00:00.000Z');
const env = { CELEBIX_PLATFORM_COMMERCE_OWNER_ORIGIN: 'https://owner.saas-staging.celebix.net', CELEBIX_PLATFORM_COMMERCE_BRIDGE_KEY_B64URL: key.toString('base64url') };
const { kind, offerId, title, term, netCents, vatCents, totalCents, currency } = TOSHI_LICENSE;
const order = { id, kind, offerId, title, term, netCents, vatCents, totalCents, currency, storeId: null, storeName: 'Celebix', state: 'created', expiresAt: '2026-11-30T08:00:00.000Z' };
const hmac = value => createHmac('sha256', key).update(value);
const sha = value => createHash('sha256').update(value).digest('hex');

function post(form, headers = {}, suffix = '') {
  return new Request('https://celebix.net' + TOSHI_LICENSE.createPath + suffix, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://celebix.net', 'cf-connecting-ip': '203.0.113.11', ...headers },
    body: new URLSearchParams(form),
  });
}

test('public licence checkout only creates the fixed order through a signed bridge and scopes the guest cookie', async () => {
  const calls = [];
  const bridge = server.createCommerceBridge(env, { now: () => now, fetch: async (url, init) => {
    calls.push({ url, init });
    return Response.json({ status: 'created', order });
  } });
  const handler = createLicenseEntryHandler({ key, now: () => now, bridge });
  const form = createLicenseForm(key, now, operationId);
  const response = await handler(post(form));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://celebix.net/checkout/saas/' + id);
  assert.match(response.headers.get('cache-control'), /private.*no-store/);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  const cookie = response.headers.get('set-cookie');
  const session = hmac('toshi-license-session:v1:' + operationId).digest('base64url');
  assert.equal(cookie, server.checkoutCookie(id, session));
  assert.equal((await handler(post(form))).headers.get('set-cookie'), cookie);
  const { url, init } = calls[0];
  assert.equal(url, 'https://owner.saas-staging.celebix.net/api/internal/platform-commerce');
  const body = JSON.parse(init.body);
  assert.deepEqual(body, { action: 'license_create', payload: {
    operationId, sessionDigest: sha(session), ipDigest: hmac('toshi-license-ip:v1:203.0.113.11').digest('hex'),
  } });
  const timestamp = init.headers['x-celebix-commerce-timestamp'];
  assert.equal(init.headers['x-celebix-commerce-signature'], hmac(timestamp + '.' + init.body).digest('hex'));
});

test('guest entry rejects cross-origin, edited prices, injected identities and expired proofs before owner contact', async () => {
  let calls = 0;
  const handler = createLicenseEntryHandler({ key, now: () => now, bridge: { licenseCreate: async () => {
    calls++;
    return { status: 'created', order };
  } } });
  const form = createLicenseForm(key, now, operationId);
  const expired = createLicenseForm(key, new Date(now.getTime() - 3_600_001), operationId);
  for (const request of [
    post(form, { origin: 'https://example.test' }),
    post(form, { 'cf-connecting-ip': 'invalid' }),
    post(form, { 'x-store-id': id }),
    post(form, {}, '?amount=1'),
    post({ ...form, totalCents: '100' }),
    post({ ...form, storeId: id }),
    post({ ...form, proof: 'A'.repeat(64) }),
    post(expired),
  ]) {
    const failure = await handler(request);
    assert.equal(failure.headers.get('location'), 'https://celebix.net' + TOSHI_LICENSE.entryPath + '?error=invalid_form');
    assert.equal(failure.headers.get('set-cookie'), null);
  }
  assert.equal(calls, 0);
});

test('licence order parser rejects drift and retains verified settlement state', () => {
  assert.deepEqual(server.parsePublicOrder(order, id), order);
  assert.equal(server.parsePublicOrder({ ...order, state: 'approved' }, id).state, 'approved');
  for (const altered of [
    { storeId: id }, { storeName: 'Test' }, { offerId: 'toshi-test-1' }, { title: 'Farklı' },
    { term: 'once' }, { netCents: 100, vatCents: 20, totalCents: 120 }, { returnUrl: 'https://celebix.net/' },
  ]) assert.throws(() => server.parsePublicOrder({ ...order, ...altered }, id));
  assert.throws(() => server.parsePublicOrder({ ...order, kind: 'package' }, id));
});

test('owner rejection does not create a checkout cookie', async () => {
  const bridge = server.createCommerceBridge(env, { fetch: async () => Response.json({ status: 'rejected', code: 'rate_limited' }) });
  const handler = createLicenseEntryHandler({ key, now: () => now, bridge });
  const response = await handler(post(createLicenseForm(key, now, operationId)));
  assert.equal(response.headers.get('location'), 'https://celebix.net' + TOSHI_LICENSE.entryPath + '?error=rate_limited');
  assert.equal(response.headers.get('set-cookie'), null);
});


test('the Celebix service uses its own signed entry and rejects a substituted currency or price', async () => {
  const { kind, offerId, title, term, netCents, vatCents, totalCents, currency } = CELEBIX_SERVICE;
  const service = { ...order, kind, offerId, title, term, netCents, vatCents, totalCents, currency };
  const calls = [];
  const bridge = server.createCommerceBridge(env, { now: () => now, fetch: async (_url, init) => {
    calls.push(JSON.parse(init.body));
    return Response.json({ status:'created', order:service });
  } });
  const handle = createLicenseEntryHandler({ key, now: () => now, offer:CELEBIX_SERVICE,
    bridge:{ licenseCreate: input => bridge.serviceCreate(input) } });
  function servicePost(fields) {
    return new Request('https://celebix.net'+CELEBIX_SERVICE.createPath, {
      method:'POST', headers:{ 'content-type':'application/x-www-form-urlencoded', origin:'https://celebix.net',
        'cf-connecting-ip':'203.0.113.11' }, body:new URLSearchParams(fields),
    });
  }
  const invalid = await handle(servicePost(createLicenseForm(key, now, operationId)));
  assert.match(invalid.headers.get('location'), /error=invalid_form/);
  assert.equal(calls.length, 0);
  const ready = await handle(servicePost(createLicenseForm(key, now, operationId, CELEBIX_SERVICE)));
  assert.equal(ready.headers.get('location'), 'https://celebix.net/checkout/saas/'+id);
  assert.equal(calls[0].action, 'service_create');
  assert.equal(server.parsePublicOrder(service, id).totalCents, 508592);
  assert.throws(() => server.parsePublicOrder({ ...service, currency:'USD' }, id));
  assert.throws(() => server.parsePublicOrder({ ...service, netCents:833, vatCents:167, totalCents:1000 }, id));
});

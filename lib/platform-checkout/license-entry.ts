import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { checkoutCookie, formFields, parsePublicOrder, trustedClientIp, validRequest, type CommerceBridge } from './server';
import { TOSHI_LICENSE } from './toshi-license.mjs';
import { CELEBIX_SERVICE } from './celebix-service.mjs';

export type PublicCheckoutOffer = typeof TOSHI_LICENSE | typeof CELEBIX_SERVICE;

const ORIGIN = 'https://celebix.net';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FORM_LIFETIME = 3600;
const HEADERS = { 'cache-control': 'private, no-store, max-age=0', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow, noarchive', 'x-content-type-options': 'nosniff' };

function rejected(): never { throw Error('license_checkout_invalid'); }
function seconds(date: Date): number {
  if (!Number.isFinite(date.getTime())) rejected();
  return Math.floor(date.getTime() / 1000);
}
function mac(key: Buffer, value: string) { return createHmac('sha256', key).update(value); }
function formProof(key: Buffer, operationId: string, expires: string, scope: string): string {
  return mac(key, scope + '-form:v1:' + operationId + ':' + expires).digest('hex');
}

export function createLicenseForm(key: Buffer, now: Date, operationId: string, offer: PublicCheckoutOffer = TOSHI_LICENSE) {
  if (!Buffer.isBuffer(key) || key.length !== 32 || !UUID.test(operationId)) rejected();
  const expires = String(seconds(now) + FORM_LIFETIME);
  return Object.freeze({ operationId, expires, proof: formProof(key, operationId, expires, scopeFor(offer)) });
}

function redirect(path: string) {
  return new Response(null, { status: 303, headers: { ...HEADERS, location: ORIGIN + path } });
}
function scopeFor(offer: PublicCheckoutOffer) {
  return offer.kind === TOSHI_LICENSE.kind ? 'toshi-license' : 'celebix-service';
}
export function licenseEntryUnavailable(offer: PublicCheckoutOffer = TOSHI_LICENSE) {
  return redirect(offer.entryPath + '?error=unavailable');
}

export function createLicenseEntryHandler(deps: { key: Buffer; now(): Date; bridge: Pick<CommerceBridge, 'licenseCreate'>; offer?: PublicCheckoutOffer }) {
  if (!Buffer.isBuffer(deps.key) || deps.key.length !== 32) rejected();
  const key = Buffer.from(deps.key);
  const offer = deps.offer ?? TOSHI_LICENSE;
  const scope = scopeFor(offer);
  return async (request: Request): Promise<Response> => {
    let operationId: string, session: string, ipDigest: string;
    try {
      validRequest(request, offer.createPath);
      if (request.headers.get('origin') !== ORIGIN) rejected();
      const fields = await formFields(request, 2048);
      if (Object.keys(fields).length !== 3 || !['operationId', 'expires', 'proof'].every(name => Object.hasOwn(fields, name))) rejected();
      operationId = fields.operationId;
      const instant = seconds(deps.now());
      const expires = Number(fields.expires);
      if (!UUID.test(operationId) || !/^\d{10}$/.test(fields.expires) || expires <= instant || expires > instant + FORM_LIFETIME ||
        !/^[a-f0-9]{64}$/.test(fields.proof) ||
        !timingSafeEqual(Buffer.from(fields.proof, 'hex'), Buffer.from(formProof(key, operationId, fields.expires, scope), 'hex'))) rejected();
      session = mac(key, scope + '-session:v1:' + operationId).digest('base64url');
      ipDigest = mac(key, scope + '-ip:v1:' + trustedClientIp(request.headers)).digest('hex');
    } catch { return redirect(offer.entryPath + '?error=invalid_form'); }

    try {
      const result = await deps.bridge.licenseCreate({
        operationId,
        sessionDigest: createHash('sha256').update(session).digest('hex'),
        ipDigest,
      });
      if (result.status === 'rejected') {
        return redirect(offer.entryPath + (result.code === 'rate_limited' ? '?error=rate_limited' : '?error=invalid_form'));
      }
      const order = parsePublicOrder(result.order, result.order.id);
      if (order.kind !== offer.kind) rejected();
      const response = redirect('/checkout/saas/' + order.id);
      response.headers.set('set-cookie', checkoutCookie(order.id, session));
      return response;
    } catch { return licenseEntryUnavailable(offer); }
  };
}

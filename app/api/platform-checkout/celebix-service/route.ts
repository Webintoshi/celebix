import { createLicenseEntryHandler, licenseEntryUnavailable } from '@/lib/platform-checkout/license-entry';
import { bridgeKeyFromEnvironment, createCommerceBridge } from '@/lib/platform-checkout/server';
import { CELEBIX_SERVICE } from '@/lib/platform-checkout/celebix-service.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const bridge = createCommerceBridge(process.env);
    return await createLicenseEntryHandler({
      key: bridgeKeyFromEnvironment(process.env),
      bridge: { licenseCreate: input => bridge.serviceCreate(input) },
      offer: CELEBIX_SERVICE,
      now: () => new Date(),
    })(request);
  } catch { return licenseEntryUnavailable(CELEBIX_SERVICE); }
}

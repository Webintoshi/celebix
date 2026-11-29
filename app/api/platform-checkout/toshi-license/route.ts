import { createLicenseEntryHandler, licenseEntryUnavailable } from '@/lib/platform-checkout/license-entry';
import { bridgeKeyFromEnvironment, createCommerceBridge } from '@/lib/platform-checkout/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    return await createLicenseEntryHandler({
      key: bridgeKeyFromEnvironment(process.env),
      bridge: createCommerceBridge(process.env),
      now: () => new Date(),
    })(request);
  } catch { return licenseEntryUnavailable(); }
}

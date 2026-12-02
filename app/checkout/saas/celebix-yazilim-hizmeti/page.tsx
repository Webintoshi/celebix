import { PublicOfferEntry } from '@/components/platform-checkout/PublicOfferEntry';
import { CELEBIX_SERVICE } from '@/lib/platform-checkout/celebix-service.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function CelebixServiceEntryPage({ searchParams }: { searchParams?: { error?: string | string[] } }) {
  return <PublicOfferEntry offer={CELEBIX_SERVICE} description="Yazılım hizmeti"
    paymentNote="iyzico ile tek seferlik kart ödemesi." searchParams={searchParams} />;
}

import { PublicOfferEntry } from '@/components/platform-checkout/PublicOfferEntry';
import { TOSHI_LICENSE } from '@/lib/platform-checkout/toshi-license.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function ToshiLicenseEntryPage({ searchParams }: { searchParams?: { error?: string | string[] } }) {
  return <PublicOfferEntry offer={TOSHI_LICENSE} description="12 aylık web sitesi kullanım lisansı"
    paymentNote="Tek seferlik ödeme. Kartınıza uygun taksitler ve vade farkı dahil toplam tutar iyzico’da gösterilir."
    searchParams={searchParams} />;
}

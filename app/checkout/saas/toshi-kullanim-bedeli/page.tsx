import { randomUUID } from 'node:crypto';
import { ArrowRight } from 'lucide-react';
import { CheckoutFooter, CheckoutHeader } from '@/components/platform-checkout/CheckoutView';
import { createLicenseForm } from '@/lib/platform-checkout/license-entry';
import { bridgeKeyFromEnvironment } from '@/lib/platform-checkout/server';
import { TOSHI_LICENSE } from '@/lib/platform-checkout/toshi-license.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const errors = {
  invalid_form: 'Ödeme oturumu açılamadı. Yeniden deneyin.',
  rate_limited: 'Kısa süre içinde çok fazla deneme yapıldı. Lütfen biraz sonra yeniden deneyin.',
  unavailable: 'Ödeme hizmetine şu anda ulaşılamıyor. Lütfen biraz sonra yeniden deneyin.',
};

export default function ToshiLicenseEntryPage({ searchParams }: { searchParams?: { error?: string | string[] } }) {
  let form: ReturnType<typeof createLicenseForm> | undefined;
  try {
    form = createLicenseForm(bridgeKeyFromEnvironment(process.env), new Date(), randomUUID());
  } catch { /* Without the server key no usable checkout proof can be issued. */ }
  const error = searchParams?.error;
  const message = !form ? errors.unavailable : typeof error === 'string' && Object.hasOwn(errors, error) ? errors[error as keyof typeof errors] : undefined;
  const price = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: TOSHI_LICENSE.currency }).format(TOSHI_LICENSE.totalCents / 100);

  return <div className="min-h-screen bg-[#202225] px-4 py-6 text-[#282a2d] sm:py-12">
    <main className="mx-auto max-w-xl overflow-hidden rounded-2xl bg-white">
      <div className="border-b border-[#e4e5e2] bg-[#f5f5f2] px-6 py-5 sm:px-9"><CheckoutHeader /></div>
      <div className="p-6 sm:p-9">
        <div className="flex items-center gap-4">
          <img src={TOSHI_LICENSE.image} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-xl" />
          <div><h1 id="license-title" className="text-2xl font-medium tracking-tight">{TOSHI_LICENSE.title}</h1><p className="mt-1 text-xs leading-5 text-[#666c70]">12 aylık web sitesi kullanım lisansı</p></div>
        </div>
        <p className="mt-5 font-medium"><span className="text-2xl tabular-nums">{price}</span> <span className="text-xs text-[#666c70]">KDV dahil</span></p>
        <p className="mt-3 text-sm leading-6 text-[#666c70]">Tek seferlik ödeme. Kartınıza uygun taksitler ve vade farkı dahil toplam tutar iyzico’da gösterilir.</p>
        {message && <p role="alert" className="mt-4 rounded-lg border border-[#ebd8c8] bg-[#fff8f0] p-3 text-sm leading-6 text-[#88461c]">{message}</p>}
        {form && <form action={TOSHI_LICENSE.createPath} method="post" aria-labelledby="license-title" className="mt-6">
          <input type="hidden" name="operationId" value={form.operationId} />
          <input type="hidden" name="expires" value={form.expires} />
          <input type="hidden" name="proof" value={form.proof} />
          <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#282a2d] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#414448] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c64e00]">
            Ödeme bilgilerine geç <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>}
        <CheckoutFooter />
      </div>
    </main>
  </div>;
}

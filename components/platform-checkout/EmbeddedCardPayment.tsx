'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const STATUS_CHECK_INTERVAL_MS = 6_000;

export function EmbeddedCardPayment({ orderId, src }: { orderId: string; src: string }) {
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    const orderPath = `/checkout/saas/${orderId}`;
    let timer: number;

    async function checkStatus() {
      if (document.visibilityState === 'visible') {
        try {
          const response = await fetch(`${orderPath}/status`, { cache: 'no-store', signal: controller.signal });
          if (response.ok && (await response.json()).complete === true && !controller.signal.aborted) {
            router.replace(`${orderPath}/result`);
            return;
          }
        } catch { /* Keep the card form mounted while the confirmation service recovers. */ }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(checkStatus, STATUS_CHECK_INTERVAL_MS);
    }

    timer = window.setTimeout(checkStatus, STATUS_CHECK_INTERVAL_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [orderId, router]);

  return (
    <iframe
      src={src}
      title="iyzico güvenli kart ödeme formu"
      referrerPolicy="no-referrer"
      className="my-4 h-[680px] w-full rounded-lg border border-[#dedfdf] bg-white"
    />
  );
}

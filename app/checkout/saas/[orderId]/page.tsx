import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { CheckoutUnavailable, CheckoutView } from '@/components/platform-checkout/CheckoutView';
import { loadCheckoutOrder, readCheckoutSession } from '@/lib/platform-checkout/server';
import { checkoutBridge } from '@/lib/platform-checkout/runtime';
import { buyerFieldMessage } from '@/lib/platform-checkout/buyer-fields.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export default async function PlatformCheckoutPage({ params, searchParams }: { params: { orderId: string }; searchParams?: { error?: string | string[] } }) {
  try {
    const order = await loadCheckoutOrder(params.orderId, readCheckoutSession(headers().get('cookie')), checkoutBridge());
    return <CheckoutView order={order} attemptId={randomUUID()} expired={Date.parse(order.expiresAt) <= Date.now()} billingError={buyerFieldMessage(searchParams?.error)} />;
  } catch { return <CheckoutUnavailable orderId={params.orderId} />; }
}

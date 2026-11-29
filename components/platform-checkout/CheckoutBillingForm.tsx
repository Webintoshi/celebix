'use client';

import type { FormEvent, ReactNode } from 'react';
import { buyerFieldMessage, normalizeBuyerPhone, validBuyerIdentity } from '../../lib/platform-checkout/buyer-fields.mjs';

const constraints = [
  { name: 'gsmNumber', code: 'phone', valid: (value: string) => Boolean(normalizeBuyerPhone(value.trim())) },
  { name: 'identityNumber', code: 'identity', valid: validBuyerIdentity },
];

function validate(event: FormEvent<HTMLFormElement>) {
  for (const { name, code, valid } of constraints) {
    const input = event.currentTarget.elements.namedItem(name);
    if (!(input instanceof HTMLInputElement) || valid(input.value)) continue;
    event.preventDefault();
    input.setCustomValidity(buyerFieldMessage(code) ?? '');
    input.setAttribute('aria-invalid', 'true');
    input.reportValidity();
    return;
  }
}

export function CheckoutBillingForm({ action, children }: { action: string; children: ReactNode }) {
  return <form action={action} method="post" className="mt-6" onSubmit={validate} onInput={event => {
    const input = event.target;
    if (input instanceof HTMLInputElement && input.validity.customError) {
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
    }
  }}>{children}</form>;
}

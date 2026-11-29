const messages = Object.freeze({
  contact: 'E-posta adresinizi kontrol edin.',
  phone: 'Telefon numaranızı kontrol edin. Örneğin 0532 123 45 67 veya +90 532 123 45 67.',
  identity: '11 haneli T.C. kimlik numaranızı kontrol edin.',
  billing: 'Ad, soyad ve fatura adresi bilgilerinizi kontrol edin.',
  terms: 'Devam etmek için kullanım koşullarını kabul edin.',
  form: 'Ödeme bilgilerinizi kontrol edip yeniden gönderin.',
});

/** @param {unknown} code */
export function buyerFieldMessage(code) {
  return typeof code === 'string' && Object.hasOwn(messages, code) ? messages[/** @type {keyof typeof messages} */ (code)] : undefined;
}

/** @param {string} value */
export function normalizeBuyerPhone(value) {
  if (value.length > 32) return undefined;
  const number = value.replace(/[\p{Zs}().-]/gu, '');
  const international = number.startsWith('00') ? '+' + number.slice(2) : number;
  const local = /^(?:0|90)?([2-5]\d{9})$/.exec(international);
  const normalized = local ? '+90' + local[1] : international;
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : undefined;
}

/** @param {string} value */
export function validBuyerIdentity(value) {
  if (!/^[1-9]\d{10}$/.test(value)) return false;
  const n = Array.from(value).map(Number);
  return (((n[0] + n[2] + n[4] + n[6] + n[8]) * 7 - (n[1] + n[3] + n[5] + n[7])) % 10 + 10) % 10 === n[9] &&
    n.slice(0, 10).reduce((sum, digit) => sum + digit, 0) % 10 === n[10];
}

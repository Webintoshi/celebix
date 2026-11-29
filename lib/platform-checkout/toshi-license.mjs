export const TOSHI_LICENSE = Object.freeze({
  kind: 'toshi_license',
  offerId: 'toshi-annual-license',
  title: 'Toshi Kullanım Bedeli',
  image: '/payments/toshi-credit.svg',
  term: 'annual',
  netCents: 19203690,
  vatCents: 3840738,
  totalCents: 23044428,
  currency: 'TRY',
  entryPath: '/checkout/saas/toshi-kullanim-bedeli',
  createPath: '/api/platform-checkout/toshi-license',
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require=createRequire(import.meta.url);
const analytics=await import('../lib/platform-checkout/analytics.ts').catch(()=>({}));
const checkoutServer=await import('../lib/platform-checkout/server.ts');
const id='8fa9f2b4-3bd4-4ed2-84c5-311747e922d7';
const attemptId='b77a7eb5-bd97-4d2f-879b-7b9131163396';
const order={id,storeId:'e264235b-5c30-4b30-8c0d-2b229f336466',storeName:'Örnek mağaza',title:'Başlangıç',kind:'package',offerId:'00000000-0000-4000-8000-000000000008',term:'annual',netCents:2587000,vatCents:517400,totalCents:3104400,currency:'TRY',state:'created',expiresAt:'2026-10-27T08:00:00Z'};
function render(props,exportName='CheckoutView'){
 const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const load=path=>{
  const output=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const localRequire=createRequire(path),compiled={exports:{}};
  new Function('require','module','exports',output)(name=>{
   if (name==='@/lib/platform-checkout/server') return checkoutServer;
   if (name==='next/navigation') return {useRouter:()=>({refresh(){}})};
   if (['./CheckoutProductVisual','./CheckoutBillingForm','./EmbeddedCardPayment'].includes(name)) return load(new URL(name+'.tsx',path));
   return localRequire(name);
  },compiled,compiled.exports);
  return compiled.exports;
 };
 return renderToStaticMarkup(React.createElement(load(new URL('../components/platform-checkout/CheckoutView.tsx',import.meta.url))[exportName],props));
}
test('billing errors stay on the checkout screen and the phone field accepts mobile formatting',()=>{
 const html=render({order,attemptId,billingError:'E-posta adresinizi kontrol edin.'});
 assert.match(html,/<p[^>]*role="alert"[^>]*>E-posta adresinizi kontrol edin\.<\/p>/);
 const phone=html.match(/<input[^>]*name="gsmNumber"[^>]*>/)?.[0];
 assert.ok(phone?.includes('type="tel"'));
 assert.ok(phone?.includes('autoComplete="tel"'));
 assert.ok(!phone?.includes('pattern='));
});
test('premium checkout keeps one split shell with product summary before the compact billing form',()=>{
 const html=render({order,attemptId});
 assert.match(html,/<main(?=[^>]*data-checkout-shell="")[^>]*>/);
 assert.ok(html.indexOf('<aside')<html.indexOf('id="billing-heading"'));
 assert.ok(html.indexOf('data-checkout-product-visual')<html.indexOf('Hizmet bedeli'));
 assert.match(html,/<img(?=[^>]*src="\/payments\/plans\/celebix-starter-v1.webp")(?=[^>]*width="960")(?=[^>]*height="640")(?=[^>]*class="[^"]*object-contain)/);
 assert.ok(!html.includes('>01</span>'));assert.ok(!html.includes('>02</span>'));assert.ok(!html.includes('>03</span>'));
 for(const name of ['cardNumber','cardHolder','expiry','cvv','saveCard'])assert.ok(!html.includes(`name="${name}"`));
 assert.ok(html.includes('Kart bilgilerinizi bir sonraki adımda iyzico’nun güvenli formuna girin.'));
});
test('package billing shows the accepted cards and links to the payment security policy',()=>{
 const html=render({order,attemptId});
 const method=html.match(/<fieldset[^>]*><legend[^>]*>Ödeme yöntemi<\/legend>[\s\S]*?<\/fieldset>/)?.[0];
 assert.ok(method);
 assert.match(method,/<img[^>]+src="\/payments\/iyzico-payment-marks\.svg"[^>]+alt="iyzico ile Öde, Mastercard, Visa"/);
 assert.match(method,/<a[^>]+href="\/tr\/gizlilik#odeme-guvenligi"[^>]*>Ödeme güvenliği ve gizlilik<\/a>/);
 const credit=render({order:{...order,kind:'toshi_credit',offerId:'toshi-500',term:'once'},attemptId});
 assert.doesNotMatch(credit,/iyzico-payment-marks|#odeme-guvenligi/);
});
test('checkout uses the official navigation logo on billing, result and unavailable screens',()=>{
 const navigation=readFileSync(new URL('../components/sections/Navigation.tsx',import.meta.url),'utf8');
 const asset='/Logo/koyu logo.svg';assert.ok(navigation.includes(`src="${asset}"`));
 assert.match(readFileSync(new URL(`../public${asset}`,import.meta.url),'utf8'),/<svg\b/);
 for(const html of [render({order,attemptId}),render({order:{...order,state:'pending'},result:true}),render({orderId:id},'CheckoutUnavailable')]){
  const header=html.match(/<header[\s\S]*?<\/header>/)?.[0];assert.ok(header);
  assert.match(header,/<a(?=[^>]*href="\/tr")(?=[^>]*aria-label="Celebix ana sayfa")[^>]*><img(?=[^>]*src="\/Logo\/koyu logo.svg")(?=[^>]*alt="Celebix")(?=[^>]*width="\d+")(?=[^>]*height="\d+")[^>]*\/><\/a>/);
  assert.ok(header.includes('Güvenli ödeme'));assert.ok(!header.includes('celebix<span'));
 }
});
test('billing form shows frozen totals and store with scoped action and one render-generated operation',()=>{
 const html=render({order,attemptId});
 assert.ok(html.includes('Örnek mağaza'));assert.ok(html.includes('Başlangıç'));assert.ok(html.includes('Yıllık peşin ödeme'));
 assert.ok(html.includes('25.870,00'));assert.ok(html.includes('5.174,00'));assert.ok(html.includes('31.044,00'));
 assert.ok(html.includes(`action="/checkout/saas/${id}/pay"`));assert.ok(html.includes(`name="attemptId" value="${attemptId}"`));
 for(const forbidden of ['name="cardNumber"','name="cvv"','name="amountCents"','name="storeId"','name="sessionDigest"','name="identity"'])assert.ok(!html.includes(forbidden));
 assert.match(html,/<input(?=[^>]*type="checkbox")(?=[^>]*name="terms")(?=[^>]*required="")[^>]*>/);
 assert.ok(!html.includes('checked=""'));assert.ok(html.includes('/tr/gizlilik'));assert.ok(html.includes('/tr/kullanim-kosullari'));
});
test('billing restyling preserves native validation and all required identity fields without client submission',()=>{
 const html=render({order,attemptId}),form=html.match(/<form[\s\S]*?<\/form>/)?.[0];assert.ok(form);
 assert.match(form,new RegExp(`<form(?=[^>]*action="/checkout/saas/${id}/pay")(?=[^>]*method="post")[^>]*>`));
 const input=(name)=>{const tag=form.match(new RegExp(`<input(?=[^>]*name="${name}")[^>]*>`))?.[0];assert.ok(tag,`${name} is present`);return tag;};
 for(const name of ['email','gsmNumber','name','surname','identityNumber','registrationAddress','city','country','terms'])assert.ok(input(name).includes('required=""'),`${name} remains required`);
 assert.ok(!input('zipCode').includes('required='));assert.ok(!input('terms').includes('checked='));
 assert.ok(input('email').includes('type="email"'));assert.ok(input('gsmNumber').includes('type="tel"'));
 assert.ok(input('identityNumber').includes('pattern="[1-9][0-9]{10}"'));assert.ok(input('identityNumber').includes('minLength="11"'));assert.ok(input('identityNumber').includes('maxLength="11"'));assert.ok(input('identityNumber').includes('aria-describedby="identity-help"'));
 assert.ok(form.includes('id="identity-help"'));assert.ok(input('country').includes('value="Türkiye"'));
 assert.equal((form.match(/type="hidden"/g)||[]).length,2);assert.ok(input('paymentDisplay').includes('value="embedded"'));assert.equal((form.match(/type="submit"/g)||[]).length,1);
 assert.ok(!/novalidate|formnovalidate|onsubmit|onclick/i.test(form));assert.ok(!html.includes('<script'));
});
test('VAT-inclusive product prices lead checkout while the frozen net and VAT breakdown stays explicit',()=>{
 for(const fixture of [
  {kind:'package',offerId:order.offerId,term:'annual',title:'Başlangıç',netCents:2587000,vatCents:517400,totalCents:3104400,net:'25.870,00',vat:'5.174,00',total:'31.044,00'},
  {kind:'tool',offerId:'all_tools',term:'once',title:'Tüm mağaza araçları',netCents:1399000,vatCents:279800,totalCents:1678800,net:'13.990,00',vat:'2.798,00',total:'16.788,00'},
  {kind:'toshi_credit',offerId:'toshi-500',term:'once',title:'500 Toshi kredisi',netCents:24900,vatCents:4980,totalCents:29880,net:'249,00',vat:'49,80',total:'298,80'},
 ]){
  const {net,vat,total,...purchase}=fixture,html=render({order:{...order,...purchase},attemptId});
  const summary=html.match(/<aside[\s\S]*?<\/aside>/)?.[0];assert.ok(summary);
  const text=summary.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  const lead=text.split('Hizmet bedeli')[0];
  assert.ok(lead.includes(total),`${fixture.kind} must lead with the existing payable total`);
  assert.ok(lead.includes('KDV dahil'));assert.ok(!lead.includes(net));
  assert.ok(text.includes('Hizmet bedeli (KDV hariç)'));assert.ok(text.includes('KDV (%20)'));
  assert.ok(text.includes(net));assert.ok(text.includes(vat));assert.ok(text.includes('KDV dahil toplam'));
  assert.ok(html.includes(`iyzico ile ₺${total} öde`));
 }
});
test('checkout explicitly identifies the receiving store and uses local product art without accepting store authority',()=>{
 const packageHtml=render({order,attemptId});
 assert.ok(packageHtml.includes('Satın alan mağaza'));
 assert.ok(packageHtml.includes('Paket ve araçlar bu mağazaya tanımlanır.'));
 assert.match(packageHtml,/<img(?=[^>]*src="\/payments\/plans\/celebix-starter-v1.webp")(?=[^>]*alt="Başlangıç")/);
 assert.match(packageHtml,/<img(?=[^>]*src="\/payments\/plans\/celebix-starter-v1.webp")(?=[^>]*class="[^"]*object-contain)/, 'package artwork remains uncropped in checkout');
 const toolHtml=render({order:{...order,kind:'tool',offerId:'all_tools',term:'once',title:'Tüm mağaza araçları'},attemptId});
 assert.match(toolHtml,/<img(?=[^>]*src="\/payments\/tools\/celebix-all-tools-v1.webp")(?=[^>]*alt="Tüm mağaza araçları")(?=[^>]*class="[^"]*object-contain)/);
 assert.ok(toolHtml.includes('Satın alan mağaza'));assert.ok(toolHtml.includes('Örnek mağaza'));
 assert.ok(!toolHtml.includes('name="storeId"'));
});
test('individual tool checkout shows the selected product artwork without cropping its lettering',()=>{
 for(const [offerId,slug]of [['contact_widget','contact-widget'],['whatsapp_ordering','whatsapp-ordering'],['cart_capture','cart-capture'],['restock','restock'],['order_bump','order-bump']]){
  const html=render({order:{...order,kind:'tool',offerId,term:'once',title:'Mağaza aracı'},attemptId});
  const image=html.match(/<aside[\s\S]*?<\/aside>/)?.[0].match(/<img[^>]*>/)?.[0];
  assert.ok(image?.includes(`src="/payments/tools/celebix-${slug}-v1.webp"`));
  assert.ok(image.includes('object-contain'));assert.ok(!image.includes('object-cover'));
  assert.ok(html.includes(`action="/checkout/saas/${id}/pay"`));
 }
 const unknown=render({order:{...order,kind:'tool',offerId:'unknown',term:'once'},attemptId});
 assert.match(unknown,/<img(?=[^>]*src="\/payments\/celebix-tools.jpg")/);
});
test('package artwork follows immutable offer identity while unknown historic offers keep the generic image',()=>{
 for(const [offerId,code]of [['00000000-0000-4000-8000-000000000009','growth'],['00000000-0000-4000-8000-000000000010','professional'],['00000000-0000-4000-8000-000000000004','starter'],['00000000-0000-4000-8000-000000000005','growth'],['00000000-0000-4000-8000-000000000006','professional']])assert.ok(render({order:{...order,offerId},attemptId}).includes(`src="/payments/plans/celebix-${code}-v1.webp"`));
 const unknown=render({order:{...order,offerId:'00000000-0000-4000-8000-000000000099'},attemptId});assert.ok(unknown.includes('src="/payments/celebix-package.jpg"'));
});
test('credit checkout shows purchased credits, frozen totals and the receiving store without new authority inputs',()=>{
 const offers=[
  {offerId:'toshi-test-1',count:'1',netCents:83,vatCents:17,totalCents:100,total:'1,00'},
  {offerId:'toshi-500',count:'500',netCents:24900,vatCents:4980,totalCents:29880,total:'298,80'},
  {offerId:'toshi-2500',count:'2.500',netCents:99900,vatCents:19980,totalCents:119880,total:'1.198,80'},
  {offerId:'toshi-10000',count:'10.000',netCents:299900,vatCents:59980,totalCents:359880,total:'3.598,80'},
  {offerId:'toshi-50000',count:'50.000',netCents:1249900,vatCents:249980,totalCents:1499880,total:'14.998,80'},
 ];
 for(const {count,total,...offer} of offers){
  const html=render({order:{...order,...offer,kind:'toshi_credit',term:'once',title:'Toshi kredi paketi'},attemptId});
  assert.ok(html.includes(`${count} Toshi kredisi`));assert.ok(html.includes('Satın alan mağaza'));assert.ok(html.includes('Örnek mağaza'));
  assert.ok(html.includes('Toshi kredileri bu mağazanın bakiyesine eklenir.'));
  assert.ok(html.includes('Tek seferlik ödeme'));assert.ok(html.includes('KDV (%20)'));assert.ok(html.includes(total));
  const image=html.match(/<aside[\s\S]*?<\/aside>/)?.[0].match(/<img[^>]*>/)?.[0];
  assert.ok(image?.includes(`src="/payments/toshi/${offer.offerId}-v1.webp"`));
  assert.ok(image.includes('object-contain'));assert.ok(!image.includes('object-cover'));
  assert.ok(html.includes(`action="/checkout/saas/${id}/pay"`));
  for(const name of ['credits','creditCount','storeId','amountCents','offerId'])assert.ok(!html.includes(`name="${name}"`));
  assert.match(html,/<input(?=[^>]*type="checkbox")(?=[^>]*name="terms")(?=[^>]*required="")[^>]*>/);
  assert.ok(!html.includes('bakiyesine eklendi.'));assert.ok(!html.includes('checked=""'));
 }
});
test('only a verified approved credit result confirms the purchased credit balance was granted',()=>{
 const creditOrder={...order,kind:'toshi_credit',offerId:'toshi-2500',term:'once',title:'Toshi kredi paketi',netCents:99900,vatCents:19980,totalCents:119880};
 const approved=render({order:{...creditOrder,state:'approved'},result:true});
 assert.ok(approved.includes('2.500 Toshi kredisi Örnek mağaza mağazanızın bakiyesine eklendi.'));
 assert.ok(!approved.includes('paket veya araçlar'));assert.ok(!approved.includes('<form'));
 for(const state of ['created','pending','failed','review']){
  const html=render({order:{...creditOrder,state},result:true});
  assert.ok(!html.includes('bakiyesine eklendi.'));assert.ok(!html.includes('<form'));
 }
});
test('only an approved result confirms automatic activation for the named store',()=>{
 const approved=render({order:{...order,state:'approved'},result:true});
 assert.ok(approved.includes('Örnek mağaza mağazanızda kullanıma hazır.'));
 for(const state of ['created','pending','failed','review']){
  assert.ok(!render({order:{...order,state},result:true}).includes('mağazanızda kullanıma hazır.'));
 }
});
test('licence billing and verified result preserve the price and describe manual activation', () => {
 const licenseOrder = {...order, kind:'toshi_license', offerId:'toshi-annual-license', title:'Toshi Kullanım Bedeli', storeId:null, storeName:'Celebix', netCents:19203690, vatCents:3840738, totalCents:23044428};
 const billing = render({order:licenseOrder, attemptId});
 assert.ok(billing.includes('12 aylık web sitesi kullanım lisansı'));
 assert.ok(billing.includes('230.444,28'));
 assert.ok(billing.includes('iyzico ile ödemeye devam et'));
 assert.ok(billing.includes('vade farkı dahil toplam tutarı iyzico ekranında'));
  assert.match(billing, /href="\/tr\/gizlilik#odeme-guvenligi"/);
 for (const html of [billing, render({order:{...licenseOrder,state:'approved'},result:true})]) {
  assert.ok(!html.includes('Satın alan mağaza'));
  assert.ok(!html.includes('Ödeme sonrası otomatik etkinleştirme'));
 }
 const approved = render({order:{...licenseOrder,state:'approved'},result:true});
 assert.ok(approved.includes('Celebix ekibi web sitesi kullanım lisansınızı etkinleştirecek.'));
 assert.ok(approved.includes('Sipariş referansı ' + id));
 assert.ok(!approved.includes('<form'));
 assert.ok(!render({order:{...licenseOrder,state:'pending'},result:true}).includes('Sipariş referansı'));
});
test('results expose explicit approved/pending/failed/review states without starting or polling a payment',()=>{
 const messages={approved:'Ödeme doğrulandı',pending:'Ödeme doğrulaması bekleniyor',failed:'Ödeme tamamlanamadı',review:'Ödemeniz inceleniyor'};
 for(const [state,message] of Object.entries(messages)){
  const html=render({order:{...order,state},result:true});
  assert.ok(html.includes(message));assert.ok(!html.includes('<form'));assert.ok(html.includes(`/checkout/saas/${id}/result`));assert.ok(!html.includes('<script'));assert.ok(!html.includes('http-equiv="refresh"'));
 }
 const expired=render({order,attemptId,expired:true});assert.ok(!expired.includes('<form'));assert.ok(expired.includes('süresi doldu'));
});
test('ready Celebix payments show the verified iyzico frame and keep the result link on Celebix',()=>{
 const paymentUrl='https://sandbox-cpp.iyzipay.com/?token=provider-token-123456789012345678901234';
 const pending={...order,state:'pending',paymentUrl};
 const html=render({order:pending});
 assert.match(html,/<iframe[^>]*title="iyzico güvenli kart ödeme formu"[^>]*referrerpolicy="no-referrer"/i);
 assert.ok(html.includes('id="card-payment"'));
 assert.ok(html.includes(paymentUrl+'&amp;iframe=true'));
 const status=render({order:pending,result:true});
 assert.doesNotMatch(status,/<iframe/);
 assert.ok(status.includes('href="/checkout/saas/'+id+'#card-payment"'));
 const credit={...pending,kind:'toshi_credit',offerId:'toshi-500',term:'once'};
 assert.doesNotMatch(render({order:credit}),/<iframe|iframe=true/);
 assert.ok(render({order:credit}).includes(paymentUrl));
});

test('only a verified failure offers an explicit fresh form retry while pending remains closed',()=>{
 const failed=render({order:{...order,state:'failed'},attemptId});
 assert.ok(failed.includes('<form'));assert.ok(failed.includes(`name="attemptId" value="${attemptId}"`));
 assert.match(failed,/<input(?=[^>]*name="name")(?=[^>]*maxLength="64")[^>]*>/);
 assert.match(failed,/<input(?=[^>]*name="surname")(?=[^>]*maxLength="64")[^>]*>/);
 const failedResult=render({order:{...order,state:'failed'},result:true});
 assert.ok(!failedResult.includes('<form'));assert.ok(failedResult.includes('Ödemeyi yeniden dene'));assert.ok(failedResult.includes(`href="/checkout/saas/${id}"`));
 const pending=render({order:{...order,state:'pending'},attemptId});assert.ok(!pending.includes('<form'));assert.ok(!pending.includes('Ödemeyi yeniden dene'));
 const expired=render({order:{...order,state:'failed'},attemptId,expired:true});assert.ok(!expired.includes('<form'));
});
test('checkout analytics guard prevents third-party collection while marketing keeps its existing script',()=>{
 const script=analytics.siteAnalyticsBootstrap('GTM-WXQCTF5D');
 for(const pathname of ['/checkout/saas/'+id,'/checkout/saas/'+id+'/result']){
  let inserts=0;const element={parentNode:{insertBefore(){inserts++;}}},window={location:{pathname}};
  vm.runInNewContext(script,{window,document:{getElementsByTagName:()=>[element],createElement:()=>({})},Date});assert.equal(inserts,0);assert.equal(window.dataLayer,undefined);
 }
 let inserts=0;const element={parentNode:{insertBefore(){inserts++;}}};
 vm.runInNewContext(script,{window:{location:{pathname:'/tr'}},document:{getElementsByTagName:()=>[element],createElement:()=>({})},Date});assert.equal(inserts,1);
});


test('the standalone Celebix service shows the 5,085.92 TRY total in the purchase form and the result', () => {
  const service = { ...order, kind:'celebix_service', offerId:'celebix-yazilim-hizmeti', title:'Celebix Yazılım Hizmeti',
    storeId:null, storeName:'Celebix', term:'once', currency:'TRY', netCents:423827, vatCents:84765, totalCents:508592, returnUrl:undefined };
  const checkout = render({order:service, attemptId});
  assert.match(checkout, /TRY/);
  assert.match(checkout, /5\.085,92/);
  assert.match(checkout, /Tek seferlik yazılım hizmeti/);
  assert.doesNotMatch(checkout, /Taksit|USD|Satın alan mağaza/);
  const result = render({order:{...service,state:'approved'},result:true});
  assert.match(result, /Siparişiniz alındı/);
  assert.match(result, /Sipariş referansı/);
});

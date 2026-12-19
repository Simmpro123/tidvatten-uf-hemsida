/* =====================================================================
   Butiken – gemensamt för index.html, kassa.html och tack.html.
   Priser, julrea, EmailJS och Swish. Kortbetalningen räknas även i
   worker/src/index.js (Cloudflare) – ändras priset måste båda ändras.
   ===================================================================== */

/* ---------- priser ---------- */
const ORDINARY_PRICE = 179;  // kr per bok
const SHIPPING = 49;         // kr per beställning, oavsett antal
const MAX_QTY = 4;           // fler än så beställs via mejl

/* ---------- julrea: priset styrs av dagens datum (svensk tid) ----------
   före 1/12: banner om att rean kommer, vanligt pris
   1–24/12:   julpris
   efter 24/12: vanligt pris, bannern försvinner */
const JULREA = {
  start: '2026-12-01', end: '2026-12-24', lastXmasOrder: '2026-12-15', price: 149,
  // Reserv: Stripe-betalningslänkar (LIVE) för julpriset, frakt ingår – används bara om kassan (Cloudflare) inte svarar
  links: {
    1: "https://buy.stripe.com/aFa00c8sd40q7tJ7V3g7e08", // 198 kr
    2: "https://buy.stripe.com/6oU8wI7o99kKcO3grzg7e09", // 347 kr
    3: "https://buy.stripe.com/dRm00c6k51SicO3grzg7e0a", // 496 kr
    4: "https://buy.stripe.com/bJe4gsfUF9kK5lB1wFg7e0b"  // 645 kr
  }
};
// Reserv: vanliga betalningslänkar (179 kr/st + frakt)
const ORDINARY_LINKS = {
  1: "https://buy.stripe.com/00w8wI6k57cC7tJ1wFg7e04", // 228 kr
  2: "https://buy.stripe.com/bJe7sEdMx0OeeWbejrg7e05", // 407 kr
  3: "https://buy.stripe.com/6oUaEQ37T0OeaFV7V3g7e06", // 586 kr
  4: "https://buy.stripe.com/bJe14g9wh40q6pF0sBg7e07"  // 765 kr
};
function todayInSweden(){
  // För att förhandsgranska lokalt: ?testdatum=2026-12-05 (fungerar bara på den egna datorn)
  const test = new URLSearchParams(location.search).get('testdatum');
  if (test && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return test;
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Stockholm', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
}
const TODAY = todayInSweden();
const SALE_PHASE = TODAY < JULREA.start ? 'before' : (TODAY <= JULREA.end ? 'sale' : 'after');
const ON_SALE = SALE_PHASE === 'sale';
const BOOK_PRICE = ON_SALE ? JULREA.price : ORDINARY_PRICE; // kr per exemplar
const STRIPE_LINKS = ON_SALE ? JULREA.links : ORDINARY_LINKS;

/* ---------- kassan (Cloudflare Worker, koden finns i worker/) ---------- */
const SHOP_API = 'https://tidvatten-kassa.tidvattenuf.workers.dev/api';

/* ---------- testköp med kort (0 kr): öppna sidan med ?test=KOD, stäng av med ?test=av ----------
   Koden kontrolleras av kassan på Cloudflare (hemligheten TEST_CODE) – fel kod ger aldrig 0 kr. */
const TEST_CODE = (() => {
  try {
    const q = new URLSearchParams(location.search).get('test');
    if (q === 'av') { sessionStorage.removeItem('tidvatten-test'); return ''; }
    if (q) sessionStorage.setItem('tidvatten-test', q);
    return sessionStorage.getItem('tidvatten-test') || '';
  } catch { return ''; }
})();

/* ---------- EmailJS ---------- */
const EMAILJS_PUBLIC_KEY        = "KX1R0STP3L0FGNCl8";
const EMAILJS_SERVICE_ID        = "service_p8eapmy";
const EMAILJS_TEMPLATE_OWNER    = "template_0svvp2p";  // mejl till er (tidvattenuf.info@gmail.com)
const EMAILJS_TEMPLATE_CUSTOMER = "template_98bke5h";  // bekräftelsemejl till kunden
const OWNER_EMAIL = "tidvattenuf.info@gmail.com";

/* ---------- Swish ---------- */
const SWISH_NUMBER = "123 295 94 76";
// Mobil/surfplatta (nya iPads säger att de är en Mac, men har pekskärm)
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const swishPayee = () => SWISH_NUMBER.replace(/\D/g, '');
// Öppnar Swish-appen med nummer, belopp och referens ifyllt (går inte att ändra)
function swishAppLink(amount, ref){
  const data = { version: 1, payee: { value: swishPayee() }, amount: { value: amount }, message: { value: ref, editable: false } };
  return 'swish://payment?data=' + encodeURIComponent(JSON.stringify(data));
}
// QR-kod i Swish eget format: C<nummer>;<belopp>;<meddelande>;0  (0 = inget går att ändra)
function swishQrSvg(amount, ref){
  if (!window.qrcode) return '';
  const qr = qrcode(0, 'M');
  qr.addData(`C${swishPayee()};${amount};${ref};0`);
  qr.make();
  return qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
}

/* ---------- beställningen sparas i webbläsaren mellan sidorna ---------- */
const ORDER_KEY = 'tidvatten-order';
function loadOrder(){ try { return JSON.parse(sessionStorage.getItem(ORDER_KEY)) || null; } catch { return null; } }
function saveOrder(o){ try { sessionStorage.setItem(ORDER_KEY, JSON.stringify(o)); return true; } catch { return false; } }
function clearOrder(){ try { sessionStorage.removeItem(ORDER_KEY); } catch {} }
// Referensen får bara innehålla A–Z och siffror (krav från Stripe), så å/ä/ö görs om till a/a/o
function makeRef(fname){
  return ((fname || '').normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'TUF') + Math.floor(1000 + Math.random() * 9000);
}
// Visa kundens text som text, aldrig som HTML
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

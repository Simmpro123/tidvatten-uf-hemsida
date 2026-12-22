/* =====================================================================
   Tidvatten UF – kassan. Cloudflare Worker som svarar på https://tidvatten-kassa.tidvattenuf.workers.dev/api/*

   POST /api/checkout        skapar en kortbetalning hos Stripe och svarar med adressen dit kunden skickas
   GET  /api/order?session_id=…  tack-sidan hämtar vad kunden köpt (bara om det är betalt)
   POST /api/stripe-webhook  Stripe säger till när betalningen gått igenom → mejlen skickas (EmailJS)
   POST /api/withdraw        ångerfunktionen (angra.html): mejlar mottagningsbevis till kunden och ett mejl till oss
   GET  /api/health          enkel kontroll

   Hemligheter (läggs in med `wrangler secret put`, finns ALDRIG i koden):
     STRIPE_SECRET_KEY      begränsad Stripe-nyckel (rk_live_…) med rättigheten Checkout Sessions: Write
     STRIPE_WEBHOOK_SECRET  whsec_… från webhooken i Stripe
     EMAILJS_PRIVATE_KEY    privat nyckel från EmailJS (Account → Security)
   ===================================================================== */

// Priserna i Stripe. Ändras priset/julrean här måste även assets/butik.js ändras.
const PRICES = {
  ordinary: { id: 'price_1UQiqj6QRMIxLUuSD4jMdLGz', amount: 179 },
  julrea:   { id: 'price_1UgJqV6QRMIxLUuSMImpNoJh', amount: 149, start: '2026-12-01', end: '2026-12-24' },
  shipping: { id: 'price_1UOaRb6QRMIxLUuS5R8lnc3P', amount: 49 },
};
const MAX_QTY = 4;
const SITE = 'https://tidvattenuf.se';
// Sidor som får använda kassan (127.0.0.1/localhost = förhandsgranskning på den egna datorn)
const ALLOWED_ORIGINS = ['https://tidvattenuf.se', 'https://www.tidvattenuf.se', 'http://127.0.0.1:8765', 'http://localhost:8765'];
const EMAILJS = { service: 'service_p8eapmy', owner: 'template_0svvp2p', customer: 'template_98bke5h', publicKey: 'KX1R0STP3L0FGNCl8' };
const OWNER_EMAIL = 'tidvattenuf.info@gmail.com';
const SWISH_NUMBER = '123 295 94 76';

const todayInSweden = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function bookPrice() {
  const d = todayInSweden();
  return d >= PRICES.julrea.start && d <= PRICES.julrea.end ? PRICES.julrea : PRICES.ordinary;
}

class PublicError extends Error { constructor(status, message) { super(message); this.status = status; this.publicMessage = message; } }

// Hemligheterna rensas från osynliga tecken (BOM, radbrytningar) som kan följa med när de klistras in
const cleanSecrets = env => Object.fromEntries(Object.entries(env).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/^﻿/, '').trim() : v]));

export default {
  async fetch(req, rawEnv) {
    const env = cleanSecrets(rawEnv);
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const cors = ALLOWED_ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    }
    try {
      const path = url.pathname.replace(/\/+$/, '');
      if (path === '/api/checkout' && req.method === 'POST') return json(await createCheckout(req, env, origin), 200, cors);
      if (path === '/api/order' && req.method === 'GET') return json(await getOrder(url, env), 200, cors);
      if (path === '/api/stripe-webhook' && req.method === 'POST') return await stripeWebhook(req, env);
      if (path === '/api/withdraw' && req.method === 'POST') return json(await withdraw(req, env, origin), 200, cors);
      if (path === '/api/health') return json({ ok: true, book_price: bookPrice().amount, shipping: PRICES.shipping.amount }, 200, cors);
      return json({ error: 'Hittades inte' }, 404, cors);
    } catch (e) {
      if (!(e instanceof PublicError) || e.status >= 500) console.error(e && e.stack || e);
      return json({ error: e.publicMessage || 'Något gick fel i kassan' }, e.status || 500, cors);
    }
  },
};

function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

/* ---------- Stripe-anrop ---------- */
async function stripe(env, method, path, params) {
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY, ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    console.error('Stripe-fel', res.status, JSON.stringify(data.error || data));
    throw new PublicError(502, 'Kortbetalningen kunde inte startas just nu');
  }
  return data;
}

/* ---------- 1. Skapa kortbetalning ---------- */
const clean = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
function makeRef(fname) {
  const letters = fname.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'TUF';
  return letters + (1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
}

async function createCheckout(req, env, origin) {
  let b;
  try { b = await req.json(); } catch { throw new PublicError(400, 'Felaktig beställning'); }
  const o = {
    fname: clean(b.fname, 60), lname: clean(b.lname, 60), email: clean(b.email, 120),
    address: clean(b.address, 120), zip: clean(b.zip, 10).replace(/\s/g, ''), city: clean(b.city, 60),
    qty: Number(b.qty),
  };
  if (!o.fname || !o.lname || !o.address || !o.city) throw new PublicError(400, 'Fyll i namn och adress');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) throw new PublicError(400, 'Kontrollera e-postadressen');
  if (!/^\d{5}$/.test(o.zip)) throw new PublicError(400, 'Kontrollera postnumret');
  if (!Number.isInteger(o.qty) || o.qty < 1 || o.qty > MAX_QTY) throw new PublicError(400, `Välj mellan 1 och ${MAX_QTY} exemplar`);

  const price = bookPrice();
  const ref = makeRef(o.fname);
  const name = `${o.fname} ${o.lname}`;
  const address = `${o.address}, ${o.zip.slice(0, 3)} ${o.zip.slice(3)} ${o.city}`;
  // Förhandsgranskning på egen dator kommer tillbaka dit, annars alltid till riktiga sidan
  const base = ALLOWED_ORIGINS.includes(origin) ? origin : SITE;

  const session = await stripe(env, 'POST', 'checkout/sessions', {
    'mode': 'payment',
    'locale': 'sv',
    'line_items[0][price]': price.id,
    'line_items[0][quantity]': String(o.qty),
    'line_items[1][price]': PRICES.shipping.id,
    'line_items[1][quantity]': '1',
    'customer_email': o.email,
    'client_reference_id': ref,
    'success_url': `${base}/tack.html?session_id={CHECKOUT_SESSION_ID}`,
    'cancel_url': `${base}/kassa.html`,
    'metadata[order_ref]': ref,
    'metadata[customer_name]': name,
    'metadata[customer_address]': address,
    'metadata[qty]': String(o.qty),
    'metadata[unit_price]': String(price.amount),
    'metadata[source]': 'tidvattenuf.se/kassa',
    'payment_intent_data[description]': `Under Ytan × ${o.qty} – ${ref}`,
    'payment_intent_data[metadata][order_ref]': ref,
  });
  return { url: session.url, ref, total: price.amount * o.qty + PRICES.shipping.amount };
}

const isPaid = s => s.payment_status === 'paid';

/* ---------- 2. Tack-sidan: vad har kunden köpt? ---------- */
async function getOrder(url, env) {
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_(live|test)_[A-Za-z0-9]{10,}$/.test(id)) throw new PublicError(400, 'Okänd beställning');
  const s = await stripe(env, 'GET', 'checkout/sessions/' + id);
  const m = s.metadata || {};
  return {
    paid: isPaid(s),
    status: s.status,
    ref: m.order_ref || s.client_reference_id || '',
    name: m.customer_name || '',
    address: m.customer_address || '',
    email: s.customer_details?.email || s.customer_email || '',
    qty: Number(m.qty) || null,
    unit_price: Number(m.unit_price) || null,
    shipping: PRICES.shipping.amount,
    total: Math.round((s.amount_total || 0) / 100),
  };
}

/* ---------- 3. Stripe säger till att betalningen gått igenom → skicka mejlen ---------- */
async function stripeWebhook(req, env) {
  const body = await req.text();
  if (!(await verifyStripeSignature(body, req.headers.get('Stripe-Signature') || '', env.STRIPE_WEBHOOK_SECRET))) {
    return json({ error: 'Fel signatur' }, 400);
  }
  const event = JSON.parse(body);
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return json({ ok: true, ignored: event.type }, 200);
  const s = event.data.object;
  const m = s.metadata || {};
  // Bara beställningar från kassan (gamla betalningslänkar har redan skickat sina mejl från sidan)
  if (!m.order_ref) return json({ ok: true, ignored: 'inte från kassan' }, 200);
  if (!isPaid(s)) return json({ ok: true, waiting: s.payment_status }, 200);

  const qty = Number(m.qty);
  const unit = Number(m.unit_price);
  const total = Math.round(s.amount_total / 100);
  const email = s.customer_details?.email || s.customer_email;
  const params = {
    order_ref: m.order_ref,
    customer_name: m.customer_name,
    customer_email: email,
    customer_address: m.customer_address,
    qty,
    unit_price: unit,
    books_price: unit * qty,
    shipping: PRICES.shipping.amount,
    total_price: total,
    swish_number: SWISH_NUMBER,
    pay_method: 'Kort – betald ✓',
    to_email: OWNER_EMAIL,
    reply_to: email,
  };
  // Mejlet till er först. Går det inte svarar vi med fel, så försöker Stripe igen senare.
  await sendEmail(env, EMAILJS.owner, params);
  try { await sendEmail(env, EMAILJS.customer, params); }
  catch (e) { console.error('Kundens bekräftelse kunde inte skickas', m.order_ref, e.message); }
  return json({ ok: true, mailed: m.order_ref }, 200);
}

/* ---------- 4. Ångerfunktionen (2 kap. 10 a § distansavtalslagen) – samma för Swish och kort ---------- */
async function withdraw(req, env, origin) {
  const at = new Date(); // tidpunkten då meddelandet togs emot
  if (!ALLOWED_ORIGINS.includes(origin)) throw new PublicError(403, 'Meddelandet måste skickas från tidvattenuf.se');
  let b;
  try { b = await req.json(); } catch { throw new PublicError(400, 'Felaktigt meddelande'); }
  const name = clean(b.name, 120), ref = clean(b.order_ref, 80), email = clean(b.email, 120);
  if (!name) throw new PublicError(400, 'Fyll i ditt namn');
  if (!ref) throw new PublicError(400, 'Fyll i beställningsnumret eller datumet du köpte');
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw new PublicError(400, 'Kontrollera e-postadressen');
  if (b.confirmed !== true) throw new PublicError(400, 'Bekräfta att du ångrar köpet');
  if (!env.EMAILJS_TEMPLATE_WITHDRAW) throw new PublicError(503, 'Ångerfunktionen är inte igång just nu');

  const received = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(at);
  const params = { order_ref: ref, customer_name: name, customer_email: email, received_at: received };
  // Mejlet till oss först: går det inte får kunden veta att meddelandet inte kom fram
  await sendEmail(env, env.EMAILJS_TEMPLATE_WITHDRAW, { ...params, to_email: OWNER_EMAIL, reply_to: email });
  let mailed = true;
  try { await sendEmail(env, env.EMAILJS_TEMPLATE_WITHDRAW, { ...params, to_email: email, reply_to: OWNER_EMAIL }); }
  catch (e) { mailed = false; console.error('Mottagningsbeviset kunde inte skickas', ref, e.message); }
  return { ok: true, received_at: received, customer_mailed: mailed };
}

async function sendEmail(env, template, params) {
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service_id: EMAILJS.service, template_id: template, user_id: EMAILJS.publicKey, accessToken: env.EMAILJS_PRIVATE_KEY, template_params: params }),
  });
  if (!res.ok) throw new Error(`EmailJS ${res.status}: ${await res.text()}`);
}

async function verifyStripeSignature(body, header, secret) {
  if (!secret || !header) return false;
  const parts = header.split(',').map(p => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${body}`));
  const expected = [...new Uint8Array(mac)].map(x => x.toString(16).padStart(2, '0')).join('');
  return sigs.some(sig => sig.length === expected.length && [...sig].reduce((d, c, i) => d | (c.charCodeAt(0) ^ expected.charCodeAt(i)), 0) === 0);
}

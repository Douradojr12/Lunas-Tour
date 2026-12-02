// D&D Black — servidor da loja (Node 18+, sem dependências externas).
//   npm start        → http://localhost:3000  (loja)   /admin (painel)
// Variáveis de ambiente: PORT, ADMIN_PASSWORD, DATA_DIR
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const db = require('./lib/db');
const core = require('./public/js/core.js');
const yupoo = require('./lib/yupoo');
const discord = require('./lib/discord');
const fetcher = require('./lib/fetcher');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const state = db.load();

/* ---------------- Senha do admin ---------------- */
function hashPassword(pw, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(String(pw), salt, 32).toString('hex');
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(String(pw), salt, 32);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}
if (process.env.ADMIN_PASSWORD) {
  state.auth = { hash: hashPassword(process.env.ADMIN_PASSWORD), fromEnv: true };
} else if (!state.auth || !state.auth.hash) {
  const initial = 'ddblack' + crypto.randomInt(1000, 9999);
  state.auth = { hash: hashPassword(initial), initial };
  db.save();
}

const sessions = new Map(); // token → expira em
const SESSION_TTL = 1000 * 60 * 60 * 24 * 7;
const loginAttempts = new Map();

function getCookie(req, name) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function isAdmin(req) {
  const t = getCookie(req, 'dd_admin');
  const exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}

/* ---------------- Utilidades HTTP ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

function send(res, status, body, headers) {
  const isBuf = Buffer.isBuffer(body);
  const payload = isBuf || typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, Object.assign({
    'Content-Type': isBuf || typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  }, headers || {}));
  res.end(payload);
}
const ok = (res, data) => send(res, 200, data);
const fail = (res, status, message) => send(res, status, { error: message });

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Conteúdo muito grande'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('JSON inválido'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function serveFile(res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Não encontrado');
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': cache || 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(file).pipe(res);
  });
}

function safeJoin(base, p) {
  const full = path.normalize(path.join(base, decodeURIComponent(p)));
  return full.startsWith(base + path.sep) || full === base ? full : null;
}

/* ---------------- Dados públicos ---------------- */
function publicSettings() {
  const s = state.settings;
  return {
    storeName: s.storeName, tagline: s.tagline, heroTitle: s.heroTitle, heroText: s.heroText, announcement: s.announcement,
    whatsapp: s.whatsapp, instagram: s.instagram, email: s.email, freeShippingAbove: s.freeShippingAbove,
    shipping: (s.shipping || []).filter((x) => x.active !== false),
    payment: {
      pix: { enabled: !!s.payment.pix.enabled, discount: s.payment.pix.discount },
      card: { enabled: !!s.payment.card.enabled, maxInstallments: s.payment.card.maxInstallments, interestFree: s.payment.card.interestFree, minParcel: s.payment.card.minParcel, note: s.payment.card.note },
      whatsapp: { enabled: !!s.payment.whatsapp.enabled, note: s.payment.whatsapp.note },
    },
    policies: s.policies, faq: s.faq,
  };
}
function publicProduct(p) {
  const { cost, source, ...rest } = p;
  return rest;
}
function adminSettings() {
  const s = JSON.parse(JSON.stringify(state.settings));
  const t = s.integrations.discordToken;
  s.integrations.discordToken = t ? '••••' + t.slice(-4) : '';
  s.integrations.hasDiscordToken = !!t;
  return s;
}

/* ---------------- Produtos ---------------- */
const PRODUCT_FIELDS = ['name', 'brand', 'category', 'price', 'compareAt', 'cost', 'sizes', 'colors', 'images', 'description',
  'active', 'featured', 'soldOut', 'badge', 'leadTime', 'tags', 'source', 'slug'];

function sanitizeProduct(input, existing) {
  const p = Object.assign({}, existing || {});
  for (const k of PRODUCT_FIELDS) if (input[k] !== undefined) p[k] = input[k];
  p.name = String(p.name || '').trim().slice(0, 140) || 'Produto sem nome';
  p.brand = String(p.brand || '').trim().slice(0, 60);
  p.category = core.CATEGORIES.some((c) => c.id === p.category) ? p.category : 'tenis';
  p.price = core.round2(Math.max(0, Number(p.price) || 0));
  p.compareAt = core.round2(Math.max(0, Number(p.compareAt) || 0));
  p.cost = p.cost && typeof p.cost === 'object' ? { value: Number(p.cost.value) || 0, currency: String(p.cost.currency || 'BRL').slice(0, 3) } : null;
  p.sizes = (Array.isArray(p.sizes) ? p.sizes : String(p.sizes || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 40);
  p.colors = (Array.isArray(p.colors) ? p.colors : []).map(String).slice(0, 20);
  p.images = (Array.isArray(p.images) ? p.images : []).map(String).filter((u) => /^(\/uploads\/|img\/|https:\/\/)/.test(u)).slice(0, 30);
  p.description = String(p.description || '').slice(0, 5000);
  p.badge = String(p.badge || '').slice(0, 30);
  p.leadTime = String(p.leadTime || '').slice(0, 80);
  p.active = p.active !== false;
  p.featured = !!p.featured;
  p.soldOut = !!p.soldOut;
  p.tags = (Array.isArray(p.tags) ? p.tags : []).map(String).slice(0, 20);
  p.source = p.source && typeof p.source === 'object' ? { type: String(p.source.type || 'manual'), url: p.source.url ? String(p.source.url).slice(0, 500) : undefined } : { type: 'manual' };
  // slug único
  let base = core.slugify(input.slug || (existing && existing.slug) || p.name);
  let slug = base, n = 2;
  while (state.products.some((x) => x.slug === slug && x.id !== p.id)) slug = `${base}-${n++}`;
  p.slug = slug;
  return p;
}

function createProduct(input) {
  const now = new Date().toISOString();
  const p = sanitizeProduct(input, { id: core.uid('p'), createdAt: now });
  p.updatedAt = now;
  state.products.unshift(p);
  return p;
}

/* ---------------- Importação ---------------- */
async function importItems(items) {
  const settings = state.settings;
  const created = [];
  const errors = [];
  for (const it of items.slice(0, 10)) {
    try {
      const srcUrl = it.source && it.source.url;
      if (srcUrl && it.skipDuplicates !== false && state.products.some((p) => p.source && p.source.url === srcUrl)) {
        errors.push({ name: it.name, error: 'Já importado antes (pulado)' });
        continue;
      }
      const urls = (it.images || []).slice(0, 15);
      const saved = await fetcher.pool(urls, 4, (u) => fetcher.downloadImage(u));
      const images = saved.filter((x) => typeof x === 'string');
      if (!images.length) throw new Error('Nenhuma foto pôde ser baixada');
      const price = Number(it.price) || (it.cost ? core.salePrice(it.cost.value, it.cost.currency, settings.pricing) : 0);
      const p = createProduct(Object.assign({}, it, { images, price, active: it.active !== undefined ? it.active : settings.importDefaults.active }));
      created.push(publicProduct(p));
    } catch (e) {
      errors.push({ name: it.name, error: e.message });
    }
  }
  db.save();
  return { created, errors };
}

/* ---------------- Pedidos ---------------- */
const STATUSES = ['novo', 'aguardando_pagamento', 'pago', 'enviado', 'entregue', 'cancelado'];

function cleanCustomer(c) {
  c = c || {};
  const s = (v, n) => String(v || '').trim().slice(0, n);
  const out = {
    name: s(c.name, 100), phone: s(c.phone, 20).replace(/\D/g, ''), email: s(c.email, 120), cpf: s(c.cpf, 14).replace(/\D/g, ''),
    cep: s(c.cep, 9).replace(/\D/g, ''), address: s(c.address, 160), number: s(c.number, 12), complement: s(c.complement, 80),
    district: s(c.district, 80), city: s(c.city, 80), state: s(c.state, 2).toUpperCase(),
  };
  if (out.name.length < 3) throw new Error('Informe seu nome completo.');
  if (out.phone.length < 10) throw new Error('Informe um WhatsApp válido com DDD.');
  if (out.cep.length !== 8) throw new Error('Informe um CEP válido.');
  if (!out.address || !out.number || !out.city || !out.state) throw new Error('Preencha o endereço completo.');
  return out;
}

function createOrder(body) {
  const calc = core.computeOrder(body, state.products, state.settings);
  const customer = cleanCustomer(body.customer);
  state.orderSeq = (state.orderSeq || 1000) + 1;
  const order = Object.assign({
    id: 'DD' + state.orderSeq,
    createdAt: new Date().toISOString(),
    status: calc.paymentMethod === 'pix' ? 'aguardando_pagamento' : 'novo',
    customer, notes: String(body.notes || '').slice(0, 500), tracking: '',
  }, calc);
  const pix = state.settings.payment.pix;
  if (order.paymentMethod === 'pix' && pix.key) {
    order.pixCode = core.pixPayload({ key: pix.key, name: pix.receiverName || state.settings.storeName, city: pix.city, amount: order.total, txid: order.id });
  }
  state.orders.unshift(order);
  db.save();
  return order;
}

/* ---------------- Roteador ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  // --- público ---
  if (p === '/api/store' && m === 'GET') {
    return ok(res, { settings: publicSettings(), categories: core.CATEGORIES, products: state.products.filter((x) => x.active).map(publicProduct) });
  }
  if (p === '/api/orders' && m === 'POST') {
    const body = await readBody(req, 200 * 1024);
    const order = createOrder(body);
    return ok(res, { order });
  }
  let mm = p.match(/^\/api\/orders\/([A-Z0-9]+)$/);
  if (mm && m === 'GET') {
    const o = state.orders.find((x) => x.id === mm[1]);
    const phone = String(url.searchParams.get('phone') || '').replace(/\D/g, '');
    if (!o || phone.length < 4 || !o.customer.phone.endsWith(phone.slice(-4))) return fail(res, 404, 'Pedido não encontrado. Confira o número e o telefone.');
    const { customer, ...rest } = o;
    return ok(res, { order: Object.assign(rest, { customer: { name: customer.name.split(' ')[0], city: customer.city, state: customer.state } }) });
  }

  // --- dica de senha: só para quem abre no próprio computador (localhost) ---
  if (p === '/api/admin/hint' && m === 'GET') {
    const ip = req.socket.remoteAddress || '';
    const local = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ip) && !req.headers['x-forwarded-for'];
    return ok(res, { initial: local && state.auth.initial ? state.auth.initial : null });
  }

  // --- login ---
  if (p === '/api/admin/login' && m === 'POST') {
    const ip = req.socket.remoteAddress;
    const att = loginAttempts.get(ip) || { n: 0, t: Date.now() };
    if (Date.now() - att.t > 15 * 60 * 1000) { att.n = 0; att.t = Date.now(); }
    if (att.n >= 10) return fail(res, 429, 'Muitas tentativas. Aguarde 15 minutos.');
    const { password } = await readBody(req, 10 * 1024);
    if (!checkPassword(password, state.auth.hash)) {
      att.n++; loginAttempts.set(ip, att);
      return fail(res, 401, 'Senha incorreta.');
    }
    loginAttempts.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_TTL);
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return send(res, 200, { ok: true, mustChange: !!state.auth.initial }, { 'Set-Cookie': `dd_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}` });
  }
  if (p === '/api/admin/logout' && m === 'POST') {
    sessions.delete(getCookie(req, 'dd_admin'));
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'dd_admin=; Path=/; Max-Age=0' });
  }

  if (!p.startsWith('/api/admin/')) return fail(res, 404, 'Rota não encontrada');
  if (!isAdmin(req)) return fail(res, 401, 'Faça login para continuar.');
  // Proteção CSRF: requisições de escrita precisam vir do próprio site
  if (m !== 'GET' && req.headers['x-requested-with'] !== 'ddblack') return fail(res, 403, 'Requisição bloqueada.');

  // --- admin ---
  if (p === '/api/admin/me' && m === 'GET') return ok(res, { ok: true, mustChange: !!state.auth.initial, passwordFromEnv: !!state.auth.fromEnv });

  if (p === '/api/admin/password' && m === 'POST') {
    if (state.auth.fromEnv) return fail(res, 400, 'A senha está definida pela variável ADMIN_PASSWORD no servidor.');
    const { current, next } = await readBody(req, 10 * 1024);
    if (!checkPassword(current, state.auth.hash)) return fail(res, 400, 'Senha atual incorreta.');
    if (String(next || '').length < 8) return fail(res, 400, 'A nova senha precisa ter pelo menos 8 caracteres.');
    state.auth = { hash: hashPassword(next) };
    db.save();
    return ok(res, { ok: true });
  }

  if (p === '/api/admin/data' && m === 'GET') {
    return ok(res, { settings: adminSettings(), products: state.products, orders: state.orders, categories: core.CATEGORIES });
  }

  if (p === '/api/admin/products' && m === 'POST') {
    const body = await readBody(req, 1024 * 1024);
    const prod = createProduct(body);
    db.save();
    return ok(res, { product: prod });
  }
  mm = p.match(/^\/api\/admin\/products\/([\w-]+)$/);
  if (mm) {
    const idx = state.products.findIndex((x) => x.id === mm[1]);
    if (idx < 0) return fail(res, 404, 'Produto não encontrado');
    if (m === 'PUT') {
      const body = await readBody(req, 1024 * 1024);
      const prod = sanitizeProduct(body, state.products[idx]);
      prod.updatedAt = new Date().toISOString();
      state.products[idx] = prod;
      db.save();
      return ok(res, { product: prod });
    }
    if (m === 'DELETE') {
      state.products.splice(idx, 1);
      db.save();
      return ok(res, { ok: true });
    }
  }
  if (p === '/api/admin/products-bulk' && m === 'POST') {
    const { ids, action, value } = await readBody(req, 512 * 1024);
    const set = new Set(ids || []);
    if (action === 'delete') state.products = state.products.filter((x) => !set.has(x.id));
    else {
      for (const prod of state.products) {
        if (!set.has(prod.id)) continue;
        if (action === 'activate') prod.active = true;
        if (action === 'deactivate') prod.active = false;
        if (action === 'feature') prod.featured = true;
        if (action === 'unfeature') prod.featured = false;
        if (action === 'soldout') prod.soldOut = true;
        if (action === 'available') prod.soldOut = false;
        if (action === 'price-percent') prod.price = core.round2(prod.price * (1 + Number(value || 0) / 100));
        if (action === 'category' && core.CATEGORIES.some((c) => c.id === value)) prod.category = value;
        prod.updatedAt = new Date().toISOString();
      }
    }
    db.save();
    return ok(res, { products: state.products });
  }

  if (p === '/api/admin/upload' && m === 'POST') {
    const { dataUrl } = await readBody(req, 22 * 1024 * 1024);
    return ok(res, { url: fetcher.storeDataUrl(dataUrl) });
  }

  if (p === '/api/admin/settings' && m === 'PUT') {
    const body = await readBody(req, 512 * 1024);
    const integ = body.integrations || {};
    // token mascarado = manter o atual
    if (!integ.discordToken || /^••••/.test(integ.discordToken)) integ.discordToken = state.settings.integrations.discordToken;
    delete integ.hasDiscordToken;
    body.integrations = integ;
    const next = db.deepMerge(state.settings, body);
    for (const k of ['shipping', 'faq']) if (Array.isArray(body[k])) next[k] = body[k];
    state.settings = next;
    db.save();
    return ok(res, { settings: adminSettings() });
  }

  mm = p.match(/^\/api\/admin\/orders\/([A-Z0-9]+)$/);
  if (mm && m === 'PUT') {
    const o = state.orders.find((x) => x.id === mm[1]);
    if (!o) return fail(res, 404, 'Pedido não encontrado');
    const body = await readBody(req, 64 * 1024);
    if (body.status && STATUSES.includes(body.status)) o.status = body.status;
    if (body.tracking !== undefined) o.tracking = String(body.tracking).slice(0, 80);
    if (body.adminNotes !== undefined) o.adminNotes = String(body.adminNotes).slice(0, 1000);
    o.updatedAt = new Date().toISOString();
    db.save();
    return ok(res, { order: o });
  }
  if (mm && m === 'DELETE') {
    state.orders = state.orders.filter((x) => x.id !== mm[1]);
    db.save();
    return ok(res, { ok: true });
  }

  // --- importação ---
  if (p === '/api/admin/import/yupoo' && m === 'POST') {
    const { url: link, page } = await readBody(req, 16 * 1024);
    return ok(res, await yupoo.scan(link, Number(page) || 1));
  }
  if (p === '/api/admin/import/yupoo/albums' && m === 'POST') {
    const { urls } = await readBody(req, 64 * 1024);
    const list = (urls || []).slice(0, 12);
    const albums = await fetcher.pool(list, 4, (u) => yupoo.album(u));
    return ok(res, { albums: albums.map((a, i) => (a && a.error ? { url: list[i], error: a.error } : a)) });
  }
  if (p === '/api/admin/import/discord' && m === 'POST') {
    const body = await readBody(req, 16 * 1024);
    const s = state.settings.integrations;
    return ok(res, await discord.scan({ token: s.discordToken, channel: body.channel || s.discordChannelId, limit: body.limit, before: body.before }));
  }
  if (p === '/api/admin/import/commit' && m === 'POST') {
    const { items } = await readBody(req, 2 * 1024 * 1024);
    return ok(res, await importItems(items || []));
  }
  if (p === '/api/admin/img' && m === 'GET') {
    const u = url.searchParams.get('u');
    if (!fetcher.isAllowedImageHost(u)) return fail(res, 400, 'Host não permitido');
    try {
      const { buf, type } = await fetcher.fetchImage(u);
      return send(res, 200, buf, { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' });
    } catch (e) { return fail(res, 502, e.message); }
  }

  if (p === '/api/admin/backup' && m === 'GET') {
    const { auth, ...data } = state;
    return send(res, 200, JSON.stringify(data, null, 1), { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="ddblack-backup-${new Date().toISOString().slice(0, 10)}.json"` });
  }
  if (p === '/api/admin/restore' && m === 'POST') {
    const body = await readBody(req, 50 * 1024 * 1024);
    if (!Array.isArray(body.products) || !body.settings) return fail(res, 400, 'Arquivo de backup inválido.');
    state.products = body.products;
    state.orders = Array.isArray(body.orders) ? body.orders : state.orders;
    state.settings = db.deepMerge(state.settings, body.settings);
    state.orderSeq = body.orderSeq || state.orderSeq;
    db.save();
    return ok(res, { ok: true });
  }

  return fail(res, 404, 'Rota não encontrada');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');
    if (url.pathname.startsWith('/uploads/')) {
      const f = safeJoin(db.UPLOADS, url.pathname.slice('/uploads/'.length));
      return f ? serveFile(res, f, 'public, max-age=31536000, immutable') : send(res, 404, 'Não encontrado');
    }
    if (url.pathname === '/admin/' || url.pathname === '/admin.html') { res.writeHead(301, { Location: '/admin' }); return res.end(); }
    if (url.pathname === '/admin') return serveFile(res, path.join(PUBLIC, 'admin.html'));
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const f = safeJoin(PUBLIC, rel);
    if (!f) return send(res, 404, 'Não encontrado');
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(res, f, /\.(svg|png|jpg|webp)$/.test(f) ? 'public, max-age=86400' : 'no-cache');
    return serveFile(res, path.join(PUBLIC, 'index.html'));
  } catch (e) {
    const status = e.status || (/inválid|Informe|Escolha|Preencha|Carrinho|esgotado|disponível|Cadastre|Yupoo|Discord|bot|Canal|link|Página/i.test(e.message) ? 400 : 500);
    if (status === 500) console.error(e);
    if (!res.headersSent) fail(res, status, e.message || 'Erro interno');
  }
});

server.listen(PORT, () => {
  console.log(`\n  D&D Black rodando em http://localhost:${PORT}`);
  console.log(`  Painel admin:       http://localhost:${PORT}/admin`);
  if (state.auth.initial) console.log(`  Senha inicial do admin: ${state.auth.initial}  (troque em Configurações)\n`);
});

process.on('SIGTERM', () => { db.flush(); process.exit(0); });
process.on('SIGINT', () => { db.flush(); process.exit(0); });

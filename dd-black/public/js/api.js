/* Comunicação com o servidor. Se o servidor não estiver rodando (ex.: abrir o HTML direto
   ou hospedar só os arquivos estáticos), entra em MODO DEMONSTRAÇÃO e guarda tudo no navegador. */
(function () {
  'use strict';
  const core = window.DDCore;
  const BASE = location.pathname.replace(/\/admin\/?$/, '/').replace(/[^/]*$/, '') + 'api/';
  const KEY = 'ddblack-demo-v1';

  function demoDB() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d) d = { settings: JSON.parse(JSON.stringify(DDSeed.settings)), products: JSON.parse(JSON.stringify(DDSeed.products)), orders: [], orderSeq: 1000 };
    return d;
  }
  function demoSave(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); }
    catch (e) { throw new Error('O armazenamento do navegador encheu. No modo demonstração use imagens menores ou rode o servidor.'); }
  }
  const strip = (p) => { const { cost, source, ...r } = p; return r; };
  const needServer = () => { throw new Error('Essa função precisa do servidor rodando (npm start). Veja o LEIA-ME.md — no modo demonstração os dados ficam só neste navegador.'); };

  async function demo(method, path, body) {
    const d = demoDB();
    let m;
    if (path === 'store') return { settings: d.settings, categories: core.CATEGORIES, products: d.products.filter((p) => p.active).map(strip) };
    if (path === 'orders' && method === 'POST') {
      const calc = core.computeOrder(body, d.products, d.settings);
      d.orderSeq++;
      const order = Object.assign({ id: 'DD' + d.orderSeq, createdAt: new Date().toISOString(), status: calc.paymentMethod === 'pix' ? 'aguardando_pagamento' : 'novo', customer: body.customer, notes: body.notes || '', tracking: '' }, calc);
      const pix = d.settings.payment.pix;
      order.pixCode = core.pixPayload({ key: pix.key || 'contato@ddblack.com.br', name: pix.receiverName, city: pix.city, amount: order.total, txid: order.id });
      d.orders.unshift(order); demoSave(d);
      return { order };
    }
    if ((m = path.match(/^orders\/(\w+)$/))) {
      const o = d.orders.find((x) => x.id === m[1]);
      if (!o) throw new Error('Pedido não encontrado. Confira o número e o telefone.');
      return { order: o };
    }
    if (path === 'admin/login') { if (!body.password) throw new Error('Digite qualquer senha para entrar na demonstração.'); sessionStorage.setItem('dd-demo-admin', '1'); return { ok: true }; }
    if (path === 'admin/logout') { sessionStorage.removeItem('dd-demo-admin'); return { ok: true }; }
    if (!sessionStorage.getItem('dd-demo-admin')) { const e = new Error('Faça login para continuar.'); e.status = 401; throw e; }
    if (path === 'admin/me') return { ok: true, demo: true };
    if (path === 'admin/data') return { settings: d.settings, products: d.products, orders: d.orders, categories: core.CATEGORIES };
    if (path === 'admin/products' && method === 'POST') {
      const p = Object.assign({}, body, { id: core.uid('p'), slug: core.slugify(body.name) + '-' + Math.random().toString(36).slice(2, 5), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      d.products.unshift(p); demoSave(d); return { product: p };
    }
    if ((m = path.match(/^admin\/products\/([\w-]+)$/))) {
      const i = d.products.findIndex((x) => x.id === m[1]);
      if (method === 'DELETE') { d.products.splice(i, 1); demoSave(d); return { ok: true }; }
      d.products[i] = Object.assign({}, d.products[i], body, { updatedAt: new Date().toISOString() });
      demoSave(d); return { product: d.products[i] };
    }
    if (path === 'admin/products-bulk') {
      const set = new Set(body.ids);
      if (body.action === 'delete') d.products = d.products.filter((x) => !set.has(x.id));
      d.products.forEach((p) => {
        if (!set.has(p.id)) return;
        const a = body.action;
        if (a === 'activate') p.active = true; if (a === 'deactivate') p.active = false;
        if (a === 'feature') p.featured = true; if (a === 'unfeature') p.featured = false;
        if (a === 'soldout') p.soldOut = true; if (a === 'available') p.soldOut = false;
        if (a === 'price-percent') p.price = core.round2(p.price * (1 + Number(body.value || 0) / 100));
        if (a === 'category') p.category = body.value;
      });
      demoSave(d); return { products: d.products };
    }
    if (path === 'admin/upload') return { url: body.dataUrl };
    if (path === 'admin/settings') { d.settings = Object.assign({}, d.settings, body); demoSave(d); return { settings: d.settings }; }
    if ((m = path.match(/^admin\/orders\/(\w+)$/))) {
      if (method === 'DELETE') { d.orders = d.orders.filter((x) => x.id !== m[1]); demoSave(d); return { ok: true }; }
      const o = d.orders.find((x) => x.id === m[1]); Object.assign(o, body); demoSave(d); return { order: o };
    }
    if (path === 'admin/password') throw new Error('No modo demonstração não há senha.');
    if (path === 'admin/restore') { d.products = body.products; d.settings = body.settings; d.orders = body.orders || []; demoSave(d); return { ok: true }; }
    if (path === 'admin/demo-reset') { localStorage.removeItem(KEY); return { ok: true }; }
    if (path.startsWith('admin/import') || path === 'admin/backup') return needServer();
    throw new Error('Rota não encontrada');
  }

  let mode = null; // 'server' | 'demo'
  async function detect() {
    if (mode) return mode;
    if (location.protocol === 'file:') return (mode = 'demo');
    try {
      const r = await fetch(BASE + 'store', { headers: { Accept: 'application/json' } });
      const ct = r.headers.get('content-type') || '';
      mode = r.ok && ct.includes('json') ? 'server' : 'demo';
    } catch (e) { mode = 'demo'; }
    return mode;
  }

  async function request(method, path, body) {
    await detect();
    if (mode === 'demo') return demo(method, path, body || {});
    const r = await fetch(BASE + path, {
      method,
      headers: Object.assign({ Accept: 'application/json', 'X-Requested-With': 'ddblack' }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || `Erro ${r.status}`); e.status = r.status; throw e; }
    return data;
  }

  window.DDApi = {
    detect,
    get isDemo() { return mode === 'demo'; },
    base: BASE,
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b || {}),
    put: (p, b) => request('PUT', p, b || {}),
    del: (p) => request('DELETE', p),
    imgProxy: (u) => (mode === 'server' ? BASE + 'admin/img?u=' + encodeURIComponent(u) : u),
    asset: (u) => (!u ? '' : /^(https?:|data:|blob:)/.test(u) ? u : u.startsWith('/') ? (mode === 'server' ? u : u.slice(1)) : u),
  };
})();

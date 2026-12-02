/* D&D Black — vitrine, produto, sacola e checkout. */
(function () {
  'use strict';
  const core = window.DDCore;
  const api = window.DDApi;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = core.brl;
  const img = (u) => esc(api.asset(u));
  const ICON = {
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="m5 12 5 5 9-10"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z"/></svg>',
    left: '<svg width="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg width="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
  };

  let S = { settings: null, products: [], categories: [] };
  const F = { cat: '', q: '', brand: '', size: '', sort: 'new', limit: 12 };

  /* ---------------- utilidades ---------------- */
  function toast(msg) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function waLink(text) {
    const n = String(S.settings.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${n}?text=${encodeURIComponent(text || '')}`;
  }
  const pixPrice = (v) => v * (1 - ((S.settings.payment.pix.enabled && S.settings.payment.pix.discount) || 0) / 100);
  function parcelText(v) {
    const c = S.settings.payment.card;
    if (!c.enabled) return '';
    const i = core.installmentsInfo(v, S.settings.payment);
    return i.free > 1 ? `ou ${i.free}x de ${brl(i.parcel)} sem juros` : i.max > 1 ? `em até ${i.max}x no cartão` : '';
  }
  const off = (p) => (p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0);
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const catName = (id) => (S.categories.find((c) => c.id === id) || {}).name || id;

  /* ---------------- painéis ---------------- */
  const openStack = [];
  function openPanel(el) {
    el.classList.add('on');
    el.setAttribute('aria-hidden', 'false');
    if (!openStack.includes(el)) openStack.push(el);
    $('#scrim').classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function closePanel(el) {
    el = el || openStack[openStack.length - 1];
    if (!el) return;
    el.classList.remove('on');
    el.setAttribute('aria-hidden', 'true');
    openStack.splice(openStack.indexOf(el), 1);
    if (el.id === 'productSheet' && location.hash.startsWith('#/p/')) history.replaceState(null, '', location.pathname + location.search);
    if (!openStack.length) { $('#scrim').classList.remove('on'); document.body.style.overflow = ''; }
  }
  $('#scrim').addEventListener('click', () => { while (openStack.length) closePanel(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openStack.length) closePanel(); });
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-close]');
    if (c) closePanel(c.closest('.drawer, .sheet'));
    if (e.target.classList.contains('sheet')) closePanel(e.target);
  });

  /* ---------------- card ---------------- */
  function cardHTML(p) {
    const o = off(p);
    const badges = [p.soldOut ? '<span class="badge out">Esgotado</span>' : '', p.badge ? `<span class="badge gold">${esc(p.badge)}</span>` : '', o ? `<span class="badge off">-${o}%</span>` : ''].join('');
    const alt = p.images[1] ? `<img class="alt" src="${img(p.images[1])}" alt="" loading="lazy">` : '';
    return `<article class="card" data-slug="${esc(p.slug)}">
      <div class="media">
        <div class="badges">${badges}</div>
        <img class="main" src="${img(p.images[0])}" alt="${esc(p.name)}" loading="lazy">${alt}
        <div class="quick"><span class="btn">${p.soldOut ? 'Ver detalhes' : 'Escolher tamanho'}</span></div>
      </div>
      <div class="info">
        <div class="brand">${esc(p.brand || catName(p.category))}</div>
        <h3>${esc(p.name)}</h3>
        <div class="price-row"><span class="now">${brl(p.price)}</span>${p.compareAt > p.price ? `<span class="was">${brl(p.compareAt)}</span>` : ''}</div>
        ${S.settings.payment.pix.enabled && S.settings.payment.pix.discount ? `<div class="pix">${brl(pixPrice(p.price))} no Pix</div>` : ''}
        <div class="parc">${parcelText(p.price)}</div>
      </div>
    </article>`;
  }
  document.addEventListener('click', (e) => {
    const card = e.target.closest('.card[data-slug]');
    if (card) { e.preventDefault(); location.hash = '#/p/' + card.dataset.slug; }
  });

  /* ---------------- configurações na página ---------------- */
  function renderChrome() {
    const s = S.settings;
    document.title = `${s.storeName} · ${s.tagline}`;
    const parts = String(s.announcement || '').split('•').map((x) => x.trim()).filter(Boolean);
    const seq = parts.map((x) => `<span>${esc(x)}</span>`).join('');
    $('#announce').innerHTML = seq.repeat(4) + seq.repeat(4);
    $('#heroEyebrow').textContent = s.tagline;
    const words = String(s.heroTitle || '').trim().split(/\s+/);
    const cut = Math.max(1, Math.ceil(words.length / 2));
    $('#heroTitle').innerHTML = `<em>${esc(words.slice(0, cut).join(' '))}</em><em class="gold-text">${esc(words.slice(cut).join(' '))}</em>`;
    $('#heroText').textContent = s.heroText;
    const wa = waLink(`Olá, ${s.storeName}! Vim pelo site e quero tirar uma dúvida.`);
    $('#heroWa').href = wa; $('#waFloat').href = wa; $('#heroWa').target = '_blank';
    $('#perkShip').textContent = s.freeShippingAbove ? `Frete grátis acima de ${brl(s.freeShippingAbove)}` : 'Envio com rastreio';
    $('#perkPix').textContent = s.payment.pix.enabled ? (s.payment.pix.discount ? `${s.payment.pix.discount}% OFF pagando no Pix` : 'Aprovação na hora') : 'Pagamento facilitado';
    $('#perkCard').textContent = s.payment.card.enabled ? `Em até ${s.payment.card.maxInstallments}x${s.payment.card.interestFree > 1 ? ` (${s.payment.card.interestFree}x sem juros)` : ''}` : 'Combine pelo WhatsApp';
    $('#statProducts').textContent = S.products.length >= 10 ? `+${Math.floor(S.products.length / 10) * 10}` : S.products.length;
    $('#prazoText').textContent = s.policies.prazo;
    $('#shipTable').innerHTML = s.shipping.map((o) => `<div class="ship-opt"><div><b>${esc(o.name)}</b><span>${esc(o.days)}</span></div><div class="v">${o.price ? brl(o.price) : 'Grátis'}${o.freeEligible && s.freeShippingAbove ? `<br><small style="color:var(--muted);font:500 11px var(--f-body)">grátis acima de ${brl(s.freeShippingAbove)}</small>` : ''}</div></div>`).join('');
    $('#faqList').innerHTML = (s.faq || []).map((f, i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');
    $('#footAbout').textContent = `${s.tagline}. ${s.heroText}`;
    const contacts = [];
    if (s.whatsapp) contacts.push(`<li><a href="${waLink('Olá!')}" target="_blank" rel="noopener">WhatsApp</a></li>`);
    if (s.instagram) contacts.push(`<li><a href="https://instagram.com/${esc(s.instagram.replace('@', ''))}" target="_blank" rel="noopener">Instagram @${esc(s.instagram.replace('@', ''))}</a></li>`);
    if (s.email) contacts.push(`<li><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>`);
    $('#contactList').innerHTML = contacts.join('');
    $('#copy').textContent = `© ${new Date().getFullYear()} ${s.storeName}. Todos os direitos reservados.`;
    const bandWords = [s.storeName.toUpperCase(), 'Sneakers', 'Streetwear', 'Premium'];
    const b = bandWords.map((w, i) => `<span class="${i % 2 ? '' : 'fill'}">${esc(w)}</span><span>✦</span>`).join('');
    $('#band').innerHTML = b + b + b;
  }

  /* ---------------- hero (vitrine giratória) ---------------- */
  function renderStage() {
    const feat = S.products.filter((p) => p.featured && !p.soldOut).slice(0, 5);
    const list = feat.length ? feat : S.products.slice(0, 5);
    const stage = $('#stage');
    $$('.slide', stage).forEach((x) => x.remove());
    list.forEach((p, i) => stage.insertAdjacentHTML('afterbegin', `<a class="slide${i === 0 ? ' on' : ''}" href="#/p/${esc(p.slug)}" data-i="${i}"><img src="${img(p.images[0])}" alt="${esc(p.name)}"></a>`));
    $('#stageDots').innerHTML = list.map((_, i) => `<button class="${i === 0 ? 'on' : ''}" data-i="${i}" aria-label="Produto ${i + 1}"></button>`).join('');
    let cur = 0;
    const show = (i) => {
      cur = (i + list.length) % list.length;
      $$('.slide', stage).forEach((s) => s.classList.toggle('on', +s.dataset.i === cur));
      $$('#stageDots button').forEach((d) => d.classList.toggle('on', +d.dataset.i === cur));
      const p = list[cur];
      if (!p) return;
      const tag = $('#stageTag');
      tag.querySelector('b').textContent = p.name;
      tag.querySelector('.price').textContent = brl(p.price);
      tag.onclick = () => { location.hash = '#/p/' + p.slug; };
      tag.style.cursor = 'pointer';
    };
    show(0);
    clearInterval(renderStage.t);
    if (list.length > 1) renderStage.t = setInterval(() => show(cur + 1), 4200);
    $('#stageDots').onclick = (e) => { const b = e.target.closest('button'); if (b) { show(+b.dataset.i); clearInterval(renderStage.t); } };
  }

  /* ---------------- categorias + destaques ---------------- */
  function renderCats() {
    const sub = { tenis: 'Sneakers de cano baixo, alto e runners', roupas: 'Moletons, camisetas, calças e conjuntos', acessorios: 'Bonés, bolsas e detalhes' };
    $('#cats').innerHTML = S.categories.map((c) => {
      const items = S.products.filter((p) => p.category === c.id);
      const cover = (items.find((p) => p.featured) || items[0] || {}).images;
      return `<a class="cat reveal" href="#catalogo" data-cat="${c.id}">${cover ? `<img src="${img(cover[0])}" alt="" loading="lazy">` : ''}<div><h3>${esc(c.name)}</h3><span>${items.length} ${items.length === 1 ? 'modelo' : 'modelos'} — ${esc(sub[c.id] || '')}</span></div></a>`;
    }).join('');
  }
  function renderRail() {
    let feat = S.products.filter((p) => p.featured);
    if (feat.length < 4) feat = feat.concat(S.products.filter((p) => !p.featured)).slice(0, 8);
    $('#rail').innerHTML = feat.map(cardHTML).join('');
    $$('[data-rail]').forEach((b) => (b.onclick = () => { const r = $('#rail'); r.scrollBy({ left: (r.clientWidth / 2) * +b.dataset.rail, behavior: 'smooth' }); }));
  }

  /* ---------------- catálogo ---------------- */
  function renderFilters() {
    $('#chips').innerHTML = [{ id: '', name: 'Tudo' }].concat(S.categories).map((c) => `<button class="chip${F.cat === c.id ? ' on' : ''}" data-chip="${c.id}">${esc(c.name)}</button>`).join('');
    const brands = [...new Set(S.products.map((p) => p.brand).filter(Boolean))].sort();
    $('#brandSel').innerHTML = '<option value="">Todas as marcas</option>' + brands.map((b) => `<option ${F.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('');
    const pool = S.products.filter((p) => !F.cat || p.category === F.cat);
    const sizes = [...new Set(pool.flatMap((p) => p.sizes || []))].sort((a, b) => (isNaN(a) || isNaN(b) ? String(a).localeCompare(b) : a - b));
    $('#sizeSel').innerHTML = '<option value="">Tamanho</option>' + sizes.map((s) => `<option ${F.size === s ? 'selected' : ''}>${esc(s)}</option>`).join('');
  }
  function filtered() {
    const q = norm(F.q);
    let list = S.products.filter((p) =>
      (!F.cat || p.category === F.cat) && (!F.brand || p.brand === F.brand) && (!F.size || (p.sizes || []).includes(F.size)) &&
      (!q || norm([p.name, p.brand, p.badge, catName(p.category), (p.tags || []).join(' ')].join(' ')).includes(q)));
    const sorters = {
      new: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      off: (a, b) => off(b) - off(a),
      az: (a, b) => a.name.localeCompare(b.name),
    };
    list.sort(sorters[F.sort] || sorters.new);
    list.sort((a, b) => a.soldOut - b.soldOut);
    return list;
  }
  function renderGrid() {
    const list = filtered();
    $('#count').textContent = `${list.length} ${list.length === 1 ? 'produto' : 'produtos'}`;
    $('#grid').innerHTML = list.length ? list.slice(0, F.limit).map(cardHTML).join('') : '<div class="empty" style="grid-column:1/-1"><b>Nada por aqui</b>Tente outra busca ou limpe os filtros.</div>';
    $('#moreBtn').hidden = list.length <= F.limit;
  }
  function setCat(c) {
    F.cat = c; F.size = ''; F.limit = 12;
    renderFilters(); renderGrid();
  }
  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('[data-chip]'); if (b) setCat(b.dataset.chip); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-cat]');
    if (a && !a.closest('#chips')) { setCat(a.dataset.cat); $('#links').classList.remove('open'); }
    if (e.target.closest('[data-home]')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
  let qT;
  $('#q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { F.q = e.target.value; F.limit = 12; renderGrid(); }, 150); });
  $('#brandSel').addEventListener('change', (e) => { F.brand = e.target.value; F.limit = 12; renderGrid(); });
  $('#sizeSel').addEventListener('change', (e) => { F.size = e.target.value; F.limit = 12; renderGrid(); });
  $('#sortSel').addEventListener('change', (e) => { F.sort = e.target.value; renderGrid(); });
  $('#moreBtn').addEventListener('click', () => { F.limit += 12; renderGrid(); });
  $('#menuBtn').addEventListener('click', () => $('#links').classList.toggle('open'));

  /* ---------------- página do produto ---------------- */
  function openProduct(slug) {
    const p = S.products.find((x) => x.slug === slug);
    if (!p) return;
    let idx = 0;
    let size = p.sizes.length === 1 ? p.sizes[0] : '';
    const o = off(p);
    const s = S.settings;
    const related = S.products.filter((x) => x.id !== p.id && x.category === p.category).slice(0, 4);
    const ship = s.shipping[0];
    $('#productPanel').innerHTML = `
      <div class="pd">
        <div class="gallery">
          <div class="thumbs">${p.images.map((u, i) => `<button class="${i === 0 ? 'on' : ''}" data-i="${i}" aria-label="Foto ${i + 1}"><img src="${img(u)}" alt="" loading="lazy"></button>`).join('')}</div>
          <div class="main-img" id="mainImg"><img src="${img(p.images[0])}" alt="${esc(p.name)}">
            ${p.images.length > 1 ? `<div class="nav-arrows"><button data-step="-1" aria-label="Foto anterior">${ICON.left}</button><button data-step="1" aria-label="Próxima foto">${ICON.right}</button></div>` : ''}
          </div>
        </div>
        <div class="details">
          <button class="icon-btn close-x" data-close aria-label="Fechar">${ICON.close}</button>
          <div class="brand">${esc(p.brand || catName(p.category))}</div>
          <h2>${esc(p.name)}</h2>
          <div class="price-row"><span class="now">${brl(p.price)}</span>${p.compareAt > p.price ? `<span class="was">${brl(p.compareAt)}</span><span class="badge off">-${o}%</span>` : ''}</div>
          ${s.payment.pix.enabled && s.payment.pix.discount ? `<div class="pix-line">◆ <b>${brl(pixPrice(p.price))}</b> no Pix (${s.payment.pix.discount}% off)</div>` : ''}
          <div class="parc">${parcelText(p.price)}</div>
          <h5><span>Tamanho ${p.category === 'tenis' ? '(BR)' : ''}</span><span id="sizePicked">${size ? 'Selecionado: ' + esc(size) : ''}</span></h5>
          <div class="sizes" id="sizes">${p.sizes.map((z) => `<button class="${z === size ? 'on' : ''}" data-size="${esc(z)}">${esc(z)}</button>`).join('')}</div>
          <div class="buy">
            ${p.soldOut
              ? `<a class="btn btn-wa block" target="_blank" rel="noopener" href="${waLink(`Olá! O ${p.name} vai voltar? Quero ser avisado.`)}">${ICON.wa} Avise-me quando voltar</a>`
              : `<button class="btn btn-gold block" id="addBtn">${ICON.bag} Adicionar à sacola</button>
                 <button class="btn btn-ghost block" id="buyNow">Comprar agora</button>
                 <a class="btn btn-wa block sm" id="askWa" target="_blank" rel="noopener" href="#">${ICON.wa} Tirar dúvida no WhatsApp</a>`}
          </div>
          <div class="info-list">
            <div>${ICON.truck}<span><b>${esc(p.leadTime || (ship ? ship.days : 'Envio rastreado'))}</b>${s.freeShippingAbove ? `Frete grátis acima de ${brl(s.freeShippingAbove)}. ` : ''}${ship && !p.leadTime ? 'Prazo da modalidade ' + esc(ship.name.toLowerCase()) + '.' : ''}</span></div>
            <div>${ICON.swap}<span><b>Troca de tamanho</b>${esc(s.policies.troca)}</span></div>
            <div>${ICON.shield}<span><b>Compra garantida</b>${esc(s.policies.garantia)}</span></div>
          </div>
          ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ''}
        </div>
        ${related.length ? `<div class="related"><h4>Você também <span class="gold-text">vai curtir</span></h4><div class="grid">${related.map(cardHTML).join('')}</div></div>` : ''}
      </div>`;
    const panel = $('#productPanel');
    panel.scrollTop = 0;
    const main = $('#mainImg');
    const go = (i) => {
      idx = (i + p.images.length) % p.images.length;
      main.querySelector('img').src = api.asset(p.images[idx]);
      $$('.thumbs button', panel).forEach((b) => b.classList.toggle('on', +b.dataset.i === idx));
    };
    $('.thumbs', panel).onclick = (e) => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
    main.onclick = (e) => {
      const st = e.target.closest('[data-step]');
      if (st) { e.stopPropagation(); go(idx + +st.dataset.step); return; }
      main.classList.toggle('zoom');
    };
    main.onmousemove = (e) => {
      const r = main.getBoundingClientRect();
      main.style.setProperty('--zx', ((e.clientX - r.left) / r.width) * 100 + '%');
      main.style.setProperty('--zy', ((e.clientY - r.top) / r.height) * 100 + '%');
    };
    main.onmouseleave = () => main.classList.remove('zoom');
    let tx = 0;
    main.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
    main.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 40) go(idx + (d < 0 ? 1 : -1)); });
    const updWa = () => { const a = $('#askWa'); if (a) a.href = waLink(`Olá! Tenho interesse no ${p.name}${size ? ` (tamanho ${size})` : ''} — ${brl(p.price)}.`); };
    updWa();
    $('#sizes').onclick = (e) => {
      const b = e.target.closest('[data-size]');
      if (!b) return;
      size = b.dataset.size;
      $$('#sizes button').forEach((x) => x.classList.toggle('on', x === b));
      $('#sizePicked').textContent = 'Selecionado: ' + size;
      updWa();
    };
    const add = (thenCheckout) => {
      if (!size) {
        const z = $('#sizes'); z.classList.remove('shake'); void z.offsetWidth; z.classList.add('shake');
        toast('Escolha um tamanho');
        return;
      }
      Cart.add(p.id, size, 1);
      if (thenCheckout) { closePanel($('#productSheet')); Checkout.open(); }
      else { closePanel($('#productSheet')); openCart(); }
    };
    if ($('#addBtn')) $('#addBtn').onclick = () => add(false);
    if ($('#buyNow')) $('#buyNow').onclick = () => add(true);
    openPanel($('#productSheet'));
  }

  /* ---------------- sacola ---------------- */
  const Cart = {
    items: (() => { try { return JSON.parse(localStorage.getItem('ddblack-cart') || '[]'); } catch (e) { return []; } })(),
    save() { try { localStorage.setItem('ddblack-cart', JSON.stringify(this.items)); } catch (e) { /* sem armazenamento */ } this.badge(); },
    valid() { return this.items.filter((i) => S.products.some((p) => p.id === i.productId && !p.soldOut)); },
    add(id, size, qty) {
      const ex = this.items.find((i) => i.productId === id && i.size === size);
      if (ex) ex.qty = Math.min(20, ex.qty + qty); else this.items.push({ productId: id, size, qty });
      this.save();
      const c = $('#cartCount'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    },
    set(i, qty) { if (qty <= 0) this.items.splice(i, 1); else this.items[i].qty = Math.min(20, qty); this.save(); renderCart(); },
    clear() { this.items = []; this.save(); },
    count() { return this.valid().reduce((s, i) => s + i.qty, 0); },
    subtotal() { return this.valid().reduce((s, i) => s + (S.products.find((p) => p.id === i.productId) || { price: 0 }).price * i.qty, 0); },
    badge() { const n = this.count(); const c = $('#cartCount'); c.textContent = n; c.classList.toggle('on', n > 0); },
  };
  function renderCart() {
    Cart.items = Cart.valid();
    const s = S.settings;
    const sub = Cart.subtotal();
    const fa = Number(s.freeShippingAbove) || 0;
    $('#freeBar').hidden = !fa || !Cart.items.length;
    if (fa) {
      const pct = Math.min(100, (sub / fa) * 100);
      $('#freeBar').innerHTML = (sub >= fa ? '✦ Você ganhou <b class="gold-text">frete grátis</b>!' : `Faltam <b>${brl(fa - sub)}</b> para o frete grátis`) + `<div class="bar"><i style="width:${pct}%"></i></div>`;
    }
    if (!Cart.items.length) {
      $('#cartBody').innerHTML = `<div class="empty" style="margin-top:24px;border:0"><b>Sua sacola está vazia</b>Bora escolher um par novo?<br><br><button class="btn btn-gold sm" data-close data-goto-catalog>Ver coleção</button></div>`;
      $('#cartFoot').innerHTML = '';
      return;
    }
    $('#cartBody').innerHTML = Cart.items.map((it, i) => {
      const p = S.products.find((x) => x.id === it.productId);
      return `<div class="line-item"><img src="${img(p.images[0])}" alt="">
        <div><h4>${esc(p.name)}</h4><div class="meta">Tam. ${esc(it.size)} · ${brl(p.price)}</div>
          <div class="qty"><button data-q="${i}" data-d="-1" aria-label="Diminuir">−</button><span>${it.qty}</span><button data-q="${i}" data-d="1" aria-label="Aumentar">+</button></div><br><button class="remove" data-rm="${i}">Remover</button></div>
        <div class="lp">${brl(p.price * it.qty)}</div></div>`;
    }).join('');
    const pix = s.payment.pix.enabled && s.payment.pix.discount;
    $('#cartFoot').innerHTML = `<div class="totals"><div><span class="muted">Subtotal</span><span>${brl(sub)}</span></div>
      ${pix ? `<div class="gold"><span>No Pix (${s.payment.pix.discount}% off)</span><span>${brl(pixPrice(sub))}</span></div>` : ''}
      <div class="muted"><span>Frete</span><span>calculado no próximo passo</span></div></div>
      <button class="btn btn-gold block" id="goCheckout">Finalizar compra</button>
      <button class="btn btn-ghost block sm" data-close>Continuar comprando</button>`;
    $('#goCheckout').onclick = () => { closePanel($('#cart')); Checkout.open(); };
  }
  $('#cartBody').addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) Cart.set(+q.dataset.q, Cart.items[+q.dataset.q].qty + +q.dataset.d);
    const r = e.target.closest('[data-rm]');
    if (r) Cart.set(+r.dataset.rm, 0);
    if (e.target.closest('[data-goto-catalog]')) location.hash = '#catalogo';
  });
  function openCart() { renderCart(); openPanel($('#cart')); }
  $('#cartBtn').addEventListener('click', openCart);

  /* ---------------- checkout ---------------- */
  const Checkout = {
    step: 1,
    data: (() => { try { return JSON.parse(localStorage.getItem('ddblack-customer') || '{}'); } catch (e) { return {}; } })(),
    shippingId: '', payment: '', installments: 1, notes: '',
    open() {
      if (!Cart.valid().length) { openCart(); return; }
      this.step = 1;
      this.shippingId = this.shippingId || (S.settings.shipping[0] || {}).id;
      const pm = S.settings.payment;
      this.payment = this.payment || (pm.pix.enabled ? 'pix' : pm.card.enabled ? 'card' : 'whatsapp');
      this.render();
      openPanel($('#checkout'));
    },
    calc() {
      try { return core.computeOrder({ items: Cart.valid(), shippingId: this.shippingId, paymentMethod: this.payment, installments: this.installments }, S.products.map((p) => Object.assign({ active: true }, p)), S.settings); }
      catch (e) { return null; }
    },
    head(title) {
      const names = ['Seus dados', 'Entrega e pagamento', 'Revisão'];
      return `<div class="sheet-head"><h3>${title}</h3><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
        <div class="steps-nav">${names.map((n, i) => `<span class="${i + 1 === this.step ? 'on' : i + 1 < this.step ? 'done' : ''}">${i + 1}. ${n}</span>`).join('')}</div>`;
    },
    render() {
      const el = $('#checkoutPanel');
      const d = this.data;
      const s = S.settings;
      const v = (k) => esc(d[k] || '');
      if (this.step === 1) {
        el.innerHTML = this.head('Finalizar compra') + `<div class="co-body"><form class="form" id="coForm" novalidate>
          <label>Nome completo<input name="name" autocomplete="name" value="${v('name')}" required></label>
          <label class="c3">WhatsApp (com DDD)<input name="phone" inputmode="tel" autocomplete="tel" value="${v('phone')}" placeholder="(11) 99999-9999" required></label>
          <label class="c3">E-mail<input name="email" type="email" autocomplete="email" value="${v('email')}"></label>
          <label class="c2">CEP<input name="cep" inputmode="numeric" autocomplete="postal-code" value="${v('cep')}" placeholder="00000-000" required></label>
          <label class="c4">Rua / Avenida<input name="address" autocomplete="address-line1" value="${v('address')}" required></label>
          <label class="c2">Número<input name="number" value="${v('number')}" required></label>
          <label class="c4">Complemento<input name="complement" value="${v('complement')}" placeholder="Apto, bloco…"></label>
          <label class="c2">Bairro<input name="district" value="${v('district')}"></label>
          <label class="c3">Cidade<input name="city" autocomplete="address-level2" value="${v('city')}" required></label>
          <label class="c1" style="grid-column:span 1">UF<input name="state" maxlength="2" autocomplete="address-level1" value="${v('state')}" required></label>
          <label class="c2" style="grid-column:span 2">CPF (opcional)<input name="cpf" inputmode="numeric" value="${v('cpf')}"></label>
        </form><div class="err-msg" id="coErr"></div></div>
        <div class="co-foot"><button class="btn btn-ghost sm" data-close>Voltar</button><button class="btn btn-gold" id="coNext">Continuar</button></div>`;
        const f = $('#coForm');
        f.phone.addEventListener('input', () => {
          const n = f.phone.value.replace(/\D/g, '').slice(0, 11);
          f.phone.value = n.length > 6 ? `(${n.slice(0, 2)}) ${n.slice(2, n.length - 4)}-${n.slice(-4)}` : n.length > 2 ? `(${n.slice(0, 2)}) ${n.slice(2)}` : n;
        });
        f.cep.addEventListener('input', async () => {
          const n = f.cep.value.replace(/\D/g, '').slice(0, 8);
          f.cep.value = n.length > 5 ? n.slice(0, 5) + '-' + n.slice(5) : n;
          if (n.length === 8) {
            try {
              const r = await fetch(`https://viacep.com.br/ws/${n}/json/`).then((x) => x.json());
              if (!r.erro) {
                if (r.logradouro) f.address.value = r.logradouro;
                if (r.bairro) f.district.value = r.bairro;
                f.city.value = r.localidade; f.state.value = r.uf;
                (r.logradouro ? f.number : f.address).focus();
              }
            } catch (e) { /* sem internet para ViaCEP: preenchimento manual */ }
          }
        });
        $('#coNext').onclick = () => {
          const data = Object.fromEntries(new FormData(f).entries());
          $$('input', f).forEach((i) => i.classList.remove('err'));
          const bad = [];
          if (String(data.name).trim().length < 3) bad.push('name');
          if (data.phone.replace(/\D/g, '').length < 10) bad.push('phone');
          if (data.cep.replace(/\D/g, '').length !== 8) bad.push('cep');
          ['address', 'number', 'city', 'state'].forEach((k) => { if (!String(data[k]).trim()) bad.push(k); });
          if (bad.length) { bad.forEach((k) => f[k].classList.add('err')); f[bad[0]].focus(); $('#coErr').textContent = 'Confira os campos destacados.'; return; }
          this.data = data;
          try { localStorage.setItem('ddblack-customer', JSON.stringify(data)); } catch (e) { /* ok */ }
          this.step = 2; this.render();
        };
        return;
      }
      if (this.step === 2) {
        const sub = Cart.subtotal();
        const fa = Number(s.freeShippingAbove) || 0;
        const pm = s.payment;
        const total = (this.calc() || { total: sub }).total;
        const inst = core.installmentsInfo(total, pm);
        el.innerHTML = this.head('Finalizar compra') + `<div class="co-body">
          <h5 style="font:700 11.5px var(--f-display);letter-spacing:.2em;text-transform:uppercase;color:var(--muted);margin:0 0 12px">Entrega</h5>
          <div class="opts" id="shipOpts">${s.shipping.map((o) => {
            const price = fa && o.freeEligible && sub >= fa ? 0 : o.price;
            return `<div class="opt${o.id === this.shippingId ? ' on' : ''}" data-ship="${esc(o.id)}" role="radio" tabindex="0" aria-checked="${o.id === this.shippingId}"><span class="radio"></span><div class="t"><b>${esc(o.name)}</b><span>${esc(o.days)}</span></div><div class="v ${price ? '' : 'gold'}">${price ? brl(price) : 'Grátis'}</div></div>`;
          }).join('')}</div>
          <h5 style="font:700 11.5px var(--f-display);letter-spacing:.2em;text-transform:uppercase;color:var(--muted);margin:26px 0 12px">Pagamento</h5>
          <div class="opts" id="payOpts">
            ${pm.pix.enabled ? `<div class="opt${this.payment === 'pix' ? ' on' : ''}" data-pay="pix" role="radio" tabindex="0"><span class="radio"></span><div class="t"><b>Pix ${pm.pix.discount ? `<span class="badge gold" style="margin-left:6px">${pm.pix.discount}% OFF</span>` : ''}</b><span>Aprovação imediata · QR Code e copia e cola</span></div></div>` : ''}
            ${pm.card.enabled ? `<div class="opt${this.payment === 'card' ? ' on' : ''}" data-pay="card" role="radio" tabindex="0"><span class="radio"></span><div class="t"><b>Cartão de crédito</b><span>${esc(pm.card.note || '')}</span></div></div>` : ''}
            ${this.payment === 'card' ? `<select class="field" id="instSel" style="border-radius:12px;height:46px">${Array.from({ length: inst.max }, (_, i) => i + 1).map((n) => `<option value="${n}" ${n === this.installments ? 'selected' : ''}>${n}x de ${brl(total / n)}${n <= inst.free ? ' sem juros' : ' (consulte juros)'}</option>`).join('')}</select>` : ''}
            ${pm.whatsapp.enabled ? `<div class="opt${this.payment === 'whatsapp' ? ' on' : ''}" data-pay="whatsapp" role="radio" tabindex="0"><span class="radio"></span><div class="t"><b>Combinar pelo WhatsApp</b><span>${esc(pm.whatsapp.note || '')}</span></div></div>` : ''}
          </div>
          <div class="form" style="margin-top:20px"><label>Observações (opcional)<textarea id="coNotes" placeholder="Ex.: ponto de referência, presente…">${esc(this.notes)}</textarea></label></div>
          ${this.summary()}
        </div>
        <div class="co-foot"><button class="btn btn-ghost sm" id="coBack">Voltar</button><button class="btn btn-gold" id="coNext">Revisar pedido</button></div>`;
        const pick = (e) => {
          const sh = e.target.closest('[data-ship]'); const pa = e.target.closest('[data-pay]');
          if (!sh && !pa) return;
          if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
          if (sh) this.shippingId = sh.dataset.ship;
          if (pa) { this.payment = pa.dataset.pay; this.installments = 1; }
          this.notes = $('#coNotes').value;
          this.render();
        };
        el.querySelector('.co-body').addEventListener('click', pick);
        el.querySelector('.co-body').addEventListener('keydown', pick);
        if ($('#instSel')) $('#instSel').onchange = (e) => { this.installments = +e.target.value; };
        $('#coBack').onclick = () => { this.notes = $('#coNotes').value; this.step = 1; this.render(); };
        $('#coNext').onclick = () => { this.notes = $('#coNotes').value; this.step = 3; this.render(); };
        return;
      }
      if (this.step === 3) {
        const d2 = this.data;
        const payName = { pix: 'Pix', card: `Cartão de crédito${this.installments > 1 ? ` em ${this.installments}x` : ''}`, whatsapp: 'Combinar pelo WhatsApp' }[this.payment];
        const ship = s.shipping.find((o) => o.id === this.shippingId) || {};
        el.innerHTML = this.head('Revise seu pedido') + `<div class="co-body">
          ${Cart.valid().map((it) => { const p = S.products.find((x) => x.id === it.productId); return `<div class="line-item" style="grid-template-columns:60px 1fr auto;padding:12px 0"><img src="${img(p.images[0])}" alt="" style="width:60px;height:70px"><div><h4>${esc(p.name)}</h4><div class="meta">Tam. ${esc(it.size)} · Qtd. ${it.qty}</div></div><div class="lp">${brl(p.price * it.qty)}</div></div>`; }).join('')}
          <div class="co-summary" style="display:grid;gap:10px;font-size:13.5px">
            <div><span style="color:var(--muted)">Entregar para</span><br><b>${esc(d2.name)}</b> · ${esc(d2.phone)}<br>${esc(d2.address)}, ${esc(d2.number)}${d2.complement ? ' – ' + esc(d2.complement) : ''} · ${esc(d2.district)} · ${esc(d2.city)}/${esc(d2.state)} · CEP ${esc(d2.cep)}</div>
            <div><span style="color:var(--muted)">Entrega</span><br><b>${esc(ship.name)}</b> · ${esc(ship.days)}</div>
            <div><span style="color:var(--muted)">Pagamento</span><br><b>${esc(payName)}</b></div>
          </div>
          ${this.summary()}
          <div class="err-msg" id="coErr"></div>
        </div>
        <div class="co-foot"><button class="btn btn-ghost sm" id="coBack">Voltar</button><button class="btn btn-gold" id="coSubmit">Confirmar pedido</button></div>`;
        $('#coBack').onclick = () => { this.step = 2; this.render(); };
        $('#coSubmit').onclick = () => this.submit();
      }
    },
    summary() {
      const c = this.calc();
      if (!c) return '';
      return `<div class="co-summary totals">
        <div><span class="muted">Subtotal</span><span>${brl(c.subtotal)}</span></div>
        ${c.discount ? `<div class="gold"><span>Desconto Pix</span><span>− ${brl(c.discount)}</span></div>` : ''}
        <div><span class="muted">Frete</span><span>${c.shippingCost ? brl(c.shippingCost) : 'Grátis'}</span></div>
        <div class="grand"><span>Total</span><span class="gold-text">${brl(c.total)}</span></div></div>`;
    },
    async submit() {
      const btn = $('#coSubmit');
      btn.disabled = true; btn.textContent = 'Enviando…';
      try {
        const { order } = await api.post('orders', { customer: this.data, items: Cart.valid(), shippingId: this.shippingId, paymentMethod: this.payment, installments: this.installments, notes: this.notes });
        Cart.clear();
        this.done(order);
      } catch (e) {
        $('#coErr').textContent = e.message;
        btn.disabled = false; btn.textContent = 'Confirmar pedido';
      }
    },
    done(o) {
      const s = S.settings;
      const lines = o.items.map((i) => `• ${i.qty}x ${i.name} (tam. ${i.size}) — ${brl(i.total)}`).join('\n');
      const payTxt = { pix: 'Pix', card: `Cartão${o.installments > 1 ? ` em ${o.installments}x` : ''}`, whatsapp: 'Combinar pelo WhatsApp' }[o.paymentMethod];
      const msg = `Olá, ${s.storeName}! Acabei de fazer o pedido *#${o.id}* pelo site.\n\n${lines}\n\nEntrega: ${o.shipping.name}\nPagamento: ${payTxt}\n*Total: ${brl(o.total)}*` + (o.paymentMethod === 'pix' ? '\n\nSegue o comprovante do Pix 👇' : '');
      const head = o.paymentMethod === 'pix' ? (o.pixCode ? 'Pague com Pix para confirmar' : 'Chame no WhatsApp para receber a chave Pix') : o.paymentMethod === 'card' ? 'Vamos te enviar o link de pagamento' : 'Agora é só chamar no WhatsApp';
      $('#checkoutPanel').innerHTML = `<div class="sheet-head"><h3>Pedido #${esc(o.id)}</h3><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
        <div class="done"><div class="check">${ICON.check}</div><h3>Pedido recebido!</h3><p>${head}. Total de <b class="gold-text">${brl(o.total)}</b>. Guarde o número <b>#${esc(o.id)}</b> para acompanhar a entrega.</p>
        ${o.paymentMethod === 'pix' && o.pixCode ? `<div class="pix-box"><div class="qr" id="pixQr"></div><textarea readonly id="pixCode">${esc(o.pixCode)}</textarea><button class="btn btn-ghost sm block" id="copyPix">Copiar código Pix</button></div>` : ''}
        ${o.paymentMethod === 'card' && s.payment.card.link ? `<div style="margin-top:20px"><a class="btn btn-gold" href="${esc(s.payment.card.link)}" target="_blank" rel="noopener">Pagar com cartão</a></div>` : ''}
        </div>
        <div class="co-foot" style="justify-content:center;border:0"><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">${ICON.wa} ${o.paymentMethod === 'pix' ? 'Enviar comprovante' : 'Enviar pedido no WhatsApp'}</a></div>`;
      if (o.pixCode) {
        const draw = () => { if (window.QRCode) new window.QRCode($('#pixQr'), { text: o.pixCode, width: 196, height: 196, correctLevel: window.QRCode.CorrectLevel.M }); else setTimeout(draw, 300); };
        draw();
        $('#copyPix').onclick = async () => {
          try { await navigator.clipboard.writeText(o.pixCode); } catch (e) { $('#pixCode').select(); document.execCommand('copy'); }
          toast('Código Pix copiado ✦');
        };
      }
    },
  };

  /* ---------------- busca ---------------- */
  function openSearch() {
    openPanel($('#searchSheet'));
    const inp = $('#bigSearch');
    inp.value = '';
    renderSearch('');
    setTimeout(() => inp.focus(), 80);
  }
  function renderSearch(q) {
    const n = norm(q);
    const list = (n ? S.products.filter((p) => norm(p.name + ' ' + p.brand + ' ' + catName(p.category)).includes(n)) : S.products.filter((p) => p.featured)).slice(0, 8);
    $('#searchResults').innerHTML = list.length
      ? (n ? '' : '<div style="padding:8px 14px;color:var(--dim);font-size:12px;letter-spacing:.14em;text-transform:uppercase">Em alta</div>') + list.map((p) => `<a class="sr-item" href="#/p/${esc(p.slug)}"><img src="${img(p.images[0])}" alt=""><div><small>${esc(p.brand || catName(p.category))}</small><div>${esc(p.name)}</div></div><b>${brl(p.price)}</b></a>`).join('')
      : '<div class="empty" style="border:0">Nenhum produto encontrado.</div>';
  }
  $('#searchBtn').addEventListener('click', openSearch);
  $('#bigSearch').addEventListener('input', (e) => renderSearch(e.target.value));
  $('#searchResults').addEventListener('click', (e) => { if (e.target.closest('.sr-item')) closePanel($('#searchSheet')); });
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); } });

  /* ---------------- rastreio e políticas ---------------- */
  const STATUS = { novo: 'Pedido recebido', aguardando_pagamento: 'Aguardando pagamento', pago: 'Pagamento confirmado', enviado: 'A caminho', entregue: 'Entregue', cancelado: 'Cancelado' };
  function openTrack() {
    $('#infoPanel').innerHTML = `<div class="sheet-head"><h3>Acompanhar pedido</h3><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <div class="co-body"><form class="form" id="trackForm"><label class="c3">Número do pedido<input name="id" placeholder="DD1001" required></label><label class="c3">WhatsApp usado na compra<input name="phone" inputmode="tel" placeholder="(11) 99999-9999" required></label></form>
      <div id="trackOut" style="margin-top:18px"></div></div>
      <div class="co-foot"><span></span><button class="btn btn-gold" id="trackGo">Consultar</button></div>`;
    $('#trackGo').onclick = async () => {
      const f = $('#trackForm');
      const id = f.id.value.trim().toUpperCase().replace(/^#/, '');
      try {
        const { order: o } = await api.get(`orders/${encodeURIComponent(id)}?phone=${encodeURIComponent(f.phone.value)}`);
        const flow = ['novo', 'pago', 'enviado', 'entregue'];
        const at = o.status === 'aguardando_pagamento' ? 0 : flow.indexOf(o.status);
        $('#trackOut').innerHTML = `<div class="co-summary"><b style="font-size:18px">${esc(STATUS[o.status] || o.status)}</b>
          <div style="color:var(--muted);font-size:13px;margin:4px 0 14px">Pedido #${esc(o.id)} · ${new Date(o.createdAt).toLocaleDateString('pt-BR')} · ${brl(o.total)}</div>
          ${o.status === 'cancelado' ? '' : `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${flow.map((st, i) => `<div style="height:4px;border-radius:2px;background:${i <= at ? 'var(--gold)' : 'var(--line-2)'}"></div>`).join('')}</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;font-size:11px;color:var(--dim);margin-top:6px">${flow.map((st) => `<span>${STATUS[st]}</span>`).join('')}</div>`}
          ${o.tracking ? `<div style="margin-top:16px">Código de rastreio: <b class="gold-text">${esc(o.tracking)}</b> <a class="link-arrow" style="margin-left:8px" target="_blank" rel="noopener" href="https://www.17track.net/pt/track?nums=${encodeURIComponent(o.tracking)}">Rastrear →</a></div>` : ''}</div>`;
      } catch (e) { $('#trackOut').innerHTML = `<div class="err-msg">${esc(e.message)}</div>`; }
    };
    openPanel($('#infoSheet'));
  }
  $('#trackBtn').addEventListener('click', openTrack);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-track]')) openTrack();
    const pol = e.target.closest('[data-policy]');
    if (pol) {
      const titles = { troca: 'Trocas e devoluções', garantia: 'Garantia', prazo: 'Prazos de entrega' };
      $('#infoPanel').innerHTML = `<div class="sheet-head"><h3>${titles[pol.dataset.policy]}</h3><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div><div class="co-body"><p style="color:var(--muted);margin:0">${esc(S.settings.policies[pol.dataset.policy])}</p></div>`;
      openPanel($('#infoSheet'));
    }
  });

  /* ---------------- rotas e animações ---------------- */
  function route() {
    const m = location.hash.match(/^#\/p\/(.+)$/);
    if (m) {
      $$('.sheet.on, .drawer.on').forEach((x) => { if (x.id !== 'productSheet') closePanel(x); });
      openProduct(decodeURIComponent(m[1]));
    } else if ($('#productSheet').classList.contains('on')) closePanel($('#productSheet'));
  }
  window.addEventListener('hashchange', route);

  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 }) : null;
  function watchReveal() { $$('.reveal:not(.in)').forEach((el) => (io ? io.observe(el) : el.classList.add('in'))); }

  async function init() {
    $('#grid').innerHTML = Array.from({ length: 8 }, () => '<div class="skeleton" style="aspect-ratio:4/5"></div>').join('');
    try {
      S = await api.get('store');
    } catch (e) {
      $('#grid').innerHTML = `<div class="empty" style="grid-column:1/-1"><b>Não foi possível carregar a loja</b>${esc(e.message)}</div>`;
      return;
    }
    renderChrome(); renderStage(); renderCats(); renderRail(); renderFilters(); renderGrid();
    Cart.badge();
    watchReveal();
    route();
    if (api.isDemo) document.body.insertAdjacentHTML('beforeend', '<div class="demo-flag">Modo demonstração · <a href="admin.html">abrir painel</a></div>');
  }
  init();
})();

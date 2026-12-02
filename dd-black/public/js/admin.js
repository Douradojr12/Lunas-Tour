/* D&D Black — painel administrativo. */
(function () {
  'use strict';
  const core = window.DDCore;
  const api = window.DDApi;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = core.brl;
  const img = (u) => esc(api.asset(u));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const CUR = { BRL: 'R$', CNY: '¥', USD: 'US$' };
  const STATUS = {
    novo: ['Novo', 'gold'], aguardando_pagamento: ['Aguardando pagamento', 'warn'], pago: ['Pago', 'ok'],
    enviado: ['Enviado', 'ok'], entregue: ['Entregue', ''], cancelado: ['Cancelado', 'bad'],
  };
  const PAY = { pix: 'Pix', card: 'Cartão', whatsapp: 'WhatsApp' };

  let D = null; // { settings, products, orders, categories }
  let ME = {};

  function toast(msg, bad) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.style.background = bad ? '#e0565b' : '#fff';
    t.style.color = bad ? '#fff' : '#000';
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), bad ? 4200 : 2400);
  }
  const catName = (id) => (core.CATEGORIES.find((c) => c.id === id) || {}).name || id;
  const fmtDate = (s) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const waTo = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '').replace(/^(?!55)/, '55')}?text=${encodeURIComponent(text)}`;

  async function load() {
    D = await api.get('admin/data');
    $('#navCount').textContent = D.products.length;
    const pending = D.orders.filter((o) => o.status === 'novo' || o.status === 'aguardando_pagamento').length;
    $('#navOrders').textContent = pending || '';
  }

  /* ================= LOGIN ================= */
  async function boot() {
    await api.detect();
    try {
      ME = await api.get('admin/me');
      await showApp();
    } catch (e) {
      if (e.status === 401 || /login/i.test(e.message)) showLogin();
      else { showLogin(); $('#loginErr').textContent = e.message; }
    }
  }
  function showLogin() {
    $('#login').hidden = false;
    $('#app').hidden = true;
    $('#loginHint').textContent = api.isDemo ? 'Modo demonstração: digite qualquer senha.' : 'A senha inicial aparece no terminal quando o servidor inicia.';
    if (!api.isDemo) api.get('admin/hint').then((h) => {
      if (h.initial) { $('#loginHint').innerHTML = `Primeiro acesso neste computador. Senha inicial: <b class="gold-text" style="font-size:15px">${esc(h.initial)}</b> (troque depois em Configurações)`; $('#loginForm').password.value = h.initial; }
    }).catch(() => {});
    setTimeout(() => $('#loginForm').password.focus(), 50);
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginErr').textContent = '';
    try {
      await api.post('admin/login', { password: e.target.password.value });
      ME = await api.get('admin/me');
      await showApp();
    } catch (err) { $('#loginErr').textContent = err.message; }
  });
  $('#logoutBtn').addEventListener('click', async () => { await api.post('admin/logout'); location.reload(); });

  async function showApp() {
    await load();
    $('#login').hidden = true;
    $('#app').hidden = false;
    route();
  }

  /* ================= ROTAS ================= */
  const VIEWS = { painel: viewDash, produtos: viewProducts, importar: viewImport, pedidos: viewOrders, config: viewConfig };
  const TITLES = { painel: 'Painel', produtos: 'Produtos', importar: 'Importar', pedidos: 'Pedidos', config: 'Configurações' };
  function route() {
    const v = (location.hash.slice(1) || 'painel').split('/')[0];
    const fn = VIEWS[v] || viewDash;
    $$('.side nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === v));
    $('#topTitle').textContent = TITLES[v] || '';
    $('#side').classList.remove('open');
    window.scrollTo(0, 0);
    fn($('#view'));
  }
  window.addEventListener('hashchange', () => { if (!$('#app').hidden) route(); });
  $('#sideBtn').addEventListener('click', () => $('#side').classList.toggle('open'));

  /* ================= GAVETA ================= */
  function openDrawer(html) {
    const d = $('#drawer');
    d.innerHTML = html;
    d.classList.add('on');
    d.setAttribute('aria-hidden', 'false');
    $('#scrim').classList.add('on');
    document.body.style.overflow = 'hidden';
    const b = $('.body', d); if (b) b.scrollTop = 0;
    return d;
  }
  function closeDrawer() {
    $('#drawer').classList.remove('on');
    $('#drawer').setAttribute('aria-hidden', 'true');
    $('#scrim').classList.remove('on');
    document.body.style.overflow = '';
  }
  $('#scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) closeDrawer(); });
  const X = '<button class="icon-btn" data-x aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';

  /* ================= PAINEL ================= */
  function viewDash(el) {
    const s = D.settings;
    const paid = D.orders.filter((o) => ['pago', 'enviado', 'entregue'].includes(o.status));
    const revenue = paid.reduce((t, o) => t + o.total, 0);
    const waiting = D.orders.filter((o) => o.status === 'aguardando_pagamento' || o.status === 'novo');
    const active = D.products.filter((p) => p.active).length;
    const ticket = paid.length ? revenue / paid.length : 0;
    const checks = [
      [!!String(s.whatsapp).replace(/\D/g, '') && s.whatsapp !== '5511999999999', 'Cadastrar seu WhatsApp', 'config'],
      [!!s.payment.pix.key, 'Cadastrar a chave Pix', 'config'],
      [!ME.mustChange, 'Trocar a senha inicial do painel', 'config'],
      [D.products.some((p) => p.source && p.source.type !== 'manual'), 'Importar seus primeiros produtos', 'importar'],
      [!!(s.integrations && (s.integrations.hasDiscordToken || s.integrations.discordToken)), 'Conectar o bot do Discord (opcional)', 'config'],
    ];
    el.innerHTML = `
      <div class="page-head"><div><h1>Olá, <span class="gold-text">chefe</span></h1><p>Resumo da ${esc(s.storeName)} hoje, ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}.</p></div>
        <div class="acts"><a class="btn btn-ghost sm" href="#importar">Importar produtos</a><button class="btn btn-gold sm" data-new>+ Novo produto</button></div></div>
      ${api.isDemo ? '<div class="notice info" style="margin:0 0 16px">Você está no <b>modo demonstração</b>: tudo fica salvo só neste navegador. Rode o servidor (<code>npm start</code>) para usar de verdade e importar do Yupoo/Discord.</div>' : ''}
      <div class="kpis">
        <div class="kpi hl"><span>Faturamento</span><b class="gold-text">${brl(revenue)}</b><small>${paid.length} pedidos pagos</small></div>
        <div class="kpi"><span>Aguardando</span><b>${waiting.length}</b><small>${brl(waiting.reduce((t, o) => t + o.total, 0))} em aberto</small></div>
        <div class="kpi"><span>Ticket médio</span><b>${brl(ticket)}</b><small>por pedido pago</small></div>
        <div class="kpi"><span>Produtos ativos</span><b>${active}</b><small>${D.products.length - active} ocultos · ${D.products.filter((p) => p.soldOut).length} esgotados</small></div>
      </div>
      <div class="dash">
        <div class="tbl-wrap">
          <div class="tbl-tools"><b style="flex:1">Últimos pedidos</b><a class="mini" href="#pedidos">Ver todos</a></div>
          ${D.orders.length ? `<table class="tbl"><tbody>${D.orders.slice(0, 7).map(orderRow).join('')}</tbody></table>` : '<div class="empty-box"><b>Nenhum pedido ainda</b>Quando alguém comprar na loja, aparece aqui.</div>'}
        </div>
        <div>
          <div class="panel-box"><h3>Ações rápidas</h3><p class="sub">Coloque produtos no ar em segundos.</p>
            <div class="quick">
              <a href="#importar/yupoo"><span class="qi">Y</span><span><b>Importar do Yupoo</b><small>Cole o link da loja ou do álbum</small></span></a>
              <a href="#importar/discord"><span class="qi">#</span><span><b>Importar do Discord</b><small>Puxa fotos e textos do seu canal</small></span></a>
              <button data-new><span class="qi">+</span><span><b>Cadastrar manualmente</b><small>Envie fotos do celular ou computador</small></span></button>
            </div>
          </div>
          <div class="panel-box"><h3>Primeiros passos</h3>
            <div class="checklist">${checks.map(([ok, t, v]) => `<div class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : ''}</i><a href="#${v}">${t}</a></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
    $$('[data-new]', el).forEach((b) => (b.onclick = () => editProduct(null)));
    bindOrderRows(el);
  }

  /* ================= PRODUTOS ================= */
  const PF = { q: '', cat: '', status: '', sel: new Set() };
  function viewProducts(el) {
    el.innerHTML = `
      <div class="page-head"><div><h1>Produtos</h1><p>${D.products.length} cadastrados · clique em um produto para editar.</p></div>
        <div class="acts"><a class="btn btn-ghost sm" href="#importar">Importar</a><button class="btn btn-gold sm" id="newP">+ Novo produto</button></div></div>
      <div class="tbl-wrap">
        <div class="tbl-tools">
          <input class="in grow" id="pq" placeholder="Buscar por nome ou marca…" value="${esc(PF.q)}">
          <select class="in" id="pcat" style="width:160px"><option value="">Todas categorias</option>${core.CATEGORIES.map((c) => `<option value="${c.id}" ${PF.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
          <select class="in" id="pst" style="width:160px">${[['', 'Todos'], ['on', 'Ativos'], ['off', 'Ocultos'], ['feat', 'Em destaque'], ['out', 'Esgotados']].map(([v, n]) => `<option value="${v}" ${PF.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        <div id="bulk"></div>
        <div id="ptable"></div>
      </div>`;
    $('#newP').onclick = () => editProduct(null);
    const demoIds = D.products.filter((p) => (p.images || []).some((u) => String(u).startsWith('img/demo/'))).map((p) => p.id);
    if (demoIds.length) {
      $('.page-head .acts', el).insertAdjacentHTML('afterbegin', `<button class="btn btn-ghost sm" id="rmDemo">Remover ${demoIds.length} produtos de exemplo</button>`);
      $('#rmDemo').onclick = async () => {
        if (!confirm(`Excluir os ${demoIds.length} produtos de exemplo da D&D Black? Seus produtos importados ficam.`)) return;
        const r = await api.post('admin/products-bulk', { ids: demoIds, action: 'delete' });
        D.products = r.products; $('#navCount').textContent = D.products.length;
        toast('Produtos de exemplo removidos'); viewProducts(el);
      };
    }
    $('#pq').oninput = (e) => { PF.q = e.target.value; drawTable(); };
    $('#pcat').onchange = (e) => { PF.cat = e.target.value; drawTable(); };
    $('#pst').onchange = (e) => { PF.status = e.target.value; drawTable(); };
    drawTable();
  }
  function productList() {
    const q = PF.q.toLowerCase();
    return D.products.filter((p) => (!q || (p.name + ' ' + p.brand).toLowerCase().includes(q)) && (!PF.cat || p.category === PF.cat) &&
      (!PF.status || (PF.status === 'on' && p.active) || (PF.status === 'off' && !p.active) || (PF.status === 'feat' && p.featured) || (PF.status === 'out' && p.soldOut)));
  }
  function drawTable() {
    const list = productList();
    PF.sel.forEach((id) => { if (!D.products.some((p) => p.id === id)) PF.sel.delete(id); });
    const allOn = list.length && list.every((p) => PF.sel.has(p.id));
    $('#ptable').innerHTML = list.length ? `<table class="tbl"><thead><tr><th style="width:36px"><input type="checkbox" id="selAll" ${allOn ? 'checked' : ''} aria-label="Selecionar todos"></th><th></th><th>Produto</th><th class="hide-m">Categoria</th><th>Preço</th><th class="hide-m">Status</th></tr></thead><tbody>
      ${list.map((p) => `<tr data-id="${p.id}"><td><input type="checkbox" data-sel="${p.id}" ${PF.sel.has(p.id) ? 'checked' : ''} aria-label="Selecionar"></td>
        <td style="width:66px">${p.images[0] ? `<img class="thumb" src="${img(p.images[0])}" alt="" loading="lazy">` : '<div class="thumb"></div>'}</td>
        <td class="name"><b>${esc(p.name)}</b><small>${esc(p.brand || '—')} · ${p.sizes.length} tamanhos · ${p.images.length} fotos${p.source && p.source.type !== 'manual' ? ' · via ' + esc(p.source.type) : ''}</small></td>
        <td class="hide-m">${esc(catName(p.category))}</td>
        <td class="num"><b>${brl(p.price)}</b>${p.compareAt > p.price ? `<br><small style="color:var(--dim);text-decoration:line-through">${brl(p.compareAt)}</small>` : ''}</td>
        <td class="hide-m"><div class="row-gap">${p.active ? '<span class="st ok">Ativo</span>' : '<span class="st">Oculto</span>'}${p.featured ? '<span class="st gold">Destaque</span>' : ''}${p.soldOut ? '<span class="st bad">Esgotado</span>' : ''}</div></td></tr>`).join('')}
      </tbody></table>` : `<div class="empty-box"><b>Nenhum produto encontrado</b>${D.products.length ? 'Ajuste os filtros.' : 'Comece importando do Yupoo ou do Discord.'}</div>`;
    drawBulk();
    const t = $('#ptable');
    t.onclick = (e) => {
      const cb = e.target.closest('[data-sel]');
      if (cb) { cb.checked ? PF.sel.add(cb.dataset.sel) : PF.sel.delete(cb.dataset.sel); drawBulk(); return; }
      if (e.target.id === 'selAll') { list.forEach((p) => (e.target.checked ? PF.sel.add(p.id) : PF.sel.delete(p.id))); drawTable(); return; }
      const tr = e.target.closest('tr[data-id]');
      if (tr && !e.target.closest('input')) editProduct(D.products.find((p) => p.id === tr.dataset.id));
    };
  }
  function drawBulk() {
    const n = PF.sel.size;
    $('#bulk').innerHTML = n ? `<div class="bulk"><b>${n} selecionado${n > 1 ? 's' : ''}</b>
      <button class="mini" data-b="activate">Ativar</button><button class="mini" data-b="deactivate">Ocultar</button>
      <button class="mini" data-b="feature">Destacar</button><button class="mini" data-b="unfeature">Tirar destaque</button>
      <button class="mini" data-b="soldout">Esgotado</button><button class="mini" data-b="available">Disponível</button>
      <button class="mini" data-b="price-percent">Reajustar preço %</button>
      <select class="mini" data-b="category" style="background:var(--card)"><option value="">Mover para…</option>${core.CATEGORIES.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
      <button class="mini danger" data-b="delete">Excluir</button></div>` : '';
    $$('#bulk [data-b]').forEach((b) => {
      const run = async (value) => {
        const action = b.dataset.b;
        if (action === 'delete' && !confirm(`Excluir ${n} produto(s)? Essa ação não pode ser desfeita.`)) return;
        try {
          const r = await api.post('admin/products-bulk', { ids: [...PF.sel], action, value });
          D.products = r.products;
          if (action === 'delete') PF.sel.clear();
          $('#navCount').textContent = D.products.length;
          drawTable();
          toast('Produtos atualizados ✦');
        } catch (e) { toast(e.message, true); }
      };
      if (b.tagName === 'SELECT') b.onchange = () => b.value && run(b.value);
      else b.onclick = () => {
        if (b.dataset.b === 'price-percent') {
          const v = prompt('Reajustar preço em quantos %? (ex.: 10 para aumentar, -15 para baixar)');
          if (v && !isNaN(Number(v.replace(',', '.')))) run(Number(v.replace(',', '.')));
        } else run();
      };
    });
  }

  /* ---------- editor de produto ---------- */
  function compressImage(file, max = 1600, q = 0.86) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const scale = Math.min(1, max / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.round(im.width * scale); c.height = Math.round(im.height * scale);
          const g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(im, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', api.isDemo ? 0.72 : q));
        };
        im.onerror = () => reject(new Error('Não consegui ler essa imagem.'));
        im.src = fr.result;
      };
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(file);
    });
  }

  function editProduct(p) {
    const isNew = !p;
    const ed = p ? clone(p) : { name: '', brand: '', category: 'tenis', price: 0, compareAt: 0, cost: null, sizes: core.DEFAULT_SIZES.tenis.slice(), images: [], description: '', active: true, featured: false, soldOut: false, badge: '', leadTime: '' };
    const brands = [...new Set(D.products.map((x) => x.brand).concat(core.BRANDS).filter(Boolean))].sort();
    const d = openDrawer(`
      <header><h3>${isNew ? 'Novo produto' : 'Editar produto'}</h3>${X}</header>
      <div class="body">
        <div class="fgrid">
          <div class="sec-t">Fotos</div>
          <div class="flabel"><div class="drop" id="drop"><div class="pics" id="pics"></div></div><span class="hint">Arraste fotos para cá, cole com Ctrl+V ou clique em “+”. Arraste as miniaturas para mudar a ordem — a primeira é a capa.</span></div>
          <div class="sec-t">Informações</div>
          <label>Nome do produto<input class="in" id="fName" value="${esc(ed.name)}" placeholder="Ex.: Tênis Phantom Low Black"></label>
          <label class="c3">Marca<input class="in" id="fBrand" list="brandList" value="${esc(ed.brand)}"><datalist id="brandList">${brands.map((b) => `<option value="${esc(b)}">`).join('')}</datalist></label>
          <label class="c3">Categoria<select class="in" id="fCat">${core.CATEGORIES.map((c) => `<option value="${c.id}" ${ed.category === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
          <div class="sec-t">Preço</div>
          <label class="c2">Preço de venda (R$)<input class="in" id="fPrice" inputmode="decimal" value="${ed.price ? ed.price.toFixed(2).replace('.', ',') : ''}"></label>
          <label class="c2">Preço “de” (riscado)<input class="in" id="fCompare" inputmode="decimal" value="${ed.compareAt ? ed.compareAt.toFixed(2).replace('.', ',') : ''}" placeholder="opcional"></label>
          <label class="c2">Custo no fornecedor<div class="row-gap" style="flex-wrap:nowrap"><select class="in" id="fCur" style="width:84px">${Object.keys(CUR).map((c) => `<option ${ed.cost && ed.cost.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select><input class="in" id="fCost" inputmode="decimal" value="${ed.cost ? ed.cost.value : ''}" placeholder="opcional"></div></label>
          <div class="price-calc" id="calc"></div>
          <div class="sec-t">Tamanhos</div>
          <div class="flabel"><div class="row-gap" style="margin-bottom:8px"><button class="mini" data-preset="tenis">Tênis 34–44</button><button class="mini" data-preset="tenis2">Tênis 38–44</button><button class="mini" data-preset="roupas">Roupas P–XG</button><button class="mini" data-preset="acessorios">Tamanho único</button><button class="mini" data-preset="none">Limpar</button></div>
            <div class="size-chips" id="sizes"></div>
            <div class="row-gap" style="margin-top:8px"><input class="in sm" id="sizeAdd" placeholder="Adicionar tamanho(s): 45, 46 ou 33-36" style="max-width:300px"><button class="mini" id="sizeAddBtn">Adicionar</button></div></div>
          <div class="sec-t">Exibição</div>
          <label class="c3">Selo (aparece no card)<input class="in" id="fBadge" value="${esc(ed.badge)}" placeholder="Ex.: Lançamento, Últimas unidades" list="badgeList"><datalist id="badgeList"><option value="Lançamento"><option value="Mais vendido"><option value="Exclusivo"><option value="Edição limitada"><option value="Últimas unidades"><option value="Pronta entrega"></datalist></label>
          <label class="c3">Prazo específico (opcional)<input class="in" id="fLead" value="${esc(ed.leadTime)}" placeholder="Ex.: Pronta entrega – 3 a 7 dias"></label>
          <div class="flabel row-gap" style="gap:22px">
            <label class="switch"><input type="checkbox" id="fActive" ${ed.active ? 'checked' : ''}><i></i>Visível na loja</label>
            <label class="switch"><input type="checkbox" id="fFeat" ${ed.featured ? 'checked' : ''}><i></i>Em destaque</label>
            <label class="switch"><input type="checkbox" id="fOut" ${ed.soldOut ? 'checked' : ''}><i></i>Esgotado</label>
          </div>
          <label>Descrição<textarea class="in" id="fDesc" rows="5" placeholder="Material, detalhes, dicas de tamanho…">${esc(ed.description)}</textarea></label>
          ${ed.source && ed.source.url ? `<div class="flabel">Origem: <a href="${esc(ed.source.url)}" target="_blank" rel="noopener" style="color:var(--gold);word-break:break-all">${esc(ed.source.url)}</a></div>` : ''}
        </div>
      </div>
      <div class="foot">
        <div class="row-gap">${isNew ? '' : '<button class="mini danger" id="delP">Excluir</button><button class="mini" id="dupP">Duplicar</button>'}${!isNew && ed.active ? `<a class="mini" style="display:inline-grid;place-items:center" target="_blank" href="./#/p/${esc(ed.slug)}">Ver na loja ↗</a>` : ''}</div>
        <div class="row-gap"><button class="btn btn-ghost sm" data-x>Cancelar</button><button class="btn btn-gold sm" id="saveP">Salvar produto</button></div>
      </div>`);

    // fotos
    let dragFrom = null;
    const drawPics = () => {
      $('#pics', d).innerHTML = ed.images.map((u, i) => `<div class="pic" draggable="true" data-i="${i}">${u === '…' ? '' : `<img src="${img(u)}" alt="">`}${i === 0 ? '<span class="cover">Capa</span>' : ''}<button class="x" data-rm="${i}" aria-label="Remover">×</button></div>`).join('') +
        '<div class="pic add" id="addPic" role="button" tabindex="0"><span><b>+</b>Adicionar</span></div>';
    };
    drawPics();
    const addFiles = async (files) => {
      files = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      const pics = $('#pics', d);
      for (const f of files) {
        const ph = document.createElement('div'); ph.className = 'pic loading';
        pics.insertBefore(ph, $('#addPic', d));
        try {
          const dataUrl = await compressImage(f);
          const { url } = await api.post('admin/upload', { dataUrl });
          ed.images.push(url);
        } catch (e) { toast(e.message, true); }
        ph.remove();
      }
      drawPics();
    };
    $('#pics', d).addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { ed.images.splice(+rm.dataset.rm, 1); drawPics(); return; }
      if (e.target.closest('#addPic')) { const fp = $('#filePick'); fp.value = ''; fp.onchange = () => addFiles(fp.files); fp.click(); }
    });
    $('#pics', d).addEventListener('dragstart', (e) => { const p2 = e.target.closest('.pic[data-i]'); if (p2) { dragFrom = +p2.dataset.i; p2.classList.add('dragging'); } });
    $('#pics', d).addEventListener('dragend', () => { dragFrom = null; drawPics(); });
    $('#pics', d).addEventListener('dragover', (e) => {
      e.preventDefault();
      const over = e.target.closest('.pic[data-i]');
      if (dragFrom != null && over && +over.dataset.i !== dragFrom) {
        const to = +over.dataset.i;
        const [m] = ed.images.splice(dragFrom, 1);
        ed.images.splice(to, 0, m);
        dragFrom = to;
        drawPics();
        $(`.pic[data-i="${to}"]`, d).classList.add('dragging');
      }
    });
    const drop = $('#drop', d);
    drop.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); drop.classList.add('over'); } });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); } });
    const onPaste = (e) => { if (!$('#drawer').classList.contains('on')) return; const fs = Array.from(e.clipboardData.files || []); if (fs.length) { e.preventDefault(); addFiles(fs); } };
    document.addEventListener('paste', onPaste);
    const obs = new MutationObserver(() => { if (!d.classList.contains('on')) { document.removeEventListener('paste', onPaste); obs.disconnect(); } });
    obs.observe(d, { attributes: true, attributeFilter: ['class'] });

    // preço sugerido
    const num = (v) => Number(String(v || '').replace(/\./g, (m, i, s) => (s.indexOf(',') > -1 ? '' : m)).replace(',', '.')) || 0;
    const drawCalc = () => {
      const cost = num($('#fCost', d).value);
      const cur = $('#fCur', d).value;
      const pr = D.settings.pricing;
      if (!cost) { $('#calc', d).innerHTML = `Dica: informe o custo no fornecedor (¥, US$ ou R$) e o painel sugere o preço com sua margem de <b>${pr.markup}%</b>.`; return; }
      const sug = core.salePrice(cost, cur, pr);
      const costBrl = cost * (pr.rates[cur] || 1);
      const profit = num($('#fPrice', d).value) - costBrl;
      $('#calc', d).innerHTML = `Custo ≈ <b>${brl(costBrl)}</b> · Preço sugerido: <b>${brl(sug)}</b> <button class="mini" id="useSug">Usar</button>${num($('#fPrice', d).value) ? ` · Lucro bruto atual: <b style="color:${profit > 0 ? 'var(--ok)' : 'var(--bad)'}">${brl(profit)}</b>` : ''}`;
      $('#useSug', d).onclick = () => { $('#fPrice', d).value = sug.toFixed(2).replace('.', ','); drawCalc(); };
    };
    ['#fCost', '#fCur', '#fPrice'].forEach((s) => $(s, d).addEventListener('input', drawCalc));
    drawCalc();

    // tamanhos
    const drawSizes = () => {
      const base = core.DEFAULT_SIZES[$('#fCat', d).value] || [];
      const all = [...new Set(base.concat(ed.sizes))];
      $('#sizes', d).innerHTML = all.map((z) => `<button class="${ed.sizes.includes(z) ? 'on' : ''}" data-z="${esc(z)}">${esc(z)}</button>`).join('');
    };
    drawSizes();
    $('#fCat', d).onchange = drawSizes;
    $('#sizes', d).onclick = (e) => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      const z = b.dataset.z;
      ed.sizes = ed.sizes.includes(z) ? ed.sizes.filter((x) => x !== z) : ed.sizes.concat(z);
      const order = (s) => (isNaN(s) ? ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'Único'].indexOf(s) + 1000 : Number(s));
      ed.sizes.sort((a, c) => order(a) - order(c));
      drawSizes();
    };
    $$('[data-preset]', d).forEach((b) => (b.onclick = () => {
      const k = b.dataset.preset;
      ed.sizes = k === 'none' ? [] : k === 'tenis2' ? ['38', '39', '40', '41', '42', '43', '44'] : core.DEFAULT_SIZES[k].slice();
      drawSizes();
    }));
    const addSizes = () => {
      const v = $('#sizeAdd', d).value.trim(); if (!v) return;
      const r = v.match(/^(\d+)\s*-\s*(\d+)$/);
      const list = r ? Array.from({ length: Math.max(0, r[2] - r[1] + 1) }, (_, i) => String(+r[1] + i)) : v.split(/[,;\s]+/);
      list.filter(Boolean).forEach((z) => { if (!ed.sizes.includes(z)) ed.sizes.push(z); });
      $('#sizeAdd', d).value = '';
      drawSizes();
    };
    $('#sizeAddBtn', d).onclick = addSizes;
    $('#sizeAdd', d).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addSizes(); } };

    const collect = () => Object.assign(ed, {
      name: $('#fName', d).value.trim(), brand: $('#fBrand', d).value.trim(), category: $('#fCat', d).value,
      price: num($('#fPrice', d).value), compareAt: num($('#fCompare', d).value),
      cost: num($('#fCost', d).value) ? { value: num($('#fCost', d).value), currency: $('#fCur', d).value } : null,
      badge: $('#fBadge', d).value.trim(), leadTime: $('#fLead', d).value.trim(), description: $('#fDesc', d).value,
      active: $('#fActive', d).checked, featured: $('#fFeat', d).checked, soldOut: $('#fOut', d).checked,
    });
    $('#saveP', d).onclick = async () => {
      collect();
      if (!ed.name) { toast('Dê um nome ao produto', true); $('#fName', d).focus(); return; }
      if (!ed.price) { toast('Informe o preço de venda', true); $('#fPrice', d).focus(); return; }
      if (!ed.images.length) { toast('Adicione pelo menos uma foto', true); return; }
      try {
        const btn = $('#saveP', d); btn.disabled = true; btn.textContent = 'Salvando…';
        const r = isNew ? await api.post('admin/products', ed) : await api.put('admin/products/' + ed.id, ed);
        if (isNew) D.products.unshift(r.product); else D.products[D.products.findIndex((x) => x.id === ed.id)] = r.product;
        $('#navCount').textContent = D.products.length;
        closeDrawer(); toast('Produto salvo ✦'); route();
      } catch (e) { toast(e.message, true); $('#saveP', d).disabled = false; $('#saveP', d).textContent = 'Salvar produto'; }
    };
    if (!isNew) {
      $('#delP', d).onclick = async () => {
        if (!confirm(`Excluir "${ed.name}"?`)) return;
        await api.del('admin/products/' + ed.id);
        D.products = D.products.filter((x) => x.id !== ed.id);
        $('#navCount').textContent = D.products.length;
        closeDrawer(); toast('Produto excluído'); route();
      };
      $('#dupP', d).onclick = async () => {
        collect();
        const copy = Object.assign(clone(ed), { name: ed.name + ' (cópia)', active: false, source: { type: 'manual' } });
        delete copy.id; delete copy.slug;
        const r = await api.post('admin/products', copy);
        D.products.unshift(r.product);
        toast('Produto duplicado (oculto)'); editProduct(r.product);
      };
    }
    setTimeout(() => { if (isNew) $('#fName', d).focus(); }, 300);
  }

  /* ================= IMPORTAR ================= */
  const IMP = { tab: 'yupoo', list: null, sel: new Set(), review: [], busy: false, url: '', discord: null, channel: '' };
  const ICONS = {
    yupoo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
    discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15 15 0 0 0-5.4 0l-.5-1a16.6 16.6 0 0 0-4.1 1.3C2 9.2 1.3 13 1.6 16.8a16.7 16.7 0 0 0 5 2.5l1.1-1.7c-.6-.2-1.2-.5-1.7-.9l.4-.3a11.9 11.9 0 0 0 11.2 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.7a16.6 16.6 0 0 0 5-2.5c.4-4.4-.7-8.2-3.1-11.5zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>',
  };
  function viewImport(el) {
    const sub = location.hash.split('/')[1];
    if (sub === 'discord' || sub === 'yupoo') IMP.tab = sub;
    el.innerHTML = `
      <div class="page-head"><div><h1>Importar <span class="gold-text">produtos</span></h1><p>Puxe fotos, nomes e preços direto do seu fornecedor. Você revisa tudo antes de publicar.</p></div></div>
      <div class="tabs"><button data-tab="yupoo" class="${IMP.tab === 'yupoo' ? 'on' : ''}">${ICONS.yupoo} Yupoo</button><button data-tab="discord" class="${IMP.tab === 'discord' ? 'on' : ''}">${ICONS.discord} Discord</button></div>
      <div id="impSrc"></div>
      <div id="impList"></div>
      <div id="impReview"></div>`;
    $$('[data-tab]', el).forEach((b) => (b.onclick = () => { IMP.tab = b.dataset.tab; IMP.list = null; history.replaceState(null, '', '#importar/' + IMP.tab); viewImport(el); }));
    if (IMP.tab === 'yupoo') drawYupooSrc(); else drawDiscordSrc();
    drawList(); drawReview();
  }

  function drawYupooSrc() {
    $('#impSrc').innerHTML = `<div class="panel-box">
      <h3>Link do Yupoo</h3><p class="sub">Funciona com o link da loja inteira, de uma categoria ou de um álbum específico.</p>
      <form class="src-row" id="ySrc"><textarea class="in" name="url" rows="1" placeholder="https://sualoja.x.yupoo.com/albums  — ou cole vários links de álbuns, um por linha" required style="height:48px;min-height:48px;padding-top:13px;resize:vertical">${esc(IMP.url)}</textarea><button class="btn btn-gold">Buscar</button></form>
      ${api.isDemo ? '<div class="notice">A importação precisa do servidor rodando (<code>npm start</code>). No modo demonstração ela fica desativada.</div>' : ''}
      <details class="help"><summary>Como funciona?</summary><ol>
        <li>Abra o catálogo do fornecedor no Yupoo e copie o link da barra do navegador.</li>
        <li>Cole aqui. Se for a loja ou uma categoria, escolha os álbuns que quer; se for um álbum, ele vai direto para a revisão.</li>
        <li>O painel lê o título, as fotos e o preço (¥, US$ ou R$) e já calcula seu preço de venda com a margem definida em Configurações → Precificação.</li>
        <li>Revise nome, preço, tamanhos e fotos e clique em <b>Publicar</b>. As fotos são baixadas para o seu servidor, então não somem se o fornecedor apagar o álbum.</li>
      </ol></details></div>`;
    $('#ySrc').onsubmit = async (e) => {
      e.preventDefault();
      IMP.url = e.target.url.value.trim();
      const links = IMP.url.match(/https?:\/\/[^\s,;]+|[\w-]+\.x\.yupoo\.com\/[^\s,;]+/gi) || [];
      if (links.length > 1) {
        const albums = links.filter((u) => /\/albums\/\d+/.test(u));
        if (albums.length < links.length) toast('Com vários links, use só links de álbuns (…/albums/123456). Os outros foram ignorados.', true);
        await loadAlbums(albums, $('#ySrc button'), 'Buscar');
      } else await yupooScan(IMP.url, 1);
    };
    $('#ySrc').url.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ySrc').requestSubmit(); } });
  }
  async function loadAlbums(urls, btn, label) {
    if (!urls.length) return;
    btn.disabled = true;
    let done = 0;
    for (let i = 0; i < urls.length; i += 6) {
      btn.innerHTML = `<span class="spinner"></span> Lendo álbuns ${done}/${urls.length}`;
      try {
        const r = await api.post('admin/import/yupoo/albums', { urls: urls.slice(i, i + 6) });
        addAlbumsToReview(r.albums.filter((a) => !a.error));
        r.albums.filter((a) => a.error).forEach((a) => toast('Falha em um álbum: ' + a.error, true));
      } catch (e) { toast(e.message, true); }
      done = Math.min(urls.length, i + 6);
    }
    btn.disabled = false; btn.textContent = label;
    const rv = $('#impReview'); if (rv) rv.scrollIntoView({ behavior: 'smooth' });
  }
  async function yupooScan(url, page) {
    const btn = $('#ySrc button');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Buscando…';
    try {
      const r = await api.post('admin/import/yupoo', { url, page });
      if (r.kind === 'album') {
        addAlbumsToReview([r.album]);
        toast('Álbum carregado para revisão ✦');
      } else {
        IMP.list = r; IMP.sel.clear();
        drawList();
        if (!r.albums.length) toast('Nenhum álbum encontrado nessa página', true);
      }
    } catch (err) { toast(err.message, true); }
    btn.disabled = false; btn.textContent = 'Buscar';
  }
  function drawList() {
    const box = $('#impList');
    if (!box) return;
    const L = IMP.list;
    if (!L || IMP.tab !== 'yupoo') { box.innerHTML = ''; return; }
    const already = new Set(D.products.map((p) => p.source && p.source.url).filter(Boolean));
    box.innerHTML = `<div class="panel-box" style="margin-top:16px">
      <div class="row-gap" style="justify-content:space-between"><div><h3>${L.albums.length} álbuns · página ${L.page} de ${L.pages}</h3><p class="sub" style="margin:0">Toque para selecionar. Álbuns já importados aparecem marcados com ✓ importado.</p></div>
        <div class="row-gap"><button class="mini" id="selAllA">Selecionar todos</button><button class="mini" id="selNone">Limpar</button>
        ${L.page > 1 ? '<button class="mini" data-pg="-1">← Anterior</button>' : ''}${L.page < L.pages ? '<button class="mini" data-pg="1">Próxima →</button>' : ''}</div></div>
      ${L.categories && L.categories.length ? `<div class="cat-chips">${L.categories.slice(0, 30).map((c) => `<button class="mini" data-curl="${esc(c.url)}">${esc(c.name)}</button>`).join('')}</div>` : ''}
      <div class="albums">${L.albums.map((a) => `<div class="album${IMP.sel.has(a.url) ? ' on' : ''}" data-u="${esc(a.url)}"><span class="ck">✓</span>${a.count ? `<span class="n">${a.count} fotos</span>` : ''}<img src="${esc(api.imgProxy(a.cover))}" alt="" loading="lazy"><div class="t">${already.has(a.url) ? '<b style="color:var(--ok)">✓ importado</b> · ' : ''}${esc(a.title)}</div></div>`).join('')}</div>
      <div class="sticky-bar"><span class="info"><b>${IMP.sel.size}</b> selecionado(s)</span><button class="btn btn-gold sm" id="loadSel" ${IMP.sel.size ? '' : 'disabled'}>Carregar para revisão →</button></div></div>`;
    $('.albums', box).onclick = (e) => {
      const a = e.target.closest('.album'); if (!a) return;
      IMP.sel.has(a.dataset.u) ? IMP.sel.delete(a.dataset.u) : IMP.sel.add(a.dataset.u);
      a.classList.toggle('on');
      $('.sticky-bar .info b', box).textContent = IMP.sel.size;
      $('#loadSel').disabled = !IMP.sel.size;
    };
    $('#selAllA').onclick = () => { L.albums.forEach((a) => { if (!already.has(a.url)) IMP.sel.add(a.url); }); drawList(); };
    $('#selNone').onclick = () => { IMP.sel.clear(); drawList(); };
    $$('[data-pg]', box).forEach((b) => (b.onclick = () => yupooScan(IMP.url, L.page + +b.dataset.pg)));
    $$('[data-curl]', box).forEach((b) => (b.onclick = () => { IMP.url = b.dataset.curl; $('#ySrc').url.value = IMP.url; yupooScan(IMP.url, 1); }));
    $('#loadSel').onclick = async () => {
      const urls = [...IMP.sel];
      await loadAlbums(urls, $('#loadSel'), 'Carregar para revisão →');
      IMP.sel.clear();
      drawList();
    };
  }

  function makeDraft({ text, images, source, title }) {
    const dft = core.draftFromText(text);
    if (title) dft.name = core.cleanTitle(title);
    const pr = IMP.pricing || D.settings.pricing;
    const price = dft.cost ? core.salePrice(dft.cost.value, dft.cost.currency, pr) : 0;
    return {
      key: source.url || Math.random().toString(36), include: true,
      name: dft.name, brand: dft.brand, category: dft.category, sizes: dft.sizes, cost: dft.cost, price,
      compareAt: 0, description: '', images: images.map((im) => Object.assign({ on: true }, im)).slice(0, 15), source, raw: text,
      dup: D.products.some((p) => p.source && p.source.url === source.url),
    };
  }
  function addAlbumsToReview(albums) {
    for (const a of albums) {
      if (IMP.review.some((r) => r.key === a.url)) continue;
      IMP.review.push(makeDraft({ text: a.title + '\n' + (a.description || ''), title: a.title, images: a.images, source: { type: 'yupoo', url: a.url } }));
    }
    drawReview();
  }

  function drawDiscordSrc() {
    const s = D.settings.integrations || {};
    const hasToken = s.hasDiscordToken || !!s.discordToken;
    IMP.channel = IMP.channel || s.discordChannelId || '';
    $('#impSrc').innerHTML = `<div class="panel-box">
      <h3>Canal do Discord</h3><p class="sub">Cada mensagem com fotos vira um produto (o texto vira nome, preço e tamanhos). Em canais de fórum, cada post vira um produto.</p>
      ${hasToken ? '' : '<div class="notice" style="margin:0 0 14px">Primeiro conecte o bot: <a href="#config" style="text-decoration:underline">Configurações → Integrações</a>. O passo a passo está logo abaixo.</div>'}
      <form class="src-row" id="dSrc"><input class="in" name="channel" placeholder="Link ou ID do canal (ex.: https://discord.com/channels/123/456)" value="${esc(IMP.channel)}" required>
        <select class="in" name="limit" style="max-width:180px;height:48px"><option value="50">Últimas 50 msgs</option><option value="100" selected>Últimas 100 msgs</option><option value="200">Últimas 200 msgs</option><option value="500">Últimas 500 msgs</option></select>
        <button class="btn btn-gold">Buscar mensagens</button></form>
      ${api.isDemo ? '<div class="notice">A importação precisa do servidor rodando (<code>npm start</code>).</div>' : ''}
      ${IMP.discord && IMP.discord.warning ? `<div class="notice">${esc(IMP.discord.warning)}</div>` : ''}
      ${IMP.discord && IMP.discord.nextBefore ? '<div style="margin-top:12px"><button class="mini" id="dMore">Buscar mensagens mais antigas</button></div>' : ''}
      <details class="help"><summary>Como conectar o bot do Discord (5 minutos)</summary><ol>
        <li>Acesse <code>discord.com/developers/applications</code> → <b>New Application</b> → dê o nome “D&amp;D Importador”.</li>
        <li>No menu <b>Bot</b>: clique em <b>Reset Token</b>, copie o token e ative <b>Message Content Intent</b>.</li>
        <li>No menu <b>OAuth2 → URL Generator</b>: marque <code>bot</code> e as permissões <b>View Channels</b> e <b>Read Message History</b>. Abra o link gerado e adicione o bot ao seu servidor.</li>
        <li>Cole o token em <a href="#config" style="color:var(--gold)">Configurações → Integrações</a>.</li>
        <li>No Discord, clique com o botão direito no canal → <b>Copiar link do canal</b> e cole aqui.</li>
      </ol></details></div>`;
    const run = async (before) => {
      const f = $('#dSrc');
      IMP.channel = f.channel.value.trim();
      const btn = $('button', f);
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Lendo canal…';
      try {
        const r = await api.post('admin/import/discord', { channel: IMP.channel, limit: Number(f.limit.value), before });
        IMP.discord = r;
        let added = 0;
        for (const it of r.items) {
          if (IMP.review.some((x) => x.key === it.link)) continue;
          IMP.review.push(makeDraft({ text: it.text, images: it.images, source: { type: 'discord', url: it.link } }));
          added++;
        }
        toast(added ? `${added} produto(s) encontrados em #${esc(r.channelName)} ✦` : 'Nenhuma mensagem nova com fotos', !added);
        drawDiscordSrc(); drawReview();
      } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = 'Buscar mensagens'; }
    };
    $('#dSrc').onsubmit = (e) => { e.preventDefault(); IMP.discord = null; run(); };
    if ($('#dMore')) $('#dMore').onclick = () => run(IMP.discord.nextBefore);
  }

  const pr = () => IMP.pricing || (IMP.pricing = clone(D.settings.pricing));
  function drawReview() {
    const box = $('#impReview');
    if (!box) return;
    if (!IMP.review.length) { box.innerHTML = ''; return; }
    const n = IMP.review.filter((r) => r.include).length;
    box.innerHTML = `<div class="page-head" style="margin:34px 0 0"><div><h1 style="font-size:30px">Revisão · ${IMP.review.length}</h1><p>Ajuste o que precisar. Clique nas fotos para incluir ou excluir. O preço de venda vem do preço do Yupoo convertido com a sua margem.</p></div>
      <div class="acts"><button class="mini" id="rAll">Marcar todos</button><button class="mini danger" id="rClear">Limpar revisão</button></div></div>
      <div class="panel-box" style="margin-top:14px"><div class="row-gap" style="gap:14px;align-items:end">
        <label class="flabel" style="width:auto">Cotação ¥ → R$<input class="in sm" id="pxRate" inputmode="decimal" value="${String(pr().rates.CNY).replace('.', ',')}" style="width:100px"></label>
        <label class="flabel" style="width:auto">Margem %<input class="in sm" id="pxMarkup" inputmode="decimal" value="${pr().markup}" style="width:90px"></label>
        <label class="flabel" style="width:auto">Acréscimo R$<input class="in sm" id="pxFixed" inputmode="decimal" value="${pr().fixedAdd}" style="width:100px"></label>
        <button class="mini solid" id="rRecalc">Recalcular preços</button>
        <span style="width:1px;height:30px;background:var(--line-2)"></span>
        <label class="flabel" style="width:auto">Preço p/ os sem preço (R$)<input class="in sm" id="pxMissing" inputmode="decimal" placeholder="ex.: 399,90" style="width:130px"></label>
        <button class="mini" id="rMissing">Aplicar</button>
      </div><p class="sub" style="margin:10px 0 0">${IMP.review.filter((r) => r.cost).length} de ${IMP.review.length} vieram com preço do Yupoo. Exemplo: ¥ 300 → <b class="gold-text">${brl(core.salePrice(300, 'CNY', pr()))}</b>. Quer o preço do Yupoo só convertido? Use margem 0 e acréscimo 0.</p></div>
      <div class="review">${IMP.review.map((r, i) => `
        <div class="ritem${r.include ? '' : ' off'}" data-i="${i}">
          <div><input type="checkbox" class="chk" data-f="include" ${r.include ? 'checked' : ''} aria-label="Incluir"></div>
          <div>
            <div class="strip">${r.images.map((im, j) => `<button class="${im.on ? '' : 'no'}" data-img="${j}" title="Clique para ${im.on ? 'excluir' : 'incluir'}"><img src="${esc(api.imgProxy(im.preview || im.src))}" alt="" loading="lazy"></button>`).join('')}</div>
            <div class="fgrid">
              <label class="c6">Nome<input class="in sm" data-f="name" value="${esc(r.name)}"></label>
              <label class="c2">Marca<input class="in sm" data-f="brand" value="${esc(r.brand)}" list="brandList2"></label>
              <label class="c2">Categoria<select class="in sm" data-f="category">${core.CATEGORIES.map((c) => `<option value="${c.id}" ${r.category === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
              <label class="c2">Preço (R$)<input class="in sm" data-f="price" inputmode="decimal" value="${r.price ? r.price.toFixed(2).replace('.', ',') : ''}" placeholder="definir" style="${r.price ? '' : 'border-color:var(--warn)'}"></label>
              <label class="c6">Tamanhos (separados por vírgula)<input class="in sm" data-f="sizes" value="${esc(r.sizes.join(', '))}"></label>
              <label class="c3">Custo detectado<input class="in sm" data-f="cost" value="${r.cost ? CUR[r.cost.currency] + ' ' + r.cost.value : ''}" placeholder="ex.: ¥ 280"></label>
              <label class="c3">Preço “de” (opcional)<input class="in sm" data-f="compareAt" inputmode="decimal" value="${r.compareAt || ''}"></label>
            </div>
            <div class="src">${r.dup ? '<span style="color:var(--warn)">⚠ Já importado antes — será pulado</span>' : ''}<span>${r.images.filter((x) => x.on).length} fotos</span><a href="${esc(r.source.url)}" target="_blank" rel="noopener">Abrir original ↗</a></div>
            ${r.raw && r.raw.length > r.name.length + 3 ? `<div class="raw">${esc(r.raw.slice(0, 500))}</div>` : ''}
          </div>
        </div>`).join('')}</div>
      <datalist id="brandList2">${core.BRANDS.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
      <div class="sticky-bar">
        <span class="info"><b>${n}</b> de ${IMP.review.length} serão publicados · <label class="switch" style="margin-left:8px"><input type="checkbox" id="pubActive" ${D.settings.importDefaults.active ? 'checked' : ''}><i></i>Publicar já visível</label></span>
        <div class="row-gap"><div class="progress" id="prog" hidden><i style="width:0"></i></div><button class="btn btn-gold sm" id="doImport" ${n ? '' : 'disabled'}>Publicar ${n} produto(s)</button></div>
      </div>`;
    const reviewEl = $('.review', box);
    reviewEl.addEventListener('input', (e) => {
      const it = e.target.closest('.ritem'); if (!it) return;
      const r = IMP.review[+it.dataset.i];
      const f = e.target.dataset.f;
      if (f === 'name' || f === 'brand') r[f] = e.target.value;
      if (f === 'price' || f === 'compareAt') r[f] = Number(e.target.value.replace(/\./g, '').replace(',', '.')) || 0;
      if (f === 'sizes') r.sizes = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      if (f === 'cost') r.cost = core.parsePrice(e.target.value.replace(/^R\$/, 'R$ ').replace(/^US\$/, '$')) || (Number(e.target.value) ? { value: Number(e.target.value), currency: 'CNY' } : null);
    });
    reviewEl.addEventListener('change', (e) => {
      const it = e.target.closest('.ritem'); if (!it) return;
      const r = IMP.review[+it.dataset.i];
      if (e.target.dataset.f === 'category') r.category = e.target.value;
      if (e.target.dataset.f === 'include') { r.include = e.target.checked; drawReview(); }
      if (e.target.dataset.f === 'cost' && r.cost) { r.price = core.salePrice(r.cost.value, r.cost.currency, pr()); drawReview(); }
    });
    reviewEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-img]'); if (!b) return;
      const r = IMP.review[+b.closest('.ritem').dataset.i];
      const im = r.images[+b.dataset.img];
      im.on = !im.on;
      b.classList.toggle('no', !im.on);
    });
    $('#rAll').onclick = () => { IMP.review.forEach((r) => (r.include = !r.dup)); drawReview(); };
    const numv = (id) => Number(String($(id).value).replace(/\./g, (m, i, str) => (str.includes(',') ? '' : m)).replace(',', '.'));
    $('#rRecalc').onclick = () => {
      const p2 = pr();
      if (!isNaN(numv('#pxRate')) && numv('#pxRate') > 0) p2.rates.CNY = numv('#pxRate');
      if (!isNaN(numv('#pxMarkup'))) p2.markup = numv('#pxMarkup');
      if (!isNaN(numv('#pxFixed'))) p2.fixedAdd = numv('#pxFixed');
      IMP.review.forEach((r) => { if (r.cost) r.price = core.salePrice(r.cost.value, r.cost.currency, p2); });
      drawReview(); toast('Preços recalculados');
    };
    $('#rMissing').onclick = () => {
      const v = numv('#pxMissing');
      if (!v) { toast('Digite um preço', true); return; }
      let n2 = 0;
      IMP.review.forEach((r) => { if (!r.price) { r.price = v; n2++; } });
      drawReview(); toast(n2 + ' produto(s) receberam o preço');
    };
    $('#rClear').onclick = () => { if (confirm('Limpar todos os itens da revisão?')) { IMP.review = []; drawReview(); } };
    $('#doImport').onclick = doImport;
  }

  async function doImport() {
    const items = IMP.review.filter((r) => r.include);
    const missing = items.filter((r) => !r.price);
    if (missing.length) { toast(`${missing.length} produto(s) sem preço. Preencha antes de publicar.`, true); return; }
    const noImg = items.filter((r) => !r.images.some((x) => x.on));
    if (noImg.length) { toast('Há produto sem nenhuma foto selecionada.', true); return; }
    const active = $('#pubActive').checked;
    const btn = $('#doImport'); btn.disabled = true;
    const prog = $('#prog'); prog.hidden = false;
    let ok = 0; const errs = [];
    for (let i = 0; i < items.length; i += 2) {
      const chunk = items.slice(i, i + 2);
      btn.innerHTML = `<span class="spinner"></span> Baixando fotos ${i}/${items.length}`;
      try {
        const r = await api.post('admin/import/commit', {
          items: chunk.map((x) => ({ name: x.name, brand: x.brand, category: x.category, price: x.price, compareAt: x.compareAt, sizes: x.sizes, cost: x.cost, description: x.description, images: x.images.filter((m) => m.on).map((m) => m.src), source: x.source, active })),
        });
        ok += r.created.length;
        errs.push(...r.errors);
        chunk.forEach((x) => { const done = !r.errors.some((er) => er.name === x.name); if (done) x.done = true; });
      } catch (e) { errs.push({ name: chunk.map((c) => c.name).join(', '), error: e.message }); }
      $('i', prog).style.width = Math.round(((i + chunk.length) / items.length) * 100) + '%';
    }
    IMP.review = IMP.review.filter((r) => !r.done);
    await load();
    drawReview();
    if (IMP.tab === 'yupoo') drawList();
    toast(`${ok} produto(s) publicado(s) ✦${errs.length ? ` · ${errs.length} com aviso` : ''}`, ok === 0 && errs.length);
    if (errs.length) setTimeout(() => alert('Avisos da importação:\n\n' + errs.map((e) => `• ${e.name}: ${e.error}`).join('\n')), 400);
  }

  /* ================= PEDIDOS ================= */
  const OF = { status: '' };
  function orderRow(o) {
    const [label, cls] = STATUS[o.status] || [o.status, ''];
    return `<tr data-order="${o.id}"><td class="num"><b>#${esc(o.id)}</b><br><small style="color:var(--dim)">${fmtDate(o.createdAt)}</small></td>
      <td class="name"><b>${esc(o.customer.name)}</b><small>${o.items.reduce((s, i) => s + i.qty, 0)} item(s) · ${esc(o.customer.city)}/${esc(o.customer.state)}</small></td>
      <td class="hide-m">${PAY[o.paymentMethod] || ''}</td><td class="num"><b>${brl(o.total)}</b></td><td><span class="st ${cls}">${label}</span></td></tr>`;
  }
  function bindOrderRows(el) {
    $$('tr[data-order]', el).forEach((tr) => (tr.onclick = () => openOrder(D.orders.find((o) => o.id === tr.dataset.order))));
  }
  function viewOrders(el) {
    const list = D.orders.filter((o) => !OF.status || o.status === OF.status);
    el.innerHTML = `<div class="page-head"><div><h1>Pedidos</h1><p>${D.orders.length} no total · clique para ver detalhes, mudar status e falar com o cliente.</p></div></div>
      <div class="tbl-wrap"><div class="tbl-tools"><div class="chips">${[['', 'Todos']].concat(Object.entries(STATUS).map(([k, v]) => [k, v[0]])).map(([k, n]) => `<button class="chip${OF.status === k ? ' on' : ''}" data-os="${k}">${n} <span style="opacity:.6">${k ? D.orders.filter((o) => o.status === k).length : D.orders.length}</span></button>`).join('')}</div></div>
      ${list.length ? `<table class="tbl"><thead><tr><th>Pedido</th><th>Cliente</th><th class="hide-m">Pagamento</th><th>Total</th><th>Status</th></tr></thead><tbody>${list.map(orderRow).join('')}</tbody></table>` : '<div class="empty-box"><b>Nenhum pedido aqui</b>Os pedidos feitos na loja aparecem nesta lista.</div>'}</div>`;
    $$('[data-os]', el).forEach((b) => (b.onclick = () => { OF.status = b.dataset.os; viewOrders(el); }));
    bindOrderRows(el);
  }
  function openOrder(o) {
    const c = o.customer;
    const s = D.settings;
    const addr = `${c.address}, ${c.number}${c.complement ? ' – ' + c.complement : ''}\n${c.district ? c.district + ' – ' : ''}${c.city}/${c.state}\nCEP ${String(c.cep).replace(/(\d{5})(\d{3})/, '$1-$2')}`;
    const msgs = {
      aguardando_pagamento: `Olá, ${c.name.split(' ')[0]}! Aqui é da ${s.storeName}. Recebemos seu pedido #${o.id} (${brl(o.total)}). ${s.payment.pix.key ? `Chave Pix: ${s.payment.pix.key}. ` : ''}Assim que pagar, é só mandar o comprovante aqui. ✦`,
      novo: `Olá, ${c.name.split(' ')[0]}! Aqui é da ${s.storeName}. Recebemos seu pedido #${o.id} (${brl(o.total)})${o.paymentMethod === 'card' ? (s.payment.card.link ? `. Link para pagar no cartão: ${s.payment.card.link}` : '. Já vou te mandar o link de pagamento no cartão.') : '. Vamos combinar o pagamento?'}`,
      pago: `Olá, ${c.name.split(' ')[0]}! Pagamento do pedido #${o.id} confirmado ✅ Já estamos separando seu pedido. Prazo: ${o.shipping.days}.`,
      enviado: `Olá, ${c.name.split(' ')[0]}! Seu pedido #${o.id} foi enviado 🚚${o.tracking ? ` Código de rastreio: ${o.tracking}` : ''}. Você também pode acompanhar no nosso site em "Acompanhar pedido".`,
      entregue: `Olá, ${c.name.split(' ')[0]}! Vimos que seu pedido #${o.id} foi entregue. Curtiu? Marca a gente no Instagram${s.instagram ? ' @' + s.instagram.replace('@', '') : ''} ✦`,
      cancelado: `Olá, ${c.name.split(' ')[0]}! Seu pedido #${o.id} foi cancelado. Qualquer dúvida, estamos por aqui.`,
    };
    const d = openDrawer(`<header><h3>Pedido #${esc(o.id)}</h3>${X}</header>
      <div class="body"><div class="fgrid">
        <div class="sec-t">Status</div>
        <label class="c3">Status do pedido<select class="in" id="oSt">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
        <label class="c3">Código de rastreio<input class="in" id="oTr" value="${esc(o.tracking || '')}" placeholder="Ex.: LP00123456789CN"></label>
        <label>Anotações internas<textarea class="in" id="oNotes" rows="2" placeholder="Ex.: pedido feito no fornecedor em 12/11">${esc(o.adminNotes || '')}</textarea></label>
        <div class="flabel row-gap"><button class="btn btn-gold sm" id="oSave">Salvar</button><a class="btn btn-wa sm" id="oWa" target="_blank" rel="noopener" href="#">Avisar cliente no WhatsApp</a></div>
        <div class="sec-t">Itens</div>
        <div class="flabel"><div class="order-items">${o.items.map((i) => `<div>${i.image ? `<img src="${img(i.image)}" alt="">` : '<span></span>'}<span><b style="color:var(--text)">${esc(i.name)}</b><br>Tam. ${esc(i.size)} · ${i.qty}x ${brl(i.price)}</span><b style="color:var(--text)">${brl(i.total)}</b></div>`).join('')}</div>
          <div class="totals" style="margin-top:14px;color:var(--text)"><div><span class="muted">Subtotal</span><span>${brl(o.subtotal)}</span></div>${o.discount ? `<div class="gold"><span>Desconto Pix</span><span>− ${brl(o.discount)}</span></div>` : ''}<div><span class="muted">Frete (${esc(o.shipping.name)})</span><span>${o.shippingCost ? brl(o.shippingCost) : 'Grátis'}</span></div><div class="grand"><span>Total</span><span class="gold-text">${brl(o.total)}</span></div></div></div>
        <div class="sec-t">Cliente e entrega</div>
        <dl class="kv flabel" style="color:var(--text)"><dt>Nome</dt><dd>${esc(c.name)}</dd><dt>WhatsApp</dt><dd><a href="${waTo(c.phone, '')}" target="_blank" rel="noopener" style="color:var(--gold)">${esc(c.phone)}</a></dd>${c.email ? `<dt>E-mail</dt><dd>${esc(c.email)}</dd>` : ''}${c.cpf ? `<dt>CPF</dt><dd>${esc(c.cpf)}</dd>` : ''}
          <dt>Endereço</dt><dd style="white-space:pre-line">${esc(addr)} <button class="mini" id="cpAddr" style="margin-top:6px">Copiar endereço</button></dd>
          <dt>Pagamento</dt><dd>${PAY[o.paymentMethod]}${o.installments > 1 ? ` em ${o.installments}x` : ''}</dd><dt>Prazo</dt><dd>${esc(o.shipping.days)}</dd>${o.notes ? `<dt>Obs. do cliente</dt><dd>${esc(o.notes)}</dd>` : ''}</dl>
      </div></div>
      <div class="foot"><button class="mini danger" id="oDel">Excluir pedido</button><button class="btn btn-ghost sm" data-x>Fechar</button></div>`);
    const updWa = () => { $('#oWa', d).href = waTo(c.phone, msgs[$('#oSt', d).value].replace(o.tracking || '§§', $('#oTr', d).value || o.tracking || '')); };
    $('#oSt', d).onchange = updWa; $('#oTr', d).oninput = () => { o.tracking = $('#oTr', d).value; updWa(); };
    updWa();
    $('#cpAddr', d).onclick = async () => { try { await navigator.clipboard.writeText(`${c.name}\n${addr}\nTel: ${c.phone}`); toast('Endereço copiado'); } catch (e) { toast('Não foi possível copiar', true); } };
    $('#oSave', d).onclick = async () => {
      try {
        const r = await api.put('admin/orders/' + o.id, { status: $('#oSt', d).value, tracking: $('#oTr', d).value.trim(), adminNotes: $('#oNotes', d).value });
        Object.assign(o, r.order);
        await load(); toast('Pedido atualizado ✦'); closeDrawer(); route();
      } catch (e) { toast(e.message, true); }
    };
    $('#oDel', d).onclick = async () => {
      if (!confirm(`Excluir o pedido #${o.id}?`)) return;
      await api.del('admin/orders/' + o.id); await load(); closeDrawer(); route(); toast('Pedido excluído');
    };
  }

  /* ================= CONFIGURAÇÕES ================= */
  function viewConfig(el) {
    const s = clone(D.settings);
    const f = (path, label, opts) => {
      opts = opts || {};
      const v = path.split('.').reduce((o, k) => (o ? o[k] : ''), s);
      const cls = opts.c ? ` class="${opts.c}"` : '';
      if (opts.type === 'switch') return `<label class="switch ${opts.c || ''}" style="grid-column:span ${opts.span || 6}"><input type="checkbox" data-k="${path}" ${v ? 'checked' : ''}><i></i>${label}</label>`;
      if (opts.type === 'area') return `<label${cls}>${label}<textarea class="in" data-k="${path}" rows="${opts.rows || 3}">${esc(v)}</textarea>${opts.hint ? `<span class="hint">${opts.hint}</span>` : ''}</label>`;
      if (opts.type === 'select') return `<label${cls}>${label}<select class="in" data-k="${path}">${opts.options.map(([val, n]) => `<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
      return `<label${cls}>${label}<input class="in" data-k="${path}" ${opts.num ? 'data-num inputmode="decimal"' : ''} value="${esc(v)}" placeholder="${esc(opts.ph || '')}" ${opts.type === 'password' ? 'type="password" autocomplete="off"' : ''}>${opts.hint ? `<span class="hint">${opts.hint}</span>` : ''}</label>`;
    };
    el.innerHTML = `<div class="page-head"><div><h1>Configurações</h1><p>Tudo o que aparece na loja: textos, contatos, entrega, pagamento e margem.</p></div><div class="acts"><button class="btn btn-gold sm" data-save>Salvar alterações</button></div></div>
      <div class="cfg"><nav class="cfg-nav">${[['c-loja', 'Loja e textos'], ['c-contato', 'Contato'], ['c-entrega', 'Entrega e prazos'], ['c-pag', 'Pagamento'], ['c-preco', 'Precificação'], ['c-pol', 'Políticas e FAQ'], ['c-int', 'Integrações'], ['c-seg', 'Segurança e backup']].map(([id, n]) => `<a href="javascript:void 0" data-jump="${id}">${n}</a>`).join('')}</nav>
      <div>
        <div class="panel-box" id="c-loja"><h3>Loja e textos</h3><p class="sub">Nome, chamada principal e a faixa dourada de avisos do topo.</p><div class="fgrid">
          ${f('storeName', 'Nome da loja', { c: 'c3' })}${f('tagline', 'Slogan', { c: 'c3' })}
          ${f('heroTitle', 'Título principal (a segunda metade fica dourada)')}${f('heroText', 'Texto de apresentação', { type: 'area', rows: 2 })}
          ${f('announcement', 'Faixa de avisos (separe com •)', { hint: 'Ex.: FRETE GRÁTIS acima de R$ 499 • 5% OFF no Pix' })}</div></div>
        <div class="panel-box" id="c-contato"><h3>Contato</h3><p class="sub">O WhatsApp recebe os pedidos e as dúvidas dos clientes.</p><div class="fgrid">
          ${f('whatsapp', 'WhatsApp (com DDI e DDD)', { c: 'c2', ph: '5511999999999', hint: 'Somente números, ex.: 5511987654321' })}${f('instagram', 'Instagram', { c: 'c2', ph: 'ddblack' })}${f('email', 'E-mail', { c: 'c2' })}</div></div>
        <div class="panel-box" id="c-entrega"><h3>Entrega e prazos</h3><p class="sub">Modalidades que o cliente escolhe no checkout. Marque “frete grátis” nas que entram na promoção.</p><div class="fgrid">
          ${f('freeShippingAbove', 'Frete grátis acima de (R$) — 0 desativa', { c: 'c3', num: true })}
          <div class="ship-rows" id="shipRows"></div><div class="flabel"><button class="mini" id="addShip" style="justify-self:start">+ Adicionar modalidade</button></div></div></div>
        <div class="panel-box" id="c-pag"><h3>Pagamento</h3><p class="sub">Formas de pagamento oferecidas no checkout.</p><div class="fgrid">
          <div class="sec-t">Pix</div>${f('payment.pix.enabled', 'Aceitar Pix', { type: 'switch' })}
          ${f('payment.pix.key', 'Chave Pix', { c: 'c3', hint: 'CPF/CNPJ, e-mail, telefone (+55…) ou chave aleatória. Gera QR Code e copia e cola com o valor exato.' })}${f('payment.pix.discount', 'Desconto no Pix (%)', { c: 'c3', num: true })}
          ${f('payment.pix.receiverName', 'Nome do recebedor', { c: 'c3' })}${f('payment.pix.city', 'Cidade do recebedor', { c: 'c3' })}
          <div class="sec-t">Cartão de crédito</div>${f('payment.card.enabled', 'Aceitar cartão', { type: 'switch' })}
          ${f('payment.card.maxInstallments', 'Máx. de parcelas', { c: 'c2', num: true })}${f('payment.card.interestFree', 'Parcelas sem juros', { c: 'c2', num: true })}${f('payment.card.minParcel', 'Parcela mínima (R$)', { c: 'c2', num: true })}
          ${f('payment.card.link', 'Link de pagamento (Mercado Pago, InfinitePay, PagSeguro…)', { hint: 'Opcional. Aparece como botão “Pagar com cartão” ao finalizar o pedido.' })}${f('payment.card.note', 'Texto exibido no checkout')}
          <div class="sec-t">Combinar pelo WhatsApp</div>${f('payment.whatsapp.enabled', 'Permitir combinar pelo WhatsApp', { type: 'switch' })}${f('payment.whatsapp.note', 'Texto exibido no checkout')}</div></div>
        <div class="panel-box" id="c-preco"><h3>Precificação automática</h3><p class="sub">Usada na importação e na sugestão de preço: custo × cotação × (1 + margem) + acréscimo, arredondado.</p><div class="fgrid">
          ${f('pricing.rates.CNY', 'Cotação ¥ Yuan → R$', { c: 'c2', num: true })}${f('pricing.rates.USD', 'Cotação US$ → R$', { c: 'c2', num: true })}${f('pricing.markup', 'Margem (%)', { c: 'c2', num: true })}
          ${f('pricing.fixedAdd', 'Acréscimo fixo por peça (R$) — frete/taxas', { c: 'c3', num: true })}${f('pricing.rounding', 'Arredondamento', { c: 'c3', type: 'select', options: [['x90', 'Terminar em 9,90 (ex.: 289,90)'], ['x99', 'Terminar em ,99'], ['int', 'Valor inteiro'], ['none', 'Sem arredondar']] })}
          <div class="price-calc" id="priceEx"></div></div></div>
        <div class="panel-box" id="c-pol"><h3>Políticas e perguntas frequentes</h3><p class="sub">Aparecem na página do produto, no rodapé e na seção de dúvidas.</p><div class="fgrid">
          ${f('policies.prazo', 'Prazo de entrega', { type: 'area', rows: 2 })}${f('policies.troca', 'Trocas e devoluções', { type: 'area', rows: 2 })}${f('policies.garantia', 'Garantia', { type: 'area', rows: 2 })}
          <div class="sec-t">Perguntas frequentes</div><div class="faq-rows" id="faqRows"></div><div class="flabel"><button class="mini" id="addFaq" style="justify-self:start">+ Adicionar pergunta</button></div></div></div>
        <div class="panel-box" id="c-int"><h3>Integrações</h3><p class="sub">Bot do Discord usado para importar produtos de um canal. O passo a passo está em Importar → Discord.</p><div class="fgrid">
          ${f('integrations.discordToken', 'Token do bot do Discord', { c: 'c3', type: 'password', ph: 'cole o token aqui', hint: s.integrations.hasDiscordToken ? '✓ Token salvo. Deixe como está para manter.' : 'Fica salvo só no servidor e nunca aparece na loja.' })}
          ${f('integrations.discordChannelId', 'Canal padrão (link ou ID)', { c: 'c3' })}
          ${f('importDefaults.active', 'Produtos importados já entram visíveis na loja', { type: 'switch' })}</div></div>
        <div class="panel-box" id="c-seg"><h3>Segurança e backup</h3><p class="sub">Troque a senha inicial e faça backup de vez em quando.</p><div class="fgrid">
          ${ME.passwordFromEnv ? '<div class="flabel">A senha é definida pela variável <code>ADMIN_PASSWORD</code> no servidor.</div>' : `<label class="c2">Senha atual<input class="in" type="password" id="pw0" autocomplete="current-password"></label><label class="c2">Nova senha<input class="in" type="password" id="pw1" autocomplete="new-password" placeholder="mín. 8 caracteres"></label><label class="c2">&nbsp;<button class="btn btn-ghost sm" id="pwSave" style="height:42px">Trocar senha</button></label>`}
          <div class="sec-t">Backup</div>
          <div class="flabel row-gap"><button class="btn btn-ghost sm" id="bkDown">Baixar backup (.json)</button><button class="btn btn-ghost sm" id="bkUp">Restaurar backup</button>${api.isDemo ? '<button class="btn btn-ghost sm" id="demoReset">Resetar demonstração</button>' : ''}</div>
          <span class="hint flabel">O backup inclui produtos, pedidos e configurações (as fotos ficam na pasta <code>data/uploads</code> do servidor).</span></div></div>
        <div class="save-bar"><button class="btn btn-gold" data-save>Salvar alterações</button></div>
      </div></div>`;

    $$('[data-jump]', el).forEach((a) => (a.onclick = () => $('#' + a.dataset.jump).scrollIntoView({ behavior: 'smooth', block: 'start' })));
    const drawShip = () => {
      $('#shipRows').innerHTML = s.shipping.map((o, i) => `<div class="ship-row" data-i="${i}"><input class="in sm" data-sf="name" value="${esc(o.name)}" placeholder="Nome (ex.: Expresso)"><input class="in sm" data-sf="days" value="${esc(o.days)}" placeholder="Prazo (ex.: 8 a 14 dias úteis)"><input class="in sm" data-sf="price" inputmode="decimal" value="${o.price}" placeholder="Preço R$">
        <label class="switch" title="Entra no frete grátis"><input type="checkbox" data-sf="freeEligible" ${o.freeEligible ? 'checked' : ''}><i></i>Grátis</label><label class="switch"><input type="checkbox" data-sf="active" ${o.active !== false ? 'checked' : ''}><i></i>Ativa</label><button class="mini danger" data-rmship="${i}">×</button></div>`).join('');
    };
    drawShip();
    $('#shipRows').addEventListener('input', (e) => {
      const r = e.target.closest('.ship-row'); const k = e.target.dataset.sf; if (!r || !k) return;
      const o = s.shipping[+r.dataset.i];
      o[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'price' ? Number(e.target.value.replace(',', '.')) || 0 : e.target.value;
    });
    $('#shipRows').addEventListener('click', (e) => { const b = e.target.closest('[data-rmship]'); if (b) { s.shipping.splice(+b.dataset.rmship, 1); drawShip(); } });
    $('#addShip').onclick = () => { s.shipping.push({ id: core.uid('s'), name: '', days: '', price: 0, freeEligible: false, active: true }); drawShip(); };
    const drawFaq = () => {
      $('#faqRows').innerHTML = s.faq.map((q, i) => `<div class="faq-row" data-i="${i}"><input class="in sm" data-qf="q" value="${esc(q.q)}" placeholder="Pergunta"><button class="mini danger" data-rmfaq="${i}" style="grid-row:span 2">×</button><textarea class="in" data-qf="a" rows="2" placeholder="Resposta">${esc(q.a)}</textarea></div>`).join('');
    };
    drawFaq();
    $('#faqRows').addEventListener('input', (e) => { const r = e.target.closest('.faq-row'); if (r && e.target.dataset.qf) s.faq[+r.dataset.i][e.target.dataset.qf] = e.target.value; });
    $('#faqRows').addEventListener('click', (e) => { const b = e.target.closest('[data-rmfaq]'); if (b) { s.faq.splice(+b.dataset.rmfaq, 1); drawFaq(); } });
    $('#addFaq').onclick = () => { s.faq.push({ q: '', a: '' }); drawFaq(); };

    const readForm = () => {
      $$('[data-k]', el).forEach((inp) => {
        const keys = inp.dataset.k.split('.');
        let o = s;
        keys.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; });
        const last = keys[keys.length - 1];
        o[last] = inp.type === 'checkbox' ? inp.checked : inp.hasAttribute('data-num') ? Number(String(inp.value).replace(',', '.')) || 0 : inp.value;
      });
      s.whatsapp = String(s.whatsapp).replace(/\D/g, '');
      s.shipping = s.shipping.filter((o) => o.name.trim());
      s.faq = s.faq.filter((q) => q.q.trim());
      return s;
    };
    const drawEx = () => {
      readForm();
      const ex = [[180, 'CNY'], [350, 'CNY'], [60, 'USD']];
      $('#priceEx').innerHTML = 'Exemplos: ' + ex.map(([v, c]) => `${CUR[c]} ${v} → <b>${brl(core.salePrice(v, c, s.pricing))}</b>`).join(' · ');
    };
    $('#c-preco').addEventListener('input', drawEx); $('#c-preco').addEventListener('change', drawEx);
    drawEx();

    $$('[data-save]', el).forEach((b) => (b.onclick = async () => {
      try {
        readForm();
        const r = await api.put('admin/settings', s);
        D.settings = r.settings;
        toast('Configurações salvas ✦');
        viewConfig(el);
      } catch (e) { toast(e.message, true); }
    }));
    if ($('#pwSave')) $('#pwSave').onclick = async () => {
      try {
        await api.post('admin/password', { current: $('#pw0').value, next: $('#pw1').value });
        ME.mustChange = false; toast('Senha alterada ✦'); $('#pw0').value = $('#pw1').value = '';
      } catch (e) { toast(e.message, true); }
    };
    $('#bkDown').onclick = async () => {
      if (!api.isDemo) { location.href = api.base + 'admin/backup'; return; }
      const blob = new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ddblack-backup.json'; a.click();
    };
    $('#bkUp').onclick = () => {
      const fp = $('#restorePick'); fp.value = '';
      fp.onchange = async () => {
        try {
          const data = JSON.parse(await fp.files[0].text());
          if (!confirm(`Restaurar backup com ${data.products.length} produtos? Os produtos atuais serão substituídos.`)) return;
          await api.post('admin/restore', data); await load(); toast('Backup restaurado ✦'); route();
        } catch (e) { toast('Arquivo inválido: ' + e.message, true); }
      };
      fp.click();
    };
    if ($('#demoReset')) $('#demoReset').onclick = async () => { if (confirm('Apagar tudo e voltar aos dados de exemplo?')) { await api.post('admin/demo-reset'); location.reload(); } };
  }

  boot();
})();

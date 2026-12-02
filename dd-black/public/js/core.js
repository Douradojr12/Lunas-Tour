/* D&D Black — lógica compartilhada entre o navegador e o servidor
   (preços, pedidos, Pix, leitura de texto dos fornecedores). */
(function (root, factory) {
  const core = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.DDCore = core;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = [
    { id: 'tenis', name: 'Tênis' },
    { id: 'roupas', name: 'Roupas' },
    { id: 'acessorios', name: 'Acessórios' },
  ];

  const DEFAULT_SIZES = {
    tenis: ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'],
    roupas: ['P', 'M', 'G', 'GG', 'XG'],
    acessorios: ['Único'],
  };

  const BRANDS = ['Nike', 'Jordan', 'Adidas', 'Yeezy', 'New Balance', 'Asics', 'Puma', 'Vans', 'Converse',
    'Balenciaga', 'Louis Vuitton', 'Gucci', 'Prada', 'Dior', 'Off-White', 'Supreme', 'Stussy', 'Essentials',
    'Fear of God', 'Trapstar', 'Corteiz', 'Palm Angels', 'Moncler', 'The North Face', 'Stone Island',
    'Lacoste', 'Ralph Lauren', 'Chrome Hearts', 'Bape', 'Rhude', 'Amiri', 'Represent', 'Hellstar', 'Sp5der',
    'Denim Tears', 'Salomon', 'Mizuno', 'Onitsuka Tiger', 'Reebok', 'Lanvin', 'Alexander McQueen', 'Rick Owens'];

  const SHOE_WORDS = /(t[eê]nis|sneaker|shoe|dunk|jordan|aj\d|air ?max|air ?force|af1|yeezy|boost|new ?balance|nb ?\d|asics|gel|runner|trainer|slide|chinelo|sapat|bota|boot|tn\b|vomero|samba|gazelle|campus|spezia|salomon|xt-?6|9060|550|2002r|1906|鞋)/i;
  const CLOTHES_WORDS = /(hoodie|moletom|sweat|camis|t-?shirt|tee\b|polo|jaqueta|jacket|puffer|corta.?vento|windbreaker|cal[cç]a|pants|jeans|cargo|bermuda|short|conjunto|tracksuit|set\b|vest|colete|cardigan|su[eé]ter|sweater|regata|tank|衣|裤)/i;
  const ACC_WORDS = /(bon[eé]|cap\b|hat\b|gorro|beanie|bolsa|bag\b|mochila|backpack|carteira|wallet|cinto|belt|meia|sock|[oó]culos|glasses|colar|necklace|pulseira|bracelet|rel[oó]gio|watch|shoulder|pochete)/i;

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function brl(n) {
    return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function slugify(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'produto';
  }

  function uid(prefix) {
    return (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- Preço de venda a partir do custo do fornecedor ---------- */
  function salePrice(cost, currency, pricing) {
    const p = pricing || {};
    const rate = (p.rates && Number(p.rates[currency || 'BRL'])) || (currency === 'BRL' || !currency ? 1 : 0);
    if (!cost || !rate) return 0;
    let v = Number(cost) * rate * (1 + (Number(p.markup) || 0) / 100) + (Number(p.fixedAdd) || 0);
    if (p.rounding === 'x90') v = Math.ceil((v + 0.1) / 10) * 10 - 0.1;       // 289,90 / 299,90
    else if (p.rounding === 'x99') v = Math.ceil(v + 0.01) - 0.01;            // 287,99
    else if (p.rounding === 'int') v = Math.ceil(v);
    return round2(v);
  }

  /* ---------- Leitura de texto vindo do Yupoo / Discord ---------- */
  function parsePrice(text) {
    const t = String(text || '').replace(/[，]/g, ',');
    let m = t.match(/R\$\s*([\d.]+(?:,\d{1,2})?)/i);
    if (m) return { value: Number(m[1].replace(/\./g, '').replace(',', '.')), currency: 'BRL' };
    m = t.match(/(?:[¥￥]|\brmb|\bcny|💰|\bY(?=\s?\d)|(?:\bp|\bprice|\bpreço|\bpreco|价格|售价|价)\s*[:：]?)\s*(\d{2,5}(?:\.\d+)?)/i) ||
        t.match(/(\d{2,5}(?:\.\d+)?)\s*(?:[¥￥元]|rmb\b|cny\b|yuan\b)/i);
    if (m) return { value: Number(m[1]), currency: 'CNY' };
    m = t.match(/(?:US\$|USD|\$)\s*(\d{1,4}(?:\.\d+)?)/i) || t.match(/(\d{1,4}(?:\.\d+)?)\s*(?:usd|dollars?)\b/i);
    if (m) return { value: Number(m[1]), currency: 'USD' };
    return null;
  }

  function guessCategory(text) {
    const t = String(text || '');
    if (SHOE_WORDS.test(t)) return 'tenis';
    if (ACC_WORDS.test(t)) return 'acessorios';
    if (CLOTHES_WORDS.test(t)) return 'roupas';
    return 'tenis';
  }

  const MODEL_BRANDS = [
    [/\b(aj ?\d{1,2}|jordan|air jordan)\b/, 'Jordan'],
    [/yeezy|boost ?(350|380|700)|foam ?runner/, 'Yeezy'],
    [/\bnb\b|new ?balance|\b(9060|550|530|574|327|2002r|1906r?|990v\d|1000)\b/, 'New Balance'],
    [/air ?max|air ?force|\baf ?1\b|\bdunk|\btn\b|vapormax|vomero|tailwind|cortez|blazer|pegasus|\bzoom\b|nocta|\bshox\b|p-?6000|air ?rift|\bnike\b/, 'Nike'],
    [/samba|gazelle|campus|spezia|superstar|\bforum\b|ultra ?boost|handball|sl ?72|taekwondo|\badidas\b/, 'Adidas'],
    [/onitsuka|mexico ?66/, 'Onitsuka Tiger'],
    [/asics|gel[- ]/, 'Asics'],
    [/\bugg\b/, 'UGG'],
    [/crocs/, 'Crocs'],
    [/\bcdg\b|comme des/, 'Comme des Garçons'],
    [/mc ?queen/, 'Alexander McQueen'],
    [/\blv\b|louis ?vuitton/, 'Louis Vuitton'],
    [/\bfog\b|fear of god/, 'Fear of God'],
    [/\btnf\b|north ?face/, 'The North Face'],
    [/chuck ?(taylor|70)|converse/, 'Converse'],
  ];
  function guessBrand(text) {
    const t = String(text || '').toLowerCase();
    for (const [re, b] of MODEL_BRANDS) if (re.test(t)) return b;
    for (const b of BRANDS) if (t.includes(b.toLowerCase())) return b;
    return '';
  }

  function parseSizes(text, category) {
    const t = String(text || '');
    const range = t.match(/(?:size|tam(?:anho)?s?|码|eur)?\s*[:：]?\s*(3[4-9]|4[0-8])(?:\.5)?\s*[-~–至到]\s*(3[5-9]|4[0-8])/i);
    if (range) {
      const a = Number(range[1]), b = Number(range[2]);
      if (b > a && b - a <= 14) {
        const out = [];
        for (let i = a; i <= b; i++) out.push(String(i));
        return out;
      }
    }
    const letters = t.match(/\b(XXS|XS|S|M|L|XL|XXL|2XL|3XL|P|G|GG|XG)\b(?:\s*[,/-]\s*\b(XXS|XS|S|M|L|XL|XXL|2XL|3XL|P|G|GG|XG)\b){2,}/);
    if (letters) return letters[0].split(/\s*[,/-]\s*/).map((s) => s.trim());
    return (DEFAULT_SIZES[category] || DEFAULT_SIZES.tenis).slice();
  }

  const NOISE = /\b(best|top|high(est)?|original|batch|version|quality|restock(ed)?|ready|in ?stock|stock|hot ?sale|new ?arrivals?|customi[sz]ed|1:1|pk ?god|god ?version|factory|promo(tion)?|sale|cheap|wholesale)\b/i;
  function cleanTitle(text) {
    let first = String(text || '').split(/\n/).map((s) => s.trim()).find((s) => s && !/^(https?:|<@|@)/.test(s)) || '';
    first = first.replace(/[（【\[]/g, '(').replace(/[）】\]]/g, ')')
      .replace(/\*\*|__|~~|`|\|\|/g, '')
      .replace(/<a?:\w+:\d+>/g, '')
      .replace(/R\$\s*[\d.,]+|(?:[¥￥]|\brmb|\bcny|💰|\bY(?=\s?\d))\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:[¥￥元]|rmb\b|cny\b|yuan\b)|(?:US\$|USD|\$)\s*\d+(?:\.\d+)?|\b(?:p|price|preço|preco)\s*[:：]\s*\d+|(?:价格|售价|价)\s*[:：]?\s*\d+/gi, '')
      .replace(/\b(size|tam(anho)?|eur)\s*[:：]?\s*\d{2}(\.5)?\s*[-~–]\s*\d{2}(\.5)?\b/gi, '')
      .replace(/\(([^()]*)\)/g, (m, inner) => (NOISE.test(inner) || !inner.trim() ? '' : m))
      .replace(/\b(best|top|high) (version|quality|batch)\b|\b(restock(ed)?|in stock|ready stock|stock ready|ready|hot sale|new arrivals?|1:1)\b/gi, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/\s{2,}/g, ' ').replace(/^[\s\-–|:•,.!]+|[\s\-–|:•,.!]+$/g, '');
    if (first && first === first.toLowerCase()) first = first.replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    return first.slice(0, 120) || 'Produto importado';
  }

  /** Converte um texto bruto (álbum do Yupoo ou mensagem do Discord) num rascunho de produto. */
  function draftFromText(text, extra) {
    const title = cleanTitle(text);
    const all = title + '\n' + (text || '');
    const category = guessCategory(all);
    return Object.assign({
      name: title,
      brand: guessBrand(all),
      category,
      sizes: parseSizes(text, category),
      cost: parsePrice(text),
    }, extra || {});
  }

  /* ---------- Pedido ---------- */
  function installmentsInfo(total, payment) {
    const max = Math.max(1, Number(payment && payment.card && payment.card.maxInstallments) || 1);
    const free = Math.max(1, Number(payment && payment.card && payment.card.interestFree) || 1);
    const minParcel = Number(payment && payment.card && payment.card.minParcel) || 0;
    let n = max;
    if (minParcel) while (n > 1 && total / n < minParcel) n--;
    const nFree = Math.min(n, free);
    return { max: n, free: nFree, parcel: round2(total / nFree) };
  }

  /**
   * Calcula o pedido usando SEMPRE os preços do catálogo (nunca os enviados pelo cliente).
   * items: [{productId, size, qty}]
   */
  function computeOrder(input, products, settings) {
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = [];
    for (const it of input.items || []) {
      const p = byId.get(it.productId);
      if (!p || !p.active) throw new Error('Um dos produtos do carrinho não está mais disponível.');
      if (p.soldOut) throw new Error(`"${p.name}" está esgotado.`);
      const qty = Math.min(20, Math.max(1, Math.floor(Number(it.qty) || 1)));
      const size = String(it.size || '');
      if (p.sizes && p.sizes.length && !p.sizes.includes(size)) throw new Error(`Escolha um tamanho válido para "${p.name}".`);
      items.push({ productId: p.id, name: p.name, image: (p.images || [])[0] || '', size, qty, price: p.price, total: round2(p.price * qty) });
    }
    if (!items.length) throw new Error('Carrinho vazio.');
    const subtotal = round2(items.reduce((s, i) => s + i.total, 0));

    const ship = (settings.shipping || []).find((s) => s.id === input.shippingId && s.active !== false);
    if (!ship) throw new Error('Escolha uma forma de entrega.');
    const freeAbove = Number(settings.freeShippingAbove) || 0;
    const shippingCost = freeAbove && ship.freeEligible && subtotal >= freeAbove ? 0 : round2(ship.price);

    const pay = settings.payment || {};
    const method = input.paymentMethod;
    const enabled = { pix: pay.pix && pay.pix.enabled, card: pay.card && pay.card.enabled, whatsapp: pay.whatsapp && pay.whatsapp.enabled };
    if (!enabled[method]) throw new Error('Forma de pagamento indisponível.');
    const discount = method === 'pix' ? round2(subtotal * (Number(pay.pix.discount) || 0) / 100) : 0;
    const total = round2(subtotal - discount + shippingCost);

    return {
      items, subtotal, discount, shippingCost, total,
      shipping: { id: ship.id, name: ship.name, days: ship.days },
      paymentMethod: method,
      installments: method === 'card' ? Math.min(Math.max(1, Number(input.installments) || 1), installmentsInfo(total, pay).max) : 1,
    };
  }

  /* ---------- Pix "copia e cola" (BR Code / EMV) ---------- */
  function crc16(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  function ascii(s, max) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-]/g, '').toUpperCase().slice(0, max).trim();
  }
  function f(id, value) { return id + String(value.length).padStart(2, '0') + value; }

  function pixPayload({ key, name, city, amount, txid, message }) {
    if (!key) return '';
    let mai = f('00', 'br.gov.bcb.pix') + f('01', String(key).trim());
    if (message) mai += f('02', ascii(message, 40));
    let p = f('00', '01') + f('26', mai) + f('52', '0000') + f('53', '986');
    if (amount) p += f('54', Number(amount).toFixed(2));
    p += f('58', 'BR') + f('59', ascii(name, 25) || 'LOJA') + f('60', ascii(city, 15) || 'SAO PAULO');
    p += f('62', f('05', (String(txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25)) || '***'));
    p += '6304';
    return p + crc16(p);
  }

  return {
    CATEGORIES, DEFAULT_SIZES, BRANDS,
    round2, brl, slugify, uid, salePrice,
    parsePrice, guessCategory, guessBrand, parseSizes, cleanTitle, draftFromText,
    installmentsInfo, computeOrder, pixPayload, crc16,
  };
});

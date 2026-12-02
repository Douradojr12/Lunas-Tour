// Importador de produtos a partir de um canal do Discord (via bot).
// Funciona com canais de texto comuns e com canais de fórum (cada post = um produto).
const API = 'https://discord.com/api/v10';

function parseChannel(input) {
  const s = String(input || '').trim();
  const link = s.match(/channels\/(\d+|@me)\/(\d+)(?:\/(\d+))?/);
  if (link) return link[2];
  if (/^\d{15,22}$/.test(s)) return s;
  throw new Error('Informe o ID do canal ou o link do canal (clique com o botão direito no canal → Copiar link).');
}

async function call(token, path) {
  const res = await fetch(API + path, {
    headers: { Authorization: 'Bot ' + String(token).replace(/^Bot\s+/i, '').trim(), 'User-Agent': 'DDBlackImporter (https://localhost, 1.0)' },
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 429) {
    const body = await res.json().catch(() => ({}));
    await new Promise((r) => setTimeout(r, Math.min(5000, (body.retry_after || 1) * 1000)));
    return call(token, path);
  }
  if (res.status === 401) throw new Error('Token do bot inválido. Gere um novo em discord.com/developers → seu app → Bot → Reset Token.');
  if (res.status === 403) throw new Error('O bot não tem acesso a esse canal. Dê a ele permissão de "Ver canal" e "Ler histórico de mensagens".');
  if (res.status === 404) throw new Error('Canal não encontrado. Confira o ID e se o bot está no servidor.');
  if (!res.ok) throw new Error(`Discord respondeu com erro ${res.status}.`);
  return res.json();
}

const IMG_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;

function imagesOf(msg) {
  const out = [];
  for (const a of msg.attachments || []) {
    if ((a.content_type || '').startsWith('image/') || IMG_EXT.test(a.filename || a.url)) out.push({ src: a.url, preview: a.proxy_url ? a.proxy_url + (a.proxy_url.includes('?') ? '&' : '?') + 'width=400&height=400' : a.url });
  }
  for (const e of msg.embeds || []) {
    const u = (e.image && e.image.url) || (e.thumbnail && e.thumbnail.url);
    if (u) out.push({ src: u, preview: (e.image && e.image.proxy_url) || (e.thumbnail && e.thumbnail.proxy_url) || u });
  }
  return out;
}

function textOf(msg) {
  const parts = [msg.content || ''];
  for (const e of msg.embeds || []) {
    if (e.title) parts.push(e.title);
    if (e.description) parts.push(e.description);
    for (const f of e.fields || []) parts.push(`${f.name}: ${f.value}`);
  }
  return parts.filter(Boolean).join('\n').trim();
}

/** Junta mensagens em produtos: texto + fotos que o mesmo autor mandou em seguida. */
function groupMessages(messages, guildId, channelId) {
  const sorted = messages.slice().sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  const out = [];
  let pendingText = null;
  const WINDOW = 4 * 60 * 1000;
  for (const m of sorted) {
    const t = new Date(m.timestamp).getTime();
    const imgs = imagesOf(m);
    const text = textOf(m);
    const last = out[out.length - 1];
    if (!imgs.length) {
      if (text) pendingText = { text, author: m.author && m.author.id, t };
      continue;
    }
    if (!text && last && last.author === (m.author && m.author.id) && t - last.t < WINDOW) {
      last.images.push(...imgs);
      last.t = t;
      continue;
    }
    let body = text;
    if (!body && pendingText && pendingText.author === (m.author && m.author.id) && t - pendingText.t < WINDOW) body = pendingText.text;
    pendingText = null;
    out.push({
      id: m.id, author: m.author && m.author.id, t, text: body, images: imgs,
      link: `https://discord.com/channels/${guildId || '@me'}/${m.channel_id || channelId}/${m.id}`,
      date: m.timestamp,
    });
  }
  return out.reverse(); // mais recentes primeiro
}

async function scan({ token, channel, limit, before }) {
  if (!token) throw new Error('Cadastre o token do bot do Discord em Configurações → Integrações.');
  const channelId = parseChannel(channel);
  const info = await call(token, `/channels/${channelId}`);
  const max = Math.min(500, Math.max(10, Number(limit) || 100));

  // Canal de fórum / mídia: cada post (thread) vira um produto
  if (info.type === 15 || info.type === 16) {
    const active = await call(token, `/guilds/${info.guild_id}/threads/active`).catch(() => ({ threads: [] }));
    const archived = await call(token, `/channels/${channelId}/threads/archived/public?limit=100`).catch(() => ({ threads: [] }));
    const threads = [...(active.threads || []).filter((t) => t.parent_id === channelId), ...(archived.threads || [])]
      .sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1)).slice(0, Math.min(max, 100));
    const items = [];
    for (const th of threads) {
      const msgs = await call(token, `/channels/${th.id}/messages?limit=15`).catch(() => []);
      const grouped = groupMessages(msgs, info.guild_id, th.id);
      const images = grouped.flatMap((g) => g.images);
      const texts = grouped.map((g) => g.text).filter(Boolean).reverse();
      if (!images.length) continue;
      items.push({ id: th.id, text: [th.name, ...texts].join('\n'), images, link: `https://discord.com/channels/${info.guild_id}/${th.id}`, date: msgs[msgs.length - 1] && msgs[msgs.length - 1].timestamp });
    }
    return { channelName: info.name, kind: 'forum', items, warning: null, nextBefore: null };
  }

  let all = [];
  let cursor = before || null;
  while (all.length < max) {
    const q = `?limit=${Math.min(100, max - all.length)}` + (cursor ? `&before=${cursor}` : '');
    const batch = await call(token, `/channels/${channelId}/messages${q}`);
    if (!batch.length) { cursor = null; break; }
    all = all.concat(batch);
    cursor = batch[batch.length - 1].id;
    if (batch.length < 100) { if (all.length < max) cursor = null; break; }
  }
  const items = groupMessages(all, info.guild_id, channelId);
  const withImgNoText = all.filter((m) => imagesOf(m).length && !m.content).length;
  const warning = all.length && all.every((m) => !m.content) && withImgNoText
    ? 'As mensagens chegaram sem texto. Ative "Message Content Intent" em discord.com/developers → seu app → Bot.'
    : null;
  return { channelName: info.name, kind: 'text', items, warning, nextBefore: cursor };
}

module.exports = { scan, parseChannel, groupMessages };

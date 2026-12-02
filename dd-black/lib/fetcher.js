// Download de páginas e imagens dos fornecedores (Yupoo, Discord) e gravação local.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { UPLOADS } = require('./db');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const IMAGE_HOSTS = /(^|\.)(yupoo\.com|discordapp\.com|discordapp\.net|discord\.com)$/i;
const MAX_IMAGE = 15 * 1024 * 1024;

function normalizeUrl(u) {
  u = String(u || '').trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return new URL(u);
}

function refererFor(url) {
  const h = url.hostname;
  if (/yupoo\.com$/i.test(h)) return 'https://x.yupoo.com/';
  return undefined;
}

async function getText(url, extraHeaders) {
  const u = normalizeUrl(url);
  const res = await fetch(u, { headers: Object.assign({ 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8,zh;q=0.6' }, extraHeaders || {}), redirect: 'follow', signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  return { status: res.status, url: res.url, text };
}

function isAllowedImageHost(u) {
  try { return IMAGE_HOSTS.test(normalizeUrl(u).hostname); } catch { return false; }
}

async function fetchImage(url) {
  const u = normalizeUrl(url);
  if (!IMAGE_HOSTS.test(u.hostname)) throw new Error('Host de imagem não permitido');
  const headers = { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' };
  const ref = refererFor(u);
  if (ref) headers.Referer = ref;
  const res = await fetch(u, { headers, signal: AbortSignal.timeout(30000) });
  const type = (res.headers.get('content-type') || '').split(';')[0];
  if (!res.ok || !type.startsWith('image/')) throw new Error(`Falha ao baixar imagem (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE) throw new Error('Imagem muito grande');
  return { buf, type };
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };

function storeBuffer(buf, type) {
  const ext = EXT[type];
  if (!ext || ext === 'svg') throw new Error('Formato de imagem não suportado');
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.' + ext;
  const file = path.join(UPLOADS, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, buf);
  return '/uploads/' + name;
}

async function downloadImage(url) {
  const { buf, type } = await fetchImage(url);
  return storeBuffer(buf, type);
}

function storeDataUrl(dataUrl) {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!m) throw new Error('Imagem inválida');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE) throw new Error('Imagem muito grande (máx. 15 MB)');
  return storeBuffer(buf, m[1].toLowerCase());
}

/** Executa tarefas com limite de concorrência. */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try { out[idx] = await fn(items[idx], idx); } catch (e) { out[idx] = { error: e.message }; }
    }
  });
  await Promise.all(workers);
  return out;
}

module.exports = { UA, normalizeUrl, getText, fetchImage, downloadImage, storeDataUrl, isAllowedImageHost, pool };

// Importador de catálogos do Yupoo (lojas *.x.yupoo.com).
// Aceita: link de um álbum, de uma categoria/coleção ou da página inicial da loja.
const { getText, normalizeUrl } = require('./fetcher');

const decode = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const strip = (html) => decode(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').trim();
const abs = (u) => (u && u.startsWith('//') ? 'https:' + u : u);

function parseStoreUrl(input) {
  const u = normalizeUrl(input);
  if (!/\.yupoo\.com$/i.test(u.hostname)) throw new Error('Isso não parece um link do Yupoo (ex.: https://loja.x.yupoo.com/albums).');
  const albumMatch = u.pathname.match(/\/albums\/(\d+)/);
  return { url: u, origin: u.origin, albumId: albumMatch ? albumMatch[1] : null };
}

function parseAlbumList(html, origin) {
  const albums = [];
  const seen = new Set();
  const re = /<a\b[^>]*class="[^"]*album__main[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const href = (tag.match(/href="([^"]+)"/) || [])[1];
    const id = href && (href.match(/\/albums\/(\d+)/) || [])[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const title = decode((tag.match(/title="([^"]*)"/) || [])[1] || (tag.match(/alt="([^"]*)"/) || [])[1] || '');
    const cover = abs((m[1].match(/(?:data-src|src)="([^"]+photo\.yupoo\.com[^"]+)"/) || [])[1] || '');
    const coverMd = cover.replace(/\/(small|square|thumb)\.(\w+)$/, '/medium.$2');
    const count = Number((m[1].match(/album__photonumber[^>]*>\s*(\d+)/) || [])[1] || 0);
    albums.push({ id, title, cover: coverMd, count, url: `${origin}/albums/${id}?uid=1` });
  }
  // paginação
  let pages = 1;
  const pm = html.match(/name="page"[^>]*max="(\d+)"/) || html.match(/pagination__jumpwrap[\s\S]{0,400}?(\d+)\s*<\/span>/);
  if (pm) pages = Number(pm[1]) || 1;
  const nums = [...html.matchAll(/[?&]page=(\d+)/g)].map((x) => Number(x[1]));
  if (nums.length) pages = Math.max(pages, ...nums);
  // categorias da loja
  const categories = [];
  const cre = /<a[^>]*href="(\/(?:categories|collections)\/\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
  const cseen = new Set();
  while ((m = cre.exec(html))) {
    const name = strip(m[2]);
    if (!name || cseen.has(m[1])) continue;
    cseen.add(m[1]);
    categories.push({ name: name.slice(0, 60), url: origin + m[1] });
  }
  return { albums, pages, categories: categories.slice(0, 60) };
}

function parseAlbum(html, origin, id) {
  const title = decode((html.match(/class="showalbumheader__gallerytitle"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || (html.match(/data-name="([^"]*)"[^>]*showalbumheader__gallerytitle/) || [])[1] || '')
    || strip((html.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '').split('|')[0].trim();
  const description = strip((html.match(/class="showalbumheader__gallerysubtitle[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
  const images = [];
  const seen = new Set();
  const re = /<img\b[^>]*class="[^"]*image__img[^"]*"[^>]*>|<img\b[^>]*data-origin-src[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const big = abs((tag.match(/data-src="([^"]+)"/) || [])[1]);
    const orig = abs((tag.match(/data-origin-src="([^"]+)"/) || [])[1]);
    const src = big || orig;
    if (!src || !/photo\.yupoo\.com/.test(src)) continue;
    const key = src.replace(/\/(big|medium|small|square|thumb)\.\w+$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    images.push({ src, preview: src.replace(/\/big\.(\w+)$/, '/medium.$1') });
  }
  return { id, title: title.trim(), description, images, url: `${origin}/albums/${id}?uid=1` };
}

async function fetchPage(url) {
  const r = await getText(url, { Referer: 'https://x.yupoo.com/' });
  if (r.status === 404) throw new Error('Página não encontrada no Yupoo. Confira o link.');
  if (r.status >= 400) throw new Error(`O Yupoo respondeu com erro ${r.status}.`);
  if (/页面未找到/.test(r.text) && !/album__main|image__img/.test(r.text)) throw new Error('Página não encontrada no Yupoo. Confira o link.');
  return r.text;
}

/** Lê um link do Yupoo. Retorna um álbum ou uma lista de álbuns. */
async function scan(input, page) {
  const { url, origin, albumId } = parseStoreUrl(input);
  if (albumId) {
    const html = await fetchPage(`${origin}/albums/${albumId}?uid=1`);
    return { kind: 'album', album: parseAlbum(html, origin, albumId) };
  }
  if (url.pathname === '/' || url.pathname === '') url.pathname = '/albums';
  if (page && page > 1) url.searchParams.set('page', String(page));
  const html = await fetchPage(url.toString());
  const list = parseAlbumList(html, origin);
  return Object.assign({ kind: 'list', page: page || 1, source: url.toString() }, list);
}

async function album(url) {
  const r = await scan(url);
  if (r.kind !== 'album') throw new Error('Link não é de um álbum.');
  return r.album;
}

module.exports = { scan, album, parseAlbum, parseAlbumList };

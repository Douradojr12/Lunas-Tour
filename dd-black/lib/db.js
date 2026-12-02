// Banco de dados simples em arquivo JSON (data/db.json), com gravação atômica.
const fs = require('fs');
const path = require('path');
const seed = require('../public/js/seed.js');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const UPLOADS = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

function deepMerge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out = Object.assign({}, base);
  for (const k of Object.keys(over || {})) out[k] = deepMerge(base[k], over[k]);
  return out;
}

let state;
function load() {
  if (fs.existsSync(FILE)) {
    state = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    // garante que configurações novas apareçam em bancos antigos
    state.settings = deepMerge(seed.settings, state.settings || {});
    state.products = state.products || [];
    state.orders = state.orders || [];
  } else {
    state = { settings: JSON.parse(JSON.stringify(seed.settings)), products: JSON.parse(JSON.stringify(seed.products)), orders: [], orderSeq: 1000 };
    save();
  }
  return state;
}

let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 50);
}
function flush() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, FILE);
}

module.exports = { load, save, flush, get: () => state, DATA_DIR, UPLOADS, deepMerge };

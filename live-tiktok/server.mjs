// Ponte entre a sua live do TikTok e o jogo.
// Uso:  node server.mjs SEU_USUARIO      (sem o @)
//       node server.mjs                  (so modo teste, sem TikTok)
// Depois abra http://localhost:8080 (ou coloque essa URL como "Fonte de navegador").

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const PORT = Number(process.env.PORT || 8080);
const usuario = (process.argv[2] || '').replace(/^@/, '').trim();
const pasta = path.dirname(fileURLToPath(import.meta.url));

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(pasta, 'jogo.html')).pipe(res);
  } else {
    res.writeHead(404).end();
  }
});

const wss = new WebSocketServer({ server });
let ultimoStatus = { t: 'status', msg: usuario ? 'Conectando...' : 'Modo teste (sem TikTok)' };
const enviar = (obj) => {
  if (obj.t === 'status') ultimoStatus = obj;
  const s = JSON.stringify(obj);
  for (const c of wss.clients) if (c.readyState === 1) c.send(s);
};
wss.on('connection', (ws) => ws.send(JSON.stringify(ultimoStatus)));

let reconectar = () => {};
const erroSolto = (e) => {
  console.log(`  Conexao com o TikTok caiu (${String(e?.message || e).slice(0, 120)}). Tentando de novo em 10s...`);
  enviar({ t: 'status', msg: 'Reconectando...' });
  reconectar();
};
process.on('uncaughtException', erroSolto);
process.on('unhandledRejection', erroSolto);

server.listen(PORT, () => {
  console.log(`\n  Jogo rodando em  http://localhost:${PORT}`);
  console.log(`  Modo demo (plateia falsa): http://localhost:${PORT}/?demo\n`);
});

if (!usuario) {
  console.log('  Nenhum usuario informado: rodando so em modo teste.');
  console.log('  Para conectar na live:  node server.mjs SEU_USUARIO\n');
} else {
  conectar();
}

// Os dados do TikTok mudam de formato de vez em quando: aceitamos os nomes antigos e os novos.
const primeira = (img) => img?.urlList?.[0] || img?.url?.[0] || '';
function quem(data) {
  const u = data.user || {};
  const id = u.displayId || u.uniqueId || u.id || u.userId;
  return {
    id: String(id || Math.random()),
    name: u.nickname || u.displayId || u.uniqueId || 'anonimo',
    avatar: primeira(u.avatarThumb) || primeira(u.profilePicture) || primeira(u.avatarMedium) || '',
  };
}

function conectar() {
  // fetchRoomInfoOnConnect e enableExtendedGiftInfo desligados: no plano gratuito
  // do servidor de assinatura essas chamadas sao bloqueadas e impediam a conexao.
  const conn = new TikTokLiveConnection(usuario, { fetchRoomInfoOnConnect: false, enableExtendedGiftInfo: false });
  const streaks = new Map();

  conn.on(WebcastEvent.CHAT, (d) => enviar({ t: 'chat', ...quem(d), text: d.content ?? d.comment ?? '' }));
  conn.on(WebcastEvent.LIKE, (d) => enviar({ t: 'like', ...quem(d), count: d.count || d.likeCount || 1 }));
  conn.on(WebcastEvent.FOLLOW, (d) => enviar({ t: 'follow', ...quem(d) }));
  conn.on(WebcastEvent.SHARE, (d) => enviar({ t: 'share', ...quem(d) }));
  conn.on(WebcastEvent.MEMBER, (d) => enviar({ t: 'member', ...quem(d) }));

  conn.on(WebcastEvent.GIFT, (d) => {
    const p = quem(d);
    const g = d.gift || {};
    const det = d.giftDetails || {};
    const diamonds = g.diamondCount || det.diamondCount || 1;
    const gift = g.name || det.giftName || 'Presente';
    const tipo = g.type ?? det.giftType;
    const total = d.repeatCount || 1;
    let count = total;
    console.log(`  Presente: ${p.name} mandou ${gift} x${total} (${diamonds} diamantes cada)${d.repeatEnd ? ' [fim do combo]' : ''}`);

    // Presentes em sequencia (combo): manda so o que aumentou desde o ultimo evento
    if (tipo === 1) {
      const chave = p.id + ':' + d.giftId;
      const antes = streaks.get(chave) || 0;
      count = total >= antes ? total - antes : total;
      if (d.repeatEnd) streaks.delete(chave);
      else streaks.set(chave, total);
    }
    if (count > 0) enviar({ t: 'gift', ...p, gift, diamonds, count });
  });

  let agendado = false;
  const reagendar = (ms) => { if (!agendado) { agendado = true; setTimeout(() => { agendado = false; tentar(); }, ms); } };
  conn.on(ControlEvent.DISCONNECTED, () => {
    enviar({ t: 'status', msg: 'Desconectado, tentando de novo...' });
    reagendar(10000);
  });
  conn.on(ControlEvent.ERROR, ({ info }) => console.log('  Aviso:', info || 'erro'));
  // se o TikTok recusar a conexao no meio do caminho, nao deixa o programa fechar: tenta de novo
  reconectar = () => { try { conn.disconnect(); } catch (e) {} reagendar(10000); };

  async function tentar() {
    try {
      const estado = await conn.connect();
      console.log(`  CONECTADO na live de @${usuario}! Comentarios, curtidas e presentes ja estao indo pro jogo.`);
      enviar({ t: 'status', msg: `Ao vivo: @${usuario}` });
    } catch (e) {
      console.log(`  Nao consegui conectar (${e.message}). A live ja esta aberta? Tentando de novo em 15s...`);
      enviar({ t: 'status', msg: 'Esperando a live comecar...' });
      reagendar(15000);
    }
  }
  tentar();
}

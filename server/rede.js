// Acompanha o IP do servidor: se o endereço usado pela TV, pelo totem e pelos outros PCs deixar de existir,
// o painel avisa o administrador. O IP de referência é o da primeira execução (ou o último confirmado por ele).
const dgram = require('dgram');
const os = require('os');
const { db } = require('./db');

const CHAVE = 'ip_referencia';
const PRIVADO = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const VIRTUAL = /vpn|tailscale|wireguard|zerotier|\btun|\btap|^wg|docker|virtualbox|vmware|\(wsl|default switch/i;

const lerReferencia = () => db.prepare('SELECT valor FROM config WHERE chave = ?').get(CHAVE)?.valor || null;
const gravarReferencia = (ip) => db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(CHAVE, ip);

function enderecos() {
  try {
    return Object.entries(os.networkInterfaces()).flatMap(([nome, lista]) => (lista || [])
      .filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ nome, ip: i.address })));
  } catch { return []; }
}

/** IP que sai para o roteador. O connect de UDP só consulta a tabela de rotas: nenhum pacote é enviado. */
function ipDaRota() {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    const fim = (ip) => { try { s.close(); } catch { /* já fechado */ } resolve(ip); };
    s.once('error', () => fim(null));
    s.connect(9, '198.51.100.1', () => fim(s.address().address));
  });
}

let alerta = null; // { anterior, atual }

/** Confere o IP. Devolve o alerta quando ele acabou de surgir (ou mudou de novo); senão, null. */
async function verificar() {
  const rota = await ipDaRota();
  const lista = enderecos();
  // VPN e redes virtuais não servem de referência; sem rede, espera a próxima verificação
  const atual = lista.find((e) => e.ip === rota && PRIVADO.test(e.ip) && !VIRTUAL.test(e.nome))?.ip;
  const referencia = lerReferencia();
  if (referencia && lista.some((e) => e.ip === referencia)) { alerta = null; return null; }
  if (!atual) return null;
  if (!referencia) { gravarReferencia(atual); return null; }
  if (alerta?.atual === atual) return null;
  alerta = { anterior: referencia, atual };
  return alerta;
}

/** O administrador já atualizou os aparelhos: o IP atual vira a nova referência. */
function confirmar() {
  if (alerta) gravarReferencia(alerta.atual);
  alerta = null;
}

module.exports = { verificar, confirmar, alertaAtual: () => alerta };

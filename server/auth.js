// Autenticação: hash de senha (scrypt), política de senhas, sessões por token,
// controle de perfil, troca obrigatória de senha e proteção contra força bruta.
const crypto = require('crypto');
const { db, getConfig } = require('./db');
const { registrar } = require('./seguranca');

const NIVEL = { atendente: 1, gerente: 2, admin: 3 };
// Uma sessão dura no máximo um turno (12 h), mesmo em uso; sem uso, termina após o tempo de inatividade configurado.
const SESSAO_HORAS = 12;
const INATIVIDADE_OPCOES = [5, 10, 15, 30, 60];
const inatividadeMin = () => {
  const m = Number(getConfig().inatividade_min);
  return INATIVIDADE_OPCOES.includes(m) ? m : 15;
};
const SENHA_MINIMA = 8;

// ---------- senhas ----------
function hashSenha(senha) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(senha), salt, 64).toString('hex')}`;
}

function verificarSenha(senha, armazenado) {
  const [salt, hash] = String(armazenado).split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(String(senha), salt, 64);
  const esperado = Buffer.from(hash, 'hex');
  return esperado.length === calc.length && crypto.timingSafeEqual(esperado, calc);
}

// Hash fixo usado quando o usuário não existe: o login leva o mesmo tempo
// e não revela quais usuários existem.
const HASH_FICTICIO = hashSenha(crypto.randomBytes(16).toString('hex'));
function verificarLogin(usuario, senha) {
  if (!usuario) { verificarSenha(senha, HASH_FICTICIO); return false; }
  return verificarSenha(senha, usuario.senha_hash);
}

const SENHAS_FRACAS = new Set([
  'admin123', '12345678', '123456789', '1234567890', 'senha123', 'senha1234', 'password', 'password1',
  'qwerty123', 'abc12345', '11111111', '00000000', 'clinica123', 'mudar123', 'ssc12345',
]);

/** Devolve a mensagem de erro se a senha não atende à política, ou null se está boa. */
function problemaNaSenha(senha, { usuario = '', nome = '' } = {}) {
  const s = String(senha || '');
  if (s.length < SENHA_MINIMA) return `A senha deve ter ao menos ${SENHA_MINIMA} caracteres.`;
  if (s.length > 128) return 'A senha deve ter no máximo 128 caracteres.';
  const baixa = s.toLowerCase();
  if (SENHAS_FRACAS.has(baixa) || /^(.)\1+$/.test(s)) return 'Esta senha é muito fácil de adivinhar. Escolha outra.';
  if (usuario && baixa.includes(String(usuario).toLowerCase())) return 'A senha não pode conter o nome de usuário.';
  const primeiroNome = String(nome).trim().split(/\s+/)[0]?.toLowerCase();
  if (primeiroNome && primeiroNome.length >= 4 && baixa.includes(primeiroNome)) return 'A senha não pode conter o seu nome.';
  if (!/[a-zA-Z]/.test(s) || !/[0-9]/.test(s)) return 'A senha deve ter letras e números.';
  return null;
}

// ---------- sessões ----------
function criarSessao(usuarioId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT INTO sessoes (token, usuario_id, ultimo_uso) VALUES (?, ?, datetime('now','localtime'))").run(token, usuarioId);
  return token;
}

function encerrarSessao(token) {
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
}

/** Encerra todas as sessões do usuário, menos a indicada (ex.: depois de trocar a senha). */
function encerrarOutrasSessoes(usuarioId, tokenMantido = '') {
  db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(usuarioId, tokenMantido);
}

// margem para o relógio do aviso e para requisições em andamento
const FOLGA_S = 60;

function limparSessoesExpiradas() {
  return Number(db.prepare(`DELETE FROM sessoes
     WHERE criado_em < datetime('now','localtime', ?)
        OR COALESCE(ultimo_uso, criado_em) < datetime('now','localtime', ?)`)
    .run(`-${SESSAO_HORAS} hours`, `-${inatividadeMin() * 60 + FOLGA_S} seconds`).changes);
}

/** Sessão do token: { usuario } válida, { ociosa: true } vencida por inatividade, ou null. */
function sessaoDoToken(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const r = db.prepare(`
    SELECT u.id, u.nome, u.usuario, u.perfil, u.trocar_senha,
           COALESCE(s.ultimo_uso, s.criado_em) < datetime('now','localtime', ?) AS ociosa
      FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token = ? AND u.ativo = 1
       AND s.criado_em >= datetime('now','localtime', ?)
  `).get(`-${inatividadeMin() * 60 + FOLGA_S} seconds`, token, `-${SESSAO_HORAS} hours`);
  if (!r) return null;
  const { ociosa, ...usuario } = r;
  return ociosa ? { ociosa: true, usuario } : { usuario };
}
const usuarioDoToken = (token) => { const s = sessaoDoToken(token); return s && !s.ociosa ? s.usuario : null; };

/**
 * Registra o uso da sessão. O painel informa há quantos segundos não há teclado/mouse/toque
 * (cabeçalho X-SSC-Ocioso): atualizações automáticas da tela não contam como uso.
 */
function registrarUso(req, token) {
  const ocioso = Math.min(Math.max(parseInt(req.headers['x-ssc-ocioso'], 10) || 0, 0), 86400);
  if (ocioso > inatividadeMin() * 60 + FOLGA_S) return false;
  db.prepare(`UPDATE sessoes SET ultimo_uso = max(COALESCE(ultimo_uso, criado_em), datetime('now','localtime', ?)) WHERE token = ?`)
    .run(`-${ocioso} seconds`, token);
  return true;
}

function tokenDaRequisicao(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

class HttpError extends Error {
  constructor(status, message, codigo) { super(message); this.status = status; this.codigo = codigo; }
}

/**
 * Middleware: exige login e um perfil mínimo (atendente < gerente < admin).
 * Quem precisa trocar a senha só acessa as rotas marcadas com { permitirTrocaPendente: true }.
 */
function exigir(perfilMinimo = 'atendente', { permitirTrocaPendente = false } = {}) {
  return (req, res, next) => {
    const token = tokenDaRequisicao(req);
    const sessao = sessaoDoToken(token);
    if (!sessao) return next(new HttpError(401, 'Sessão expirada. Faça login novamente.'));
    if (sessao.ociosa || !registrarUso(req, token)) {
      encerrarSessao(token);
      registrar(req, 'sessao_expirada', `sem uso por mais de ${inatividadeMin()} min`, sessao.usuario);
      return next(new HttpError(401, 'Tela bloqueada por inatividade. Digite a senha para continuar.', 'INATIVIDADE'));
    }
    const { usuario } = sessao;
    if (usuario.trocar_senha && !permitirTrocaPendente) {
      return next(new HttpError(403, 'Defina uma nova senha para continuar.', 'TROCAR_SENHA'));
    }
    if (NIVEL[usuario.perfil] < NIVEL[perfilMinimo]) return next(new HttpError(403, 'Sem permissão para esta ação.'));
    req.usuario = usuario;
    req.token = token;
    next();
  };
}

// ---------- proteção contra força bruta ----------
// Por usuário+IP: 5 erros -> 1 min de bloqueio (dobra a cada novo bloqueio, até 30 min).
// Por IP (qualquer usuário): 20 erros em 15 min -> 15 min de bloqueio.
const tentativas = new Map();
const MINUTO = 60_000;
function estado(chave) {
  let t = tentativas.get(chave);
  if (!t) { t = { falhas: 0, bloqueadoAte: 0, bloqueios: 0, inicio: Date.now() }; tentativas.set(chave, t); }
  return t;
}
function bloqueioRestante(ip, usuario) {
  const agora = Date.now();
  const chaves = [`u|${ip}|${String(usuario || '').toLowerCase()}`, `ip|${ip}`];
  const fim = Math.max(...chaves.map((c) => tentativas.get(c)?.bloqueadoAte || 0));
  return fim > agora ? Math.ceil((fim - agora) / 1000) : 0;
}
function registrarFalha(ip, usuario) {
  const agora = Date.now();
  const u = estado(`u|${ip}|${String(usuario || '').toLowerCase()}`);
  u.falhas += 1;
  if (u.falhas >= 5) {
    u.bloqueios += 1;
    u.bloqueadoAte = agora + Math.min(30, 2 ** (u.bloqueios - 1)) * MINUTO;
    u.falhas = 0;
  }
  const i = estado(`ip|${ip}`);
  if (agora - i.inicio > 15 * MINUTO) { i.falhas = 0; i.inicio = agora; }
  i.falhas += 1;
  if (i.falhas >= 20) { i.bloqueadoAte = agora + 15 * MINUTO; i.falhas = 0; i.inicio = agora; }
  return bloqueioRestante(ip, usuario);
}
function limparFalhas(ip, usuario) { tentativas.delete(`u|${ip}|${String(usuario || '').toLowerCase()}`); }
// limpeza periódica para o mapa não crescer sem limite
setInterval(() => {
  const agora = Date.now();
  for (const [chave, t] of tentativas) {
    if (t.bloqueadoAte < agora && agora - t.inicio > 60 * MINUTO) tentativas.delete(chave);
  }
}, 10 * MINUTO).unref();

module.exports = {
  NIVEL, SENHA_MINIMA, INATIVIDADE_OPCOES, SESSAO_HORAS, inatividadeMin, hashSenha, verificarSenha, verificarLogin, problemaNaSenha,
  criarSessao, encerrarSessao, encerrarOutrasSessoes, limparSessoesExpiradas,
  exigir, HttpError, bloqueioRestante, registrarFalha, limparFalhas,
};

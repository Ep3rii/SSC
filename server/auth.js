// Autenticação: hash de senha (scrypt), política de senhas, sessões por token,
// controle de perfil, troca obrigatória de senha e proteção contra força bruta.
const crypto = require('crypto');
const { db } = require('./db');

const NIVEL = { atendente: 1, gerente: 2, admin: 3 };
const SESSAO_DIAS = 7;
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
  db.prepare('INSERT INTO sessoes (token, usuario_id) VALUES (?, ?)').run(token, usuarioId);
  return token;
}

function encerrarSessao(token) {
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
}

/** Encerra todas as sessões do usuário, menos a indicada (ex.: depois de trocar a senha). */
function encerrarOutrasSessoes(usuarioId, tokenMantido = '') {
  db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(usuarioId, tokenMantido);
}

function limparSessoesExpiradas() {
  return Number(db.prepare("DELETE FROM sessoes WHERE criado_em < datetime('now','localtime', ?)").run(`-${SESSAO_DIAS} days`).changes);
}

function usuarioDoToken(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.prepare(`
    SELECT u.id, u.nome, u.usuario, u.perfil, u.trocar_senha
      FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token = ? AND u.ativo = 1
       AND s.criado_em >= datetime('now','localtime', ?)
  `).get(token, `-${SESSAO_DIAS} days`) || null;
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
    const usuario = usuarioDoToken(token);
    if (!usuario) return next(new HttpError(401, 'Sessão expirada. Faça login novamente.'));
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
  NIVEL, SENHA_MINIMA, hashSenha, verificarSenha, verificarLogin, problemaNaSenha,
  criarSessao, encerrarSessao, encerrarOutrasSessoes, limparSessoesExpiradas,
  exigir, HttpError, bloqueioRestante, registrarFalha, limparFalhas,
};

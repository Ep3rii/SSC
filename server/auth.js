// Autenticação: hash de senha (scrypt), sessões por token e controle de perfil
const crypto = require('crypto');
const { db } = require('./db');

const NIVEL = { atendente: 1, gerente: 2, admin: 3 };
const SESSAO_DIAS = 7;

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

function criarSessao(usuarioId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessoes (token, usuario_id) VALUES (?, ?)').run(token, usuarioId);
  return token;
}

function encerrarSessao(token) {
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
}

function usuarioDoToken(token) {
  if (!token) return null;
  return db.prepare(`
    SELECT u.id, u.nome, u.usuario, u.perfil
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
  constructor(status, message) { super(message); this.status = status; }
}

// Middleware: exige login e um perfil mínimo (atendente < gerente < admin)
function exigir(perfilMinimo = 'atendente') {
  return (req, res, next) => {
    const token = tokenDaRequisicao(req);
    const usuario = usuarioDoToken(token);
    if (!usuario) return next(new HttpError(401, 'Sessão expirada. Faça login novamente.'));
    if (NIVEL[usuario.perfil] < NIVEL[perfilMinimo]) return next(new HttpError(403, 'Sem permissão para esta ação.'));
    req.usuario = usuario;
    req.token = token;
    next();
  };
}

// Proteção simples contra força bruta no login
const tentativas = new Map();
function loginBloqueado(chave) {
  const t = tentativas.get(chave);
  return t && t.bloqueadoAte > Date.now();
}
function registrarFalha(chave) {
  const t = tentativas.get(chave) || { falhas: 0, bloqueadoAte: 0 };
  t.falhas += 1;
  if (t.falhas >= 5) { t.bloqueadoAte = Date.now() + 60_000; t.falhas = 0; }
  tentativas.set(chave, t);
}
function limparFalhas(chave) { tentativas.delete(chave); }

module.exports = {
  NIVEL, hashSenha, verificarSenha, criarSessao, encerrarSessao, exigir, HttpError,
  loginBloqueado, registrarFalha, limparFalhas,
};

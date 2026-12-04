// Segurança da aplicação web: cabeçalhos HTTP e registro de auditoria.
const { db, agora } = require('./db');

// Política de conteúdo: só o próprio servidor carrega scripts, fontes e conexões.
// 'unsafe-inline' em estilos é necessário para atributos style (larguras de barras) e o <style> da página inicial;
// nenhum script inline é permitido.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** Cabeçalhos de segurança em todas as respostas; API nunca vai para cache. */
function cabecalhos({ https = false } = {}) {
  return (req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (https) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  };
}

// ---------- auditoria ----------
// Registra ações administrativas e de segurança. NUNCA grava dados de pacientes
// (nomes, telefones, documentos): só ids, códigos de senha e nomes de usuários do sistema.
const inserir = db.prepare('INSERT INTO auditoria (quando, usuario_id, usuario, acao, detalhe, ip) VALUES (?, ?, ?, ?, ?, ?)');

function registrar(req, acao, detalhe = '', usuario = req?.usuario) {
  try {
    inserir.run(agora(), usuario?.id ?? null, usuario?.usuario ?? null, acao, detalhe ? String(detalhe).slice(0, 500) : null, req?.ip ?? null);
  } catch (e) {
    console.error('[SSC] falha ao registrar auditoria:', e.message);
  }
}

function listarAuditoria(data) {
  return db.prepare("SELECT * FROM auditoria WHERE substr(quando, 1, 10) = ? ORDER BY id DESC LIMIT 2000").all(data);
}

module.exports = { cabecalhos, registrar, listarAuditoria };

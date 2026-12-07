// Segurança da aplicação web: cabeçalhos HTTP e trilha de auditoria.
const crypto = require('crypto');
const { db, agora } = require('./db');

// Política de conteúdo: só o próprio servidor carrega scripts, fontes e conexões.
// 'unsafe-inline' em estilos é necessário para atributos style (larguras de barras) e alguns <style>;
// nenhum script inline é permitido.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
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
    // o service worker precisa sempre da versão atual
    if (req.path === '/sw.js') res.setHeader('Cache-Control', 'no-cache');
    next();
  };
}

// ===================== auditoria =====================
// Registra ações de segurança, administrativas e operacionais. NUNCA grava dados de pacientes
// (nome, telefone, documento, observações): só códigos de senha, ids, datas e nomes de usuários do sistema.
// Cada registro guarda o hash do anterior (SHA-256): alterar ou apagar um registro direto no banco
// quebra a cadeia, e a verificação de integridade aponta onde.

const temColuna = (coluna) => db.prepare('PRAGMA table_info(auditoria)').all().some((c) => c.name === coluna);
if (!temColuna('hash')) {
  db.exec('ALTER TABLE auditoria ADD COLUMN hash_anterior TEXT');
  db.exec('ALTER TABLE auditoria ADD COLUMN hash TEXT');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria (usuario, quando)');
db.exec('CREATE INDEX IF NOT EXISTS idx_auditoria_acao ON auditoria (acao, quando)');

const conteudoDoRegistro = (r) => JSON.stringify([r.quando, r.usuario_id ?? null, r.usuario ?? null, r.acao, r.detalhe ?? null, r.ip ?? null, r.hash_anterior ?? '']);
const calcularHash = (r) => crypto.createHash('sha256').update(conteudoDoRegistro(r)).digest('hex');

// registros antigos (de antes da cadeia): encadeia uma vez, na ordem
(function encadearAntigos() {
  const pendentes = db.prepare('SELECT * FROM auditoria WHERE hash IS NULL ORDER BY id').all();
  if (!pendentes.length) return;
  let anterior = db.prepare('SELECT hash FROM auditoria WHERE hash IS NOT NULL ORDER BY id DESC LIMIT 1').get()?.hash || '';
  const atualizar = db.prepare('UPDATE auditoria SET hash_anterior = ?, hash = ? WHERE id = ?');
  for (const r of pendentes) {
    r.hash_anterior = anterior;
    anterior = calcularHash(r);
    atualizar.run(r.hash_anterior, anterior, r.id);
  }
}());

const inserir = db.prepare('INSERT INTO auditoria (quando, usuario_id, usuario, acao, detalhe, ip, hash_anterior, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const ultimoHash = db.prepare('SELECT hash FROM auditoria ORDER BY id DESC LIMIT 1');

function registrar(req, acao, detalhe = '', usuario = req?.usuario) {
  try {
    const r = {
      quando: agora(),
      usuario_id: usuario?.id ?? null,
      usuario: usuario?.usuario ?? null,
      acao,
      detalhe: detalhe ? String(detalhe).slice(0, 500) : null,
      ip: req?.ip ? String(req.ip).replace(/^::ffff:/, '') : null,
      hash_anterior: ultimoHash.get()?.hash || '',
    };
    inserir.run(r.quando, r.usuario_id, r.usuario, r.acao, r.detalhe, r.ip, r.hash_anterior, calcularHash(r));
  } catch (e) {
    console.error('[SSC] falha ao registrar auditoria:', e.message);
  }
}
/** Eventos do próprio sistema (sem usuário nem requisição). */
const registrarSistema = (acao, detalhe = '') => registrar(null, acao, detalhe, null);

// categorias para os filtros e o resumo
const CATEGORIAS = {
  acesso: ['login', 'logout', 'login_falhou', 'login_bloqueado', 'senha_trocada', 'sessao_bloqueada', 'sessao_expirada'],
  usuarios: ['usuario_criado', 'usuario_alterado'],
  cadastros: ['local_criado', 'local_alterado', 'profissional_criado', 'profissional_alterado'],
  configuracoes: ['config_alterada'],
  atendimento: ['senha_emitida', 'senha_chamada', 'senha_status', 'senha_encaminhada', 'senhas_encerradas'],
  agenda: ['agendamento_criado', 'agendamento_alterado', 'agendamento_status', 'agendamento_checkin'],
  sistema: ['servidor_iniciado', 'backup', 'anonimizacao', 'certificado_emitido', 'ip_alterado', 'ip_confirmado', 'auditoria_exportada', 'auditoria_verificada'],
};
const categoriaDe = (acao) => Object.keys(CATEGORIAS).find((c) => CATEGORIAS[c].includes(acao)) || 'sistema';

function filtrosSql({ de, ate, usuario, categoria, q, acao }) {
  const onde = ['quando >= ?', 'quando <= ?'];
  const params = [`${de} 00:00:00`, `${ate} 23:59:59`];
  if (usuario === '(sistema)') onde.push('usuario IS NULL');
  else if (usuario) { onde.push('usuario = ?'); params.push(usuario); }
  if (acao) { onde.push('acao = ?'); params.push(acao); }
  else if (categoria && CATEGORIAS[categoria]) {
    onde.push(`acao IN (${CATEGORIAS[categoria].map(() => '?').join(',')})`);
    params.push(...CATEGORIAS[categoria]);
  }
  if (q) {
    onde.push("(detalhe LIKE ? ESCAPE '\\' OR usuario LIKE ? ESCAPE '\\' OR ip LIKE ? ESCAPE '\\')");
    const termo = `%${String(q).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    params.push(termo, termo, termo);
  }
  return { where: onde.join(' AND '), params };
}

/** Consulta com filtros, resumo e paginação (100 por página). */
function consultarAuditoria(filtros) {
  const { where, params } = filtrosSql(filtros);
  const porPagina = 100;
  const total = db.prepare(`SELECT COUNT(*) AS n FROM auditoria WHERE ${where}`).get(...params).n;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(Math.max(1, Number(filtros.pagina) || 1), paginas);
  const itens = db.prepare(`SELECT id, quando, usuario, acao, detalhe, ip FROM auditoria WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, porPagina, (pagina - 1) * porPagina)
    .map((r) => ({ ...r, categoria: categoriaDe(r.acao) }));
  const porAcao = Object.fromEntries(db.prepare(`SELECT acao, COUNT(*) AS n FROM auditoria WHERE ${where} GROUP BY acao`).all(...params).map((r) => [r.acao, r.n]));
  const soma = (lista) => lista.reduce((t, a) => t + (porAcao[a] || 0), 0);
  // período sem filtro de usuário/categoria, para a lista de usuários do filtro
  const usuarios = db.prepare('SELECT DISTINCT usuario FROM auditoria WHERE quando >= ? AND quando <= ? AND usuario IS NOT NULL ORDER BY usuario')
    .all(`${filtros.de} 00:00:00`, `${filtros.ate} 23:59:59`).map((r) => r.usuario);
  return {
    itens, total, pagina, paginas, usuarios,
    resumo: {
      total,
      logins: porAcao.login || 0,
      falhas: porAcao.login_falhou || 0,
      bloqueios: porAcao.login_bloqueado || 0,
      administrativas: soma([...CATEGORIAS.usuarios, ...CATEGORIAS.cadastros, ...CATEGORIAS.configuracoes, 'senhas_encerradas']),
    },
  };
}

/** Todos os registros do filtro (para exportação), em ordem cronológica. */
function exportarAuditoria(filtros) {
  const { where, params } = filtrosSql(filtros);
  return db.prepare(`SELECT id, quando, usuario, acao, detalhe, ip, hash FROM auditoria WHERE ${where} ORDER BY id LIMIT 100000`).all(...params);
}

/** Refaz a cadeia de hashes. Registros removidos pela retenção (2 anos) não quebram: a cadeia começa no mais antigo restante. */
function verificarIntegridade() {
  let anterior = null;
  let verificados = 0;
  for (const r of db.prepare('SELECT * FROM auditoria ORDER BY id').iterate()) {
    if (anterior !== null && r.hash_anterior !== anterior) return { integra: false, verificados, problema_id: r.id, motivo: 'registro anterior alterado ou removido' };
    if (calcularHash(r) !== r.hash) return { integra: false, verificados, problema_id: r.id, motivo: 'registro alterado' };
    anterior = r.hash;
    verificados += 1;
  }
  return { integra: true, verificados, problema_id: null };
}

module.exports = { cabecalhos, registrar, registrarSistema, consultarAuditoria, exportarAuditoria, verificarIntegridade, CATEGORIAS };

// SSC - Sistema de Senhas de Consultórios/Clínicas
// Um único servidor atende as três telas:
//   /painel  -> central de agendamento e gerenciamento (PC)
//   /tv      -> chamada de senhas (TV)
//   /totem   -> auto-atendimento para emissão de senhas
const express = require('express');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');
const { db, hoje, agora, getConfig, setConfig, seed, DATA_DIR, primeiroAcessoPendente, concluirPrimeiroAcesso } = require('./db');
const httpsLocal = require('./https-local');
const auth = require('./auth');
const { exigir, HttpError, NIVEL } = auth;
const seguranca = require('./seguranca');
const rede = require('./rede');
const manutencao = require('./manutencao');
const VERSAO = require('../package.json').version;
const { registrar, registrarSistema } = seguranca;

seed(auth.hashSenha);
// Instalações antigas: quem ainda usa a senha inicial é obrigado a trocá-la no próximo acesso
for (const u of db.prepare('SELECT id, senha_hash FROM usuarios WHERE trocar_senha = 0').all()) {
  if (auth.verificarSenha('admin123', u.senha_hash)) db.prepare('UPDATE usuarios SET trocar_senha = 1 WHERE id = ?').run(u.id);
}

// HTTPS opcional: SSC_TLS_CERT e SSC_TLS_KEY apontam para o certificado e a chave (PEM)
const TLS = process.env.SSC_TLS_CERT && process.env.SSC_TLS_KEY
  ? { cert: fs.readFileSync(process.env.SSC_TLS_CERT), key: fs.readFileSync(process.env.SSC_TLS_KEY) }
  : null;

const app = express();
app.disable('x-powered-by');
app.use(seguranca.cabecalhos({ https: !!TLS }));
app.use(express.json({ limit: '100kb' }));
const server = TLS ? https.createServer(TLS, app) : http.createServer(app);
// Tempo real só para páginas deste mesmo servidor
const io = new Server(server, { serveClient: true, maxHttpBufferSize: 1e5 });

// HTTPS automático da clínica (SSC_HTTPS=auto): porta extra com certificado próprio, sem desligar o HTTP.
// Não se envia HSTS nesse modo: ele forçaria HTTPS também na porta HTTP e quebraria TVs/totens ainda sem o certificado.
const PORTA_HTTPS = Number(process.env.SSC_PORTA_HTTPS) || 3443;
const PASTA_CERTIFICADOS = path.join(DATA_DIR, 'https');
let certificados = null;
let servidorHttps = null;
let renovarCertificado = () => {};
if (!TLS && process.env.SSC_HTTPS === 'auto') {
  try {
    certificados = httpsLocal.garantirCertificados(PASTA_CERTIFICADOS, getConfig().nome_clinica);
    servidorHttps = https.createServer(certificados.tls, app);
    io.attach(servidorHttps);
    // IP mudou ou certificado perto de vencer: emite outro (mesma AC) e troca sem reiniciar
    renovarCertificado = () => {
      try {
        const novo = httpsLocal.garantirCertificados(PASTA_CERTIFICADOS, getConfig().nome_clinica);
        if (novo.renovado) { servidorHttps.setSecureContext(novo.tls); certificados = novo; registrarSistema('certificado_emitido', 'certificado HTTPS renovado (IP ou validade)'); }
      } catch (e) { console.error('[SSC] HTTPS: falha ao renovar o certificado:', e.message); }
    };
    setInterval(renovarCertificado, 6 * 60 * 60 * 1000).unref();
  } catch (e) {
    console.error('[SSC] HTTPS automático desativado:', e.message);
  }
}

const WEB = path.join(__dirname, '..', 'web');

// ===================== utilidades =====================
const txt = (v, max = 200) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim().slice(0, max);
  return s === '' ? null : s;
};
const int = (v) => (v === undefined || v === null || v === '' ? null : Number.parseInt(v, 10));
const exigirCampo = (v, nome) => {
  if (v === null || v === undefined || Number.isNaN(v)) throw new HttpError(400, `Informe ${nome}.`);
  return v;
};

const SQL_SENHA = `
  SELECT s.*,
         l.nome AS local_nome, l.tipo AS local_tipo,
         c.nome AS consultorio_nome, c.profissional AS consultorio_profissional,
         u.nome AS chamada_por_nome,
         pr.nome AS agenda_profissional
    FROM senhas s
    LEFT JOIN locais l   ON l.id = s.local_id
    LEFT JOIN locais c   ON c.id = s.consultorio_id
    LEFT JOIN usuarios u ON u.id = s.chamada_por
    LEFT JOIN agendamentos ag  ON ag.id = s.agendamento_id
    LEFT JOIN profissionais pr ON pr.id = ag.profissional_id`;

const buscarSenha = (id) => db.prepare(`${SQL_SENHA} WHERE s.id = ?`).get(id);

function buscarLocal(id, tipo) {
  const local = db.prepare('SELECT * FROM locais WHERE id = ? AND ativo = 1').get(id);
  if (!local) throw new HttpError(404, 'Local não encontrado.');
  if (tipo && local.tipo !== tipo) throw new HttpError(400, `O local deve ser um ${tipo === 'guiche' ? 'guichê' : 'consultório'}.`);
  return local;
}

// Gera o próximo código do dia: N001 (normal), P001 (preferencial), C001 (consultório)
function proximoCodigo(prefixo) {
  const { n } = db.prepare(
    "SELECT COUNT(*) AS n FROM senhas WHERE data = ? AND substr(codigo, 1, 1) = ?"
  ).get(hoje(), prefixo);
  return `${prefixo}${String(n + 1).padStart(3, '0')}`;
}

function criarSenha({ fila, prioridade = 0, origem, paciente = null, consultorioId = null, agendamentoId = null, senhaOrigemId = null, usuarioId = null }) {
  const prefixo = fila === 'consultorio' ? 'C' : (prioridade ? 'P' : 'N');
  const codigo = proximoCodigo(prefixo);
  const r = db.prepare(`
    INSERT INTO senhas (codigo, fila, prioridade, origem, paciente, consultorio_id, agendamento_id, senha_origem_id, data, criada_em, criada_por)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(codigo, fila, prioridade ? 1 : 0, origem, paciente, consultorioId, agendamentoId, senhaOrigemId, hoje(), agora(), usuarioId);
  notificar(fila);
  return buscarSenha(r.lastInsertRowid);
}

// ===================== tempo real =====================
function notificar(fila) {
  io.emit('atualizacao', { fila });
}

function formatarNome(nome, formato) {
  // 'oculto' e 'campainha': a TV mostra só a senha, sem o nome
  if (!nome || formato === 'oculto' || formato === 'campainha') return null;
  if (formato === 'completo') return nome;
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

// Dados públicos de uma chamada (o que aparece na TV)
function chamadaPublica(s, cfg = getConfig()) {
  return {
    id: s.id,
    codigo: s.codigo,
    fila: s.fila,
    prioridade: s.prioridade,
    agendada: !!s.agendamento_id,
    paciente: s.fila === 'consultorio' ? formatarNome(s.paciente, cfg.tv_nome_formato) : null,
    primeiro_nome: s.fila === 'consultorio' && !['oculto', 'campainha'].includes(cfg.tv_nome_formato) && s.paciente ? s.paciente.trim().split(/\s+/)[0] : null,
    local: s.local_nome,
    profissional: s.local_tipo === 'consultorio' ? (s.agenda_profissional || s.consultorio_profissional) : null,
    chamada_em: s.chamada_em,
    vezes_chamada: s.vezes_chamada,
  };
}

function emitirChamada(senhaId) {
  const s = buscarSenha(senhaId);
  io.emit('chamada', chamadaPublica(s));
  notificar(s.fila);
}

// ===================== telas (arquivos estáticos) =====================
app.use(express.static(WEB, { extensions: ['html'] }));

// ===================== API pública =====================
app.get('/api/config', (req, res) => {
  const cfg = getConfig();
  res.json({
    nome_clinica: cfg.nome_clinica,
    // 'Apenas campainha': a TV toca só a campainha, sem anunciar por voz
    tv_voz: cfg.tv_voz === '1' && cfg.tv_nome_formato !== 'campainha',
    totem_mensagem: cfg.totem_mensagem,
    totem_impressao: cfg.totem_impressao === '1',
    agenda_inicio: cfg.agenda_inicio,
    agenda_fim: cfg.agenda_fim,
    agenda_intervalo: Number(cfg.agenda_intervalo) || 30,
    inatividade_min: auth.inatividadeMin(),
    // primeira instalação: a tela de login explica onde está a senha inicial (a senha em si nunca é enviada)
    primeiro_acesso: primeiroAcessoPendente(),
    https: certificados ? { porta: PORTA_HTTPS } : TLS ? { porta: PORTA } : null,
  });
});

// Certificado da clínica (público: é o que os aparelhos instalam para confiar no HTTPS)
app.get('/api/https', (req, res) => {
  if (!certificados) return res.json({ ativo: !!TLS, automatico: false });
  res.json({ ativo: true, automatico: true, porta: PORTA_HTTPS, impressao_digital: certificados.impressaoDigital, validade: certificados.validadeAc });
});
app.get('/certificado/ssc-certificado-clinica.crt', (req, res) => {
  if (!certificados) throw new HttpError(404, 'HTTPS automático não está ativo.');
  res.setHeader('Content-Type', 'application/x-x509-ca-cert');
  res.setHeader('Content-Disposition', 'attachment; filename="ssc-certificado-clinica.crt"');
  res.send(certificados.acDer);
});
app.get('/certificado/ssc-certificado-clinica.pem', (req, res) => {
  if (!certificados) throw new HttpError(404, 'HTTPS automático não está ativo.');
  res.setHeader('Content-Type', 'application/x-pem-file');
  res.setHeader('Content-Disposition', 'attachment; filename="ssc-certificado-clinica.pem"');
  res.send(certificados.acPem);
});

// Estado da TV: últimas chamadas de cada fila
app.get('/api/tv', (req, res) => {
  const cfg = getConfig();
  const ultimas = (fila) => db.prepare(`${SQL_SENHA}
      WHERE s.data = ? AND s.fila = ? AND s.chamada_em IS NOT NULL AND s.status <> 'cancelada'
      ORDER BY s.chamada_em DESC, s.id DESC LIMIT 6`).all(hoje(), fila).map((s) => chamadaPublica(s, cfg));
  res.json({ recepcao: ultimas('recepcao'), consultorio: ultimas('consultorio') });
});

// Totem: emite senha para a recepção (atendente)
const ultimoTotem = new Map();
app.post('/api/totem/senha', (req, res) => {
  const ip = req.ip;
  if (Date.now() - (ultimoTotem.get(ip) || 0) < 1500) throw new HttpError(429, 'Aguarde um instante.');
  ultimoTotem.set(ip, Date.now());
  const prioridade = req.body?.prioridade === 'preferencial' ? 1 : 0;
  const s = criarSenha({ fila: 'recepcao', prioridade, origem: 'totem' });
  const { n } = db.prepare(
    `SELECT COUNT(*) AS n FROM senhas WHERE data = ? AND fila = 'recepcao' AND status = 'aguardando'
       AND (prioridade > ? OR (prioridade = ? AND id < ?))`
  ).get(hoje(), s.prioridade, s.prioridade, s.id);
  res.json({ codigo: s.codigo, prioridade: s.prioridade, criada_em: s.criada_em, a_frente: n });
});

// ===================== autenticação =====================
const minutos = (seg) => Math.max(1, Math.ceil(seg / 60));

app.post('/api/auth/login', (req, res) => {
  const usuario = txt(req.body?.usuario, 60);
  const senha = String(req.body?.senha || '').slice(0, 200);
  const espera = auth.bloqueioRestante(req.ip, usuario);
  if (espera) throw new HttpError(429, `Muitas tentativas. Aguarde ${minutos(espera)} minuto(s).`);
  const u = usuario ? db.prepare('SELECT * FROM usuarios WHERE usuario = ? AND ativo = 1').get(usuario) : null;
  if (!auth.verificarLogin(u, senha)) {
    const bloqueio = auth.registrarFalha(req.ip, usuario);
    registrar(req, bloqueio ? 'login_bloqueado' : 'login_falhou', `usuário informado: ${usuario || '(vazio)'}`, null);
    throw new HttpError(401, 'Usuário ou senha inválidos.');
  }
  auth.limparFalhas(req.ip, usuario);
  const token = auth.criarSessao(u.id);
  registrar(req, 'login', req.body?.desbloqueio ? 'desbloqueou a tela' : '', u);
  res.json({ token, usuario: { id: u.id, nome: u.nome, usuario: u.usuario, perfil: u.perfil, trocar_senha: !!u.trocar_senha } });
});

// Bloqueio da tela por inatividade (pedido pelo painel): encerra a sessão; desbloquear = novo login
app.post('/api/auth/bloquear', (req, res) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const u = token && /^[a-f0-9]{64}$/.test(token)
    ? db.prepare('SELECT u.id, u.usuario FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?').get(token) : null;
  if (u) {
    auth.encerrarSessao(token);
    registrar(req, 'sessao_bloqueada', `sem uso por ${auth.inatividadeMin()} min`, u);
  }
  res.json({ ok: true });
});

// Uso do painel sem chamadas ao servidor (ex.: preenchendo um formulário): mantém a sessão viva
app.post('/api/auth/atividade', exigir('atendente', { permitirTrocaPendente: true }), (req, res) => res.json({ ok: true }));

app.post('/api/auth/logout', exigir('atendente', { permitirTrocaPendente: true }), (req, res) => {
  auth.encerrarSessao(req.token);
  registrar(req, 'logout');
  res.json({ ok: true });
});

app.get('/api/auth/me', exigir('atendente', { permitirTrocaPendente: true }), (req, res) => {
  res.json({ ...req.usuario, trocar_senha: !!req.usuario.trocar_senha });
});

app.post('/api/auth/trocar-senha', exigir('atendente', { permitirTrocaPendente: true }), (req, res) => {
  const { atual, nova } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.usuario.id);
  if (!auth.verificarSenha(String(atual || '').slice(0, 200), u.senha_hash)) throw new HttpError(400, 'Senha atual incorreta.');
  const problema = auth.problemaNaSenha(nova, { usuario: u.usuario, nome: u.nome });
  if (problema) throw new HttpError(400, problema);
  if (auth.verificarSenha(nova, u.senha_hash)) throw new HttpError(400, 'A nova senha deve ser diferente da atual.');
  db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = 0 WHERE id = ?').run(auth.hashSenha(nova), u.id);
  // por segurança, encerra as sessões abertas em outros computadores
  auth.encerrarOutrasSessoes(u.id, req.token);
  if (u.usuario === 'admin') concluirPrimeiroAcesso();
  registrar(req, 'senha_trocada');
  res.json({ ok: true });
});

// ===================== locais (guichês / consultórios) =====================
app.get('/api/locais', exigir(), (req, res) => {
  const todos = req.query.todos === '1' && NIVEL[req.usuario.perfil] >= NIVEL.gerente;
  res.json(db.prepare(`SELECT * FROM locais ${todos ? '' : 'WHERE ativo = 1'} ORDER BY tipo DESC, nome`).all());
});

function dadosLocal(body) {
  const nome = exigirCampo(txt(body.nome, 60), 'o nome');
  const tipo = body.tipo === 'consultorio' ? 'consultorio' : 'guiche';
  return { nome, tipo, profissional: tipo === 'consultorio' ? txt(body.profissional, 80) : null, ativo: body.ativo === false || body.ativo === 0 ? 0 : 1 };
}

app.post('/api/locais', exigir('gerente'), (req, res) => {
  const d = dadosLocal(req.body || {});
  const r = db.prepare('INSERT INTO locais (nome, tipo, profissional, ativo) VALUES (?, ?, ?, ?)').run(d.nome, d.tipo, d.profissional, d.ativo);
  registrar(req, 'local_criado', `${d.nome} (id ${r.lastInsertRowid})`);
  notificar();
  res.json(db.prepare('SELECT * FROM locais WHERE id = ?').get(r.lastInsertRowid));
});

app.put('/api/locais/:id', exigir('gerente'), (req, res) => {
  const d = dadosLocal(req.body || {});
  const r = db.prepare('UPDATE locais SET nome = ?, tipo = ?, profissional = ?, ativo = ? WHERE id = ?').run(d.nome, d.tipo, d.profissional, d.ativo, int(req.params.id));
  if (!r.changes) throw new HttpError(404, 'Local não encontrado.');
  registrar(req, 'local_alterado', `${d.nome} (id ${int(req.params.id)})${d.ativo ? '' : ', inativo'}`);
  notificar();
  res.json(db.prepare('SELECT * FROM locais WHERE id = ?').get(int(req.params.id)));
});

// ===================== profissionais =====================
const SQL_PROF = `SELECT p.*, l.nome AS consultorio_nome FROM profissionais p LEFT JOIN locais l ON l.id = p.consultorio_id`;

app.get('/api/profissionais', exigir(), (req, res) => {
  const todos = req.query.todos === '1' && NIVEL[req.usuario.perfil] >= NIVEL.gerente;
  res.json(db.prepare(`${SQL_PROF} ${todos ? '' : 'WHERE p.ativo = 1'} ORDER BY p.nome`).all());
});

function dadosProfissional(b) {
  const d = {
    nome: exigirCampo(txt(b.nome, 80), 'o nome'),
    especialidade: txt(b.especialidade, 60),
    consultorio_id: int(b.consultorio_id),
    ativo: b.ativo === false || b.ativo === 0 ? 0 : 1,
  };
  if (d.consultorio_id) buscarLocal(d.consultorio_id, 'consultorio');
  return d;
}

app.post('/api/profissionais', exigir('gerente'), (req, res) => {
  const d = dadosProfissional(req.body || {});
  const r = db.prepare('INSERT INTO profissionais (nome, especialidade, consultorio_id, ativo) VALUES (?, ?, ?, ?)')
    .run(d.nome, d.especialidade, d.consultorio_id, d.ativo);
  registrar(req, 'profissional_criado', `${d.nome} (id ${r.lastInsertRowid})`);
  notificar('agenda');
  res.json(db.prepare(`${SQL_PROF} WHERE p.id = ?`).get(r.lastInsertRowid));
});

app.put('/api/profissionais/:id', exigir('gerente'), (req, res) => {
  const d = dadosProfissional(req.body || {});
  const id = int(req.params.id);
  const r = db.prepare('UPDATE profissionais SET nome = ?, especialidade = ?, consultorio_id = ?, ativo = ? WHERE id = ?')
    .run(d.nome, d.especialidade, d.consultorio_id, d.ativo, id);
  if (!r.changes) throw new HttpError(404, 'Profissional não encontrado.');
  registrar(req, 'profissional_alterado', `${d.nome} (id ${id})${d.ativo ? '' : ', inativo'}`);
  // Agendamentos ainda não atendidos passam a usar o consultório atual do profissional
  db.prepare("UPDATE agendamentos SET consultorio_id = ? WHERE profissional_id = ? AND senha_id IS NULL AND status = 'agendado'").run(d.consultorio_id, id);
  notificar('agenda');
  res.json(db.prepare(`${SQL_PROF} WHERE p.id = ?`).get(id));
});

// ===================== senhas =====================
app.get('/api/senhas', exigir(), (req, res) => {
  const data = txt(req.query.data, 10) || hoje();
  const filtros = ['s.data = ?'];
  const params = [data];
  if (req.query.fila) { filtros.push('s.fila = ?'); params.push(req.query.fila); }
  if (req.query.status) {
    const lista = String(req.query.status).split(',');
    filtros.push(`s.status IN (${lista.map(() => '?').join(',')})`);
    params.push(...lista);
  }
  res.json(db.prepare(`${SQL_SENHA} WHERE ${filtros.join(' AND ')} ORDER BY s.prioridade DESC, s.id`).all(...params));
});

// Painel: emite senha para consultório (ou senha de recepção manual, se o totem estiver fora)
app.post('/api/senhas', exigir(), (req, res) => {
  const b = req.body || {};
  const fila = b.fila === 'recepcao' ? 'recepcao' : 'consultorio';
  let consultorioId = null;
  let paciente = null;
  if (fila === 'consultorio') {
    paciente = exigirCampo(txt(b.paciente, 120), 'o nome do paciente');
    consultorioId = int(b.consultorio_id);
    if (consultorioId) buscarLocal(consultorioId, 'consultorio');
  }
  const s = criarSenha({
    fila, prioridade: b.prioridade ? 1 : 0, origem: 'painel', paciente, consultorioId,
    senhaOrigemId: int(b.senha_origem_id), usuarioId: req.usuario.id,
  });
  // Encaminhamento: senha da recepção que gerou esta é finalizada
  if (b.senha_origem_id) {
    db.prepare("UPDATE senhas SET status = 'finalizada', finalizada_em = ? WHERE id = ? AND status IN ('chamada','em_atendimento')")
      .run(agora(), int(b.senha_origem_id));
    notificar('recepcao');
    registrar(req, 'senha_encaminhada', `senha de origem id ${int(b.senha_origem_id)} → ${s.codigo}`);
  } else {
    registrar(req, 'senha_emitida', `${s.codigo} (${fila === 'recepcao' ? 'recepção, contingência' : 'consultório'}${s.prioridade ? ', preferencial' : ''})`);
  }
  res.json(s);
});

// Finaliza a senha que estava em atendimento neste local antes de chamar outra
function liberarLocal(localId, exceto) {
  db.prepare(`UPDATE senhas SET status = 'finalizada', finalizada_em = ?
               WHERE data = ? AND local_id = ? AND status IN ('chamada','em_atendimento') AND id <> ?`)
    .run(agora(), hoje(), localId, exceto || 0);
}

function chamar(senha, local, req) {
  const usuario = req.usuario;
  const filaDoLocal = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
  if (senha.fila !== filaDoLocal) {
    throw new HttpError(400, senha.fila === 'recepcao'
      ? 'Senhas do totem devem ser chamadas para um guichê.'
      : 'Senhas de consultório devem ser chamadas para um consultório.');
  }
  liberarLocal(local.id, senha.id);
  db.prepare(`UPDATE senhas SET status = 'chamada', chamada_em = ?, local_id = ?, chamada_por = ?, vezes_chamada = vezes_chamada + 1 WHERE id = ?`)
    .run(agora(), local.id, usuario.id, senha.id);
  emitirChamada(senha.id);
  const chamada = buscarSenha(senha.id);
  registrar(req, 'senha_chamada', `${chamada.codigo} em ${local.nome}${chamada.vezes_chamada > 1 ? ` (${chamada.vezes_chamada}ª chamada)` : ''}`);
  return chamada;
}

app.post('/api/senhas/proxima', exigir(), (req, res) => {
  const local = buscarLocal(exigirCampo(int(req.body?.local_id), 'o local'));
  let senha;
  if (local.tipo === 'guiche') {
    senha = db.prepare(`SELECT * FROM senhas WHERE data = ? AND fila = 'recepcao' AND status = 'aguardando'
                         ORDER BY prioridade DESC, id LIMIT 1`).get(hoje());
  } else {
    senha = db.prepare(`SELECT * FROM senhas WHERE data = ? AND fila = 'consultorio' AND status = 'aguardando'
                          AND (consultorio_id = ? OR consultorio_id IS NULL)
                         ORDER BY prioridade DESC, id LIMIT 1`).get(hoje(), local.id);
  }
  if (!senha) throw new HttpError(404, 'Não há senhas aguardando.');
  res.json(chamar(senha, local, req));
});

app.post('/api/senhas/:id/chamar', exigir(), (req, res) => {
  const senha = buscarSenha(int(req.params.id));
  if (!senha) throw new HttpError(404, 'Senha não encontrada.');
  if (['finalizada', 'cancelada'].includes(senha.status)) throw new HttpError(400, 'Esta senha já foi encerrada.');
  const local = buscarLocal(exigirCampo(int(req.body?.local_id) || senha.local_id, 'o local'));
  res.json(chamar(senha, local, req));
});

app.post('/api/senhas/:id/status', exigir(), (req, res) => {
  const status = req.body?.status;
  const permitidos = ['aguardando', 'em_atendimento', 'finalizada', 'ausente', 'cancelada'];
  if (!permitidos.includes(status)) throw new HttpError(400, 'Status inválido.');
  const senha = buscarSenha(int(req.params.id));
  if (!senha) throw new HttpError(404, 'Senha não encontrada.');
  const encerra = ['finalizada', 'ausente', 'cancelada'].includes(status);
  db.prepare('UPDATE senhas SET status = ?, finalizada_em = ? WHERE id = ?').run(status, encerra ? agora() : null, senha.id);
  if (senha.agendamento_id && status === 'finalizada' && senha.fila === 'consultorio') {
    db.prepare("UPDATE agendamentos SET status = 'atendido' WHERE id = ?").run(senha.agendamento_id);
  }
  registrar(req, 'senha_status', `${senha.codigo}: ${senha.status} → ${status}`);
  notificar(senha.fila);
  res.json(buscarSenha(senha.id));
});

// ===================== agendamentos =====================
const SQL_AGENDA = `
  SELECT a.*, c.nome AS consultorio_nome,
         p.nome AS profissional_nome, p.especialidade AS profissional_especialidade,
         s.codigo AS senha_codigo, s.status AS senha_status
    FROM agendamentos a
    LEFT JOIN locais c        ON c.id = a.consultorio_id
    LEFT JOIN profissionais p ON p.id = a.profissional_id
    LEFT JOIN senhas s        ON s.id = a.senha_id`;

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

// ?data=AAAA-MM-DD (um dia) ou ?de=...&ate=... (período, para o calendário); ?profissional_id= filtra
app.get('/api/agendamentos', exigir(), (req, res) => {
  const de = txt(req.query.de, 10);
  const ate = txt(req.query.ate, 10);
  const filtros = [];
  const params = [];
  if (de && ate) {
    if (!DATA_ISO.test(de) || !DATA_ISO.test(ate)) throw new HttpError(400, 'Período inválido.');
    filtros.push('a.data BETWEEN ? AND ?');
    params.push(de, ate);
  } else {
    filtros.push('a.data = ?');
    params.push(txt(req.query.data, 10) || hoje());
  }
  if (int(req.query.profissional_id)) { filtros.push('a.profissional_id = ?'); params.push(int(req.query.profissional_id)); }
  res.json(db.prepare(`${SQL_AGENDA} WHERE ${filtros.join(' AND ')} ORDER BY a.data, a.hora, a.id`).all(...params));
});

function dadosAgendamento(b) {
  const d = {
    paciente: exigirCampo(txt(b.paciente, 120), 'o nome do paciente'),
    telefone: txt(b.telefone, 30),
    documento: txt(b.documento, 30),
    profissional_id: exigirCampo(int(b.profissional_id), 'o profissional'),
    consultorio_id: null,
    data: exigirCampo(txt(b.data, 10), 'a data'),
    hora: exigirCampo(txt(b.hora, 5), 'o horário'),
    observacoes: txt(b.observacoes, 500),
  };
  if (!DATA_ISO.test(d.data)) throw new HttpError(400, 'Data inválida.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora)) throw new HttpError(400, 'Horário inválido.');
  const prof = db.prepare('SELECT * FROM profissionais WHERE id = ?').get(d.profissional_id);
  if (!prof) throw new HttpError(400, 'Profissional não encontrado.');
  // O consultório vem do cadastro do profissional (usado no check-in para gerar a senha)
  d.consultorio_id = prof.consultorio_id;
  return d;
}

function verificarHorarioLivre(d, ignorarId = 0) {
  const ocupado = db.prepare(`SELECT paciente FROM agendamentos
     WHERE profissional_id = ? AND data = ? AND hora = ? AND status <> 'cancelado' AND id <> ?`).get(d.profissional_id, d.data, d.hora, ignorarId);
  if (ocupado) throw new HttpError(409, `Este horário já está ocupado (${ocupado.paciente}).`);
}

app.post('/api/agendamentos', exigir(), (req, res) => {
  const d = dadosAgendamento(req.body || {});
  if (d.data < hoje()) throw new HttpError(400, 'Não é possível agendar em uma data que já passou.');
  verificarHorarioLivre(d);
  const r = db.prepare(`INSERT INTO agendamentos (paciente, telefone, documento, profissional_id, consultorio_id, data, hora, observacoes, criado_por)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(d.paciente, d.telefone, d.documento, d.profissional_id, d.consultorio_id, d.data, d.hora, d.observacoes, req.usuario.id);
  registrar(req, 'agendamento_criado', `id ${r.lastInsertRowid}: ${d.data} ${d.hora}, profissional id ${d.profissional_id}`);
  notificar('agenda');
  res.json(db.prepare(`${SQL_AGENDA} WHERE a.id = ?`).get(r.lastInsertRowid));
});

app.put('/api/agendamentos/:id', exigir(), (req, res) => {
  const d = dadosAgendamento(req.body || {});
  verificarHorarioLivre(d, int(req.params.id));
  const r = db.prepare(`UPDATE agendamentos SET paciente = ?, telefone = ?, documento = ?, profissional_id = ?, consultorio_id = ?, data = ?, hora = ?, observacoes = ? WHERE id = ?`)
    .run(d.paciente, d.telefone, d.documento, d.profissional_id, d.consultorio_id, d.data, d.hora, d.observacoes, int(req.params.id));
  if (!r.changes) throw new HttpError(404, 'Agendamento não encontrado.');
  registrar(req, 'agendamento_alterado', `id ${int(req.params.id)}: ${d.data} ${d.hora}, profissional id ${d.profissional_id}`);
  notificar('agenda');
  res.json(db.prepare(`${SQL_AGENDA} WHERE a.id = ?`).get(int(req.params.id)));
});

app.post('/api/agendamentos/:id/status', exigir(), (req, res) => {
  const status = req.body?.status;
  if (!['agendado', 'faltou', 'cancelado', 'atendido'].includes(status)) throw new HttpError(400, 'Status inválido.');
  const r = db.prepare('UPDATE agendamentos SET status = ? WHERE id = ?').run(status, int(req.params.id));
  if (!r.changes) throw new HttpError(404, 'Agendamento não encontrado.');
  registrar(req, 'agendamento_status', `id ${int(req.params.id)} → ${status}`);
  notificar('agenda');
  res.json({ ok: true });
});

// Check-in: paciente chegou -> gera a senha do consultório
app.post('/api/agendamentos/:id/checkin', exigir(), (req, res) => {
  const a = db.prepare('SELECT * FROM agendamentos WHERE id = ?').get(int(req.params.id));
  if (!a) throw new HttpError(404, 'Agendamento não encontrado.');
  if (a.senha_id) throw new HttpError(400, 'Este paciente já fez check-in.');
  if (['cancelado', 'atendido'].includes(a.status)) throw new HttpError(400, 'Agendamento encerrado.');
  const prof = a.profissional_id ? db.prepare('SELECT consultorio_id FROM profissionais WHERE id = ?').get(a.profissional_id) : null;
  const s = criarSenha({
    fila: 'consultorio', prioridade: req.body?.prioridade ? 1 : 0, origem: 'painel', paciente: a.paciente,
    consultorioId: prof ? prof.consultorio_id : a.consultorio_id, agendamentoId: a.id, senhaOrigemId: int(req.body?.senha_origem_id), usuarioId: req.usuario.id,
  });
  db.prepare("UPDATE agendamentos SET status = 'chegou', senha_id = ? WHERE id = ?").run(s.id, a.id);
  if (req.body?.senha_origem_id) {
    db.prepare("UPDATE senhas SET status = 'finalizada', finalizada_em = ? WHERE id = ? AND status IN ('chamada','em_atendimento')")
      .run(agora(), int(req.body.senha_origem_id));
    notificar('recepcao');
  }
  registrar(req, 'agendamento_checkin', `id ${a.id} → senha ${s.codigo}`);
  notificar('agenda');
  res.json(s);
});

// ===================== usuários (gerente/admin) =====================
app.get('/api/usuarios', exigir('gerente'), (req, res) => {
  res.json(db.prepare('SELECT id, nome, usuario, perfil, ativo, criado_em FROM usuarios ORDER BY ativo DESC, nome').all());
});

// Gerente só gerencia atendentes; admin gerencia todos
function podeGerenciar(ator, perfilAlvo) {
  return ator.perfil === 'admin' || (ator.perfil === 'gerente' && perfilAlvo === 'atendente');
}

app.post('/api/usuarios', exigir('gerente'), (req, res) => {
  const b = req.body || {};
  const perfil = ['admin', 'gerente', 'atendente'].includes(b.perfil) ? b.perfil : 'atendente';
  if (!podeGerenciar(req.usuario, perfil)) throw new HttpError(403, 'Você só pode cadastrar atendentes.');
  const nome = exigirCampo(txt(b.nome, 80), 'o nome');
  const usuario = exigirCampo(txt(b.usuario, 40), 'o usuário');
  if (!/^[\p{L}\p{N}._-]{3,40}$/u.test(usuario)) throw new HttpError(400, 'O usuário deve ter de 3 a 40 letras, números, ponto, hífen ou sublinhado, sem espaços.');
  const problema = auth.problemaNaSenha(b.senha, { usuario, nome });
  if (problema) throw new HttpError(400, problema);
  if (db.prepare('SELECT 1 FROM usuarios WHERE usuario = ?').get(usuario)) throw new HttpError(400, 'Este usuário já existe.');
  // a senha foi definida por outra pessoa: o novo usuário cria a sua no primeiro acesso
  const r = db.prepare('INSERT INTO usuarios (nome, usuario, senha_hash, perfil, trocar_senha) VALUES (?, ?, ?, ?, 1)')
    .run(nome, usuario, auth.hashSenha(b.senha), perfil);
  registrar(req, 'usuario_criado', `${usuario} (${perfil})`);
  res.json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/usuarios/:id', exigir('gerente'), (req, res) => {
  const b = req.body || {};
  const alvo = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(int(req.params.id));
  if (!alvo) throw new HttpError(404, 'Usuário não encontrado.');
  const perfil = ['admin', 'gerente', 'atendente'].includes(b.perfil) ? b.perfil : alvo.perfil;
  if (!podeGerenciar(req.usuario, alvo.perfil) || !podeGerenciar(req.usuario, perfil)) throw new HttpError(403, 'Sem permissão para alterar este usuário.');
  const ativo = b.ativo === false || b.ativo === 0 ? 0 : 1;
  if (alvo.id === req.usuario.id && (!ativo || perfil !== alvo.perfil)) throw new HttpError(400, 'Você não pode desativar ou alterar o perfil do próprio usuário.');
  const nome = exigirCampo(txt(b.nome, 80), 'o nome');
  if (b.senha) {
    const problema = auth.problemaNaSenha(b.senha, { usuario: alvo.usuario, nome });
    if (problema) throw new HttpError(400, problema);
  }
  db.prepare('UPDATE usuarios SET nome = ?, perfil = ?, ativo = ? WHERE id = ?').run(nome, perfil, ativo, alvo.id);
  if (b.senha) {
    // senha redefinida por outra pessoa: troca obrigatória no próximo acesso
    const outraPessoa = alvo.id !== req.usuario.id;
    db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = ? WHERE id = ?').run(auth.hashSenha(b.senha), outraPessoa ? 1 : 0, alvo.id);
  }
  if (!ativo || b.senha) db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?').run(alvo.id, req.token);
  const mudancas = [
    perfil !== alvo.perfil && `perfil ${alvo.perfil} → ${perfil}`,
    ativo !== alvo.ativo && (ativo ? 'reativado' : 'desativado'),
    b.senha && 'senha redefinida',
    nome !== alvo.nome && 'nome alterado',
  ].filter(Boolean).join(', ');
  registrar(req, 'usuario_alterado', `${alvo.usuario}${mudancas ? `: ${mudancas}` : ''}`);
  res.json({ ok: true });
});

// ===================== relatórios (gerente/admin) =====================
app.get('/api/relatorios', exigir('gerente'), (req, res) => {
  const data = txt(req.query.data, 10) || hoje();
  const porStatus = db.prepare('SELECT fila, status, COUNT(*) AS total FROM senhas WHERE data = ? GROUP BY fila, status').all(data);
  const espera = db.prepare(`
    SELECT fila,
           COUNT(*) AS atendidas,
           ROUND(AVG((julianday(chamada_em) - julianday(criada_em)) * 1440), 1) AS espera_media_min,
           ROUND(MAX((julianday(chamada_em) - julianday(criada_em)) * 1440), 1) AS espera_max_min
      FROM senhas WHERE data = ? AND chamada_em IS NOT NULL GROUP BY fila`).all(data);
  const porUsuario = db.prepare(`
    SELECT u.nome, s.fila, COUNT(*) AS chamadas
      FROM senhas s JOIN usuarios u ON u.id = s.chamada_por
     WHERE s.data = ? GROUP BY u.id, s.fila ORDER BY chamadas DESC`).all(data);
  const porHora = db.prepare(`
    SELECT substr(criada_em, 12, 2) AS hora, fila, COUNT(*) AS emitidas
      FROM senhas WHERE data = ? GROUP BY hora, fila ORDER BY hora`).all(data);
  const agenda = db.prepare('SELECT status, COUNT(*) AS total FROM agendamentos WHERE data = ? GROUP BY status').all(data);
  res.json({ data, porStatus, espera, porUsuario, porHora, agenda });
});

// ===================== configurações (admin) =====================
app.get('/api/admin/config', exigir('admin'), (req, res) => {
  const backup = manutencao.ultimoBackup();
  res.json({ ...getConfig(), _versao: VERSAO, _backup: { ultimo: backup?.data || null, pasta: manutencao.PASTA_BACKUP, dias: manutencao.BACKUP_DIAS } });
});

app.put('/api/admin/config', exigir('admin'), (req, res) => {
  const b = req.body || {};
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (b.agenda_inicio !== undefined || b.agenda_fim !== undefined) {
    if (!hhmm.test(b.agenda_inicio) || !hhmm.test(b.agenda_fim) || b.agenda_inicio >= b.agenda_fim) {
      throw new HttpError(400, 'Horário da agenda inválido: o início deve ser antes do fim.');
    }
  }
  if (b.agenda_intervalo !== undefined && ![10, 15, 20, 30, 40, 45, 60].includes(Number(b.agenda_intervalo))) {
    throw new HttpError(400, 'Intervalo da agenda inválido.');
  }
  if (b.retencao_dias !== undefined && ![0, 90, 180, 365, 730, 1825].includes(Number(b.retencao_dias))) {
    throw new HttpError(400, 'Prazo de retenção inválido.');
  }
  if (b.inatividade_min !== undefined && !auth.INATIVIDADE_OPCOES.includes(Number(b.inatividade_min))) {
    throw new HttpError(400, 'Tempo de inatividade inválido.');
  }
  if (b.tv_nome_formato !== undefined && !['abreviado', 'completo', 'oculto', 'campainha'].includes(b.tv_nome_formato)) {
    throw new HttpError(400, 'Formato do nome na TV inválido.');
  }
  for (const chave of ['nome_clinica', 'totem_mensagem']) if (b[chave] !== undefined) b[chave] = txt(b[chave], chave === 'nome_clinica' ? 80 : 120) || '';
  const antes = getConfig();
  setConfig(b);
  const depois = getConfig();
  const mudou = Object.keys(depois).filter((k) => antes[k] !== depois[k]);
  if (mudou.length) registrar(req, 'config_alterada', mudou.join(', '));
  if (antes.retencao_dias !== depois.retencao_dias) manutencao.executar();
  io.emit('config');
  res.json(getConfig());
});

// Encerra todas as senhas pendentes do dia (ex.: fim do expediente)
// Quantas senhas o "Encerrar pendentes" cancelaria (de hoje e dos dias anteriores)
app.get('/api/admin/pendentes', exigir('gerente'), (req, res) => {
  const r = db.prepare("SELECT COUNT(*) AS total FROM senhas WHERE data <= ? AND status IN ('aguardando','chamada','em_atendimento')").get(hoje());
  res.json({ total: Number(r.total) });
});

app.post('/api/admin/encerrar-dia', exigir('gerente'), (req, res) => {
  const r = db.prepare("UPDATE senhas SET status = 'cancelada', finalizada_em = ? WHERE data <= ? AND status IN ('aguardando','chamada','em_atendimento')")
    .run(agora(), hoje());
  registrar(req, 'senhas_encerradas', `${Number(r.changes)} senha(s) pendente(s)`);
  notificar();
  res.json({ encerradas: Number(r.changes) });
});

// Auditoria (somente administrador): ações administrativas e de segurança de um dia
function filtrosAuditoria(q) {
  const de = txt(q.de, 10) || hoje();
  const ate = txt(q.ate, 10) || de;
  if (![de, ate].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) || de > ate) throw new HttpError(400, 'Período inválido.');
  const categoria = txt(q.categoria, 20);
  if (categoria && !seguranca.CATEGORIAS[categoria]) throw new HttpError(400, 'Categoria inválida.');
  return { de, ate, categoria, usuario: txt(q.usuario, 60), q: txt(q.q, 100), acao: txt(q.acao, 40), pagina: int(q.pagina) || 1 };
}

app.get('/api/admin/auditoria', exigir('admin'), (req, res) => {
  res.json(seguranca.consultarAuditoria(filtrosAuditoria(req.query)));
});

app.get('/api/admin/auditoria/integridade', exigir('admin'), (req, res) => {
  const r = seguranca.verificarIntegridade();
  registrar(req, 'auditoria_verificada', r.integra ? `${r.verificados} registros íntegros` : `PROBLEMA no registro ${r.problema_id}: ${r.motivo}`);
  res.json(r);
});

app.get('/api/admin/auditoria.csv', exigir('admin'), (req, res) => {
  const f = filtrosAuditoria(req.query);
  const linhas = seguranca.exportarAuditoria(f);
  const campo = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; // evita fórmulas ao abrir no Excel
    return `"${t.replace(/"/g, '""')}"`;
  };
  const csv = ['id;quando;usuario;acao;detalhe;ip;hash', ...linhas.map((r) => [r.id, r.quando, r.usuario || '(sistema)', r.acao, r.detalhe, r.ip, r.hash].map(campo).join(';'))].join('\r\n');
  registrar(req, 'auditoria_exportada', `${linhas.length} registro(s) de ${f.de} a ${f.ate}`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ssc-auditoria-${f.de}_a_${f.ate}.csv"`);
  res.send(`\uFEFF${csv}`);
});

// ===================== erros =====================
// IP do servidor mudou? (aviso no painel do administrador)
app.get('/api/admin/rede', exigir('admin'), (req, res) => res.json({ alerta: rede.alertaAtual(), porta: PORTA, protocolo: PROTOCOLO }));
app.post('/api/admin/rede/ciente', exigir('admin'), (req, res) => {
  const a = rede.alertaAtual();
  rede.confirmar();
  if (a) registrar(req, 'ip_confirmado', a.atual);
  io.emit('rede');
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ erro: status === 500 ? 'Erro interno do servidor.' : err.message, ...(err.codigo ? { codigo: err.codigo } : {}) });
});

// ===================== inicialização =====================
const PORTA = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

registrarSistema('servidor_iniciado', `versão ${VERSAO}${certificados ? `, HTTPS na porta ${PORTA_HTTPS}` : ''}`);
if (certificados?.renovado) registrarSistema('certificado_emitido', 'certificado HTTPS do servidor emitido');
manutencao.iniciar();
async function verificarRede() {
  try {
    const a = await rede.verificar();
    if (!a) return;
    registrarSistema('ip_alterado', `de ${a.anterior} para ${a.atual}`);
    renovarCertificado();
    io.emit('rede');
  } catch (e) { console.error('[SSC] falha ao verificar a rede:', e.message); }
}
setTimeout(verificarRede, 3000).unref();
setInterval(verificarRede, 5 * 60 * 1000).unref();
const PROTOCOLO = TLS ? 'https' : 'http';

server.listen(PORTA, HOST, () => {
  let interfaces = {};
  try { interfaces = os.networkInterfaces(); } catch { /* ambiente restrito */ }
  const ips = Object.values(interfaces).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  const base = ips[0] || 'localhost';
  console.log('\n  SSC - Sistema de Senhas de Consultórios/Clínicas');
  console.log(`  Servidor na porta ${PORTA}. Endereços na rede local:`);
  console.log(`    Painel (PC):  ${PROTOCOLO}://${base}:${PORTA}/painel`);
  console.log(`    TV:           ${PROTOCOLO}://${base}:${PORTA}/tv`);
  console.log(`    Totem:        ${PROTOCOLO}://${base}:${PORTA}/totem`);
  if (ips.length > 1) console.log(`  (outros IPs desta máquina: ${ips.slice(1).join(', ')})`);
  console.log('');
});
if (servidorHttps) {
  servidorHttps.listen(PORTA_HTTPS, HOST, () => {
    console.log(`  HTTPS (instalar como app/PWA): https://<IP>:${PORTA_HTTPS}/painel`);
    console.log(`  Certificado da clínica para os aparelhos: http://<IP>:${PORTA}/certificado\n`);
  });
}

// Opcional: uma porta dedicada por tela (ex.: PORTA_TV=8082 -> http://ip:8082 abre a TV)
for (const [variavel, tela] of [['PORTA_PAINEL', 'painel'], ['PORTA_TV', 'tv'], ['PORTA_TOTEM', 'totem']]) {
  const p = Number(process.env[variavel]);
  if (!p) continue;
  http.createServer((req, res) => {
    const host = (req.headers.host || 'localhost').replace(/:\d+$/, '');
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.writeHead(302, { Location: `${PROTOCOLO}://${host}:${PORTA}/${tela}${qs}` });
    res.end();
  }).listen(p, HOST, () => console.log(`  Porta dedicada ${p} -> /${tela}`));
}

// Banco de dados SQLite (módulo nativo do Node, sem dependências externas)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.SSC_DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'ssc.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY,
  nome        TEXT NOT NULL,
  usuario     TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash  TEXT NOT NULL,
  perfil      TEXT NOT NULL CHECK (perfil IN ('admin','gerente','atendente')),
  ativo       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS sessoes (
  token       TEXT PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Locais de chamada: guichês (recepção) e consultórios
CREATE TABLE IF NOT EXISTS locais (
  id           INTEGER PRIMARY KEY,
  nome         TEXT NOT NULL,
  tipo         TEXT NOT NULL CHECK (tipo IN ('guiche','consultorio')),
  profissional TEXT,
  ativo        INTEGER NOT NULL DEFAULT 1
);

-- Profissionais atendidos por agendamento (médico, dentista, psicólogo...)
CREATE TABLE IF NOT EXISTS profissionais (
  id              INTEGER PRIMARY KEY,
  nome            TEXT NOT NULL,
  especialidade   TEXT,
  consultorio_id  INTEGER REFERENCES locais(id),
  ativo           INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS agendamentos (
  id              INTEGER PRIMARY KEY,
  paciente        TEXT NOT NULL,
  telefone        TEXT,
  documento       TEXT,
  consultorio_id  INTEGER REFERENCES locais(id),
  profissional_id INTEGER REFERENCES profissionais(id),
  data            TEXT NOT NULL,
  hora            TEXT NOT NULL,
  observacoes     TEXT,
  status          TEXT NOT NULL DEFAULT 'agendado'
                  CHECK (status IN ('agendado','chegou','atendido','faltou','cancelado')),
  senha_id        INTEGER,
  criado_por      INTEGER REFERENCES usuarios(id),
  criado_em       TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- fila 'recepcao'   = senhas do totem, chamadas para um guichê
-- fila 'consultorio' = senhas emitidas pelo painel, chamadas para um consultório
CREATE TABLE IF NOT EXISTS senhas (
  id              INTEGER PRIMARY KEY,
  codigo          TEXT NOT NULL,
  fila            TEXT NOT NULL CHECK (fila IN ('recepcao','consultorio')),
  prioridade      INTEGER NOT NULL DEFAULT 0,
  origem          TEXT NOT NULL CHECK (origem IN ('totem','painel')),
  paciente        TEXT,
  consultorio_id  INTEGER REFERENCES locais(id),
  agendamento_id  INTEGER REFERENCES agendamentos(id),
  senha_origem_id INTEGER REFERENCES senhas(id),
  status          TEXT NOT NULL DEFAULT 'aguardando'
                  CHECK (status IN ('aguardando','chamada','em_atendimento','finalizada','ausente','cancelada')),
  data            TEXT NOT NULL,
  criada_em       TEXT NOT NULL,
  criada_por      INTEGER REFERENCES usuarios(id),
  chamada_em      TEXT,
  local_id        INTEGER REFERENCES locais(id),
  chamada_por     INTEGER REFERENCES usuarios(id),
  vezes_chamada   INTEGER NOT NULL DEFAULT 0,
  finalizada_em   TEXT
);
CREATE INDEX IF NOT EXISTS idx_senhas_data ON senhas (data, fila, status);
CREATE INDEX IF NOT EXISTS idx_agendamentos_data ON agendamentos (data);

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT
);
`);

// ---------- migrações de bancos antigos ----------
const temColuna = (tabela, coluna) => db.prepare(`PRAGMA table_info(${tabela})`).all().some((c) => c.name === coluna);
if (!temColuna('agendamentos', 'profissional_id')) {
  db.exec('ALTER TABLE agendamentos ADD COLUMN profissional_id INTEGER REFERENCES profissionais(id)');
  // O agendamento era por consultório: cada consultório com profissional informado vira um profissional
  const locais = db.prepare("SELECT id, profissional FROM locais WHERE tipo = 'consultorio' AND profissional IS NOT NULL AND trim(profissional) <> ''").all();
  for (const l of locais) {
    const r = db.prepare('INSERT INTO profissionais (nome, consultorio_id) VALUES (?, ?)').run(l.profissional.trim(), l.id);
    db.prepare('UPDATE agendamentos SET profissional_id = ? WHERE consultorio_id = ? AND profissional_id IS NULL').run(r.lastInsertRowid, l.id);
  }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_agendamentos_prof ON agendamentos (profissional_id, data)');

// Segurança: usuário obrigado a trocar a senha no próximo acesso (senha inicial ou definida por outra pessoa)
if (!temColuna('usuarios', 'trocar_senha')) {
  db.exec('ALTER TABLE usuarios ADD COLUMN trocar_senha INTEGER NOT NULL DEFAULT 0');
}

// Sessões: último uso real (teclado/mouse/toque) para o bloqueio por inatividade
if (!temColuna('sessoes', 'ultimo_uso')) {
  db.exec('ALTER TABLE sessoes ADD COLUMN ultimo_uso TEXT');
}

// Auditoria: quem fez o quê e quando (sem dados de pacientes)
db.exec(`
CREATE TABLE IF NOT EXISTS auditoria (
  id          INTEGER PRIMARY KEY,
  quando      TEXT NOT NULL,
  usuario_id  INTEGER,
  usuario     TEXT,
  acao        TEXT NOT NULL,
  detalhe     TEXT,
  ip          TEXT
);
CREATE INDEX IF NOT EXISTS idx_auditoria_quando ON auditoria (quando);
CREATE INDEX IF NOT EXISTS idx_sessoes_criado ON sessoes (criado_em);
`);

// ---------- datas no horário local ----------
const pad = (n) => String(n).padStart(2, '0');
function hoje(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function agora(d = new Date()) {
  return `${hoje(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// ---------- configurações ----------
const CONFIG_PADRAO = {
  nome_clinica: 'SSC - Clínica',
  tv_nome_formato: 'abreviado', // completo | abreviado | oculto | campainha
  tv_voz: '1',
  totem_mensagem: 'Toque na opção desejada para retirar sua senha',
  totem_impressao: '1',
  agenda_inicio: '07:00',   // horários oferecidos no agendamento
  agenda_fim: '18:00',
  agenda_intervalo: '30',   // minutos entre um horário e outro
  retencao_dias: '365',     // LGPD: depois disso, nomes e contatos de pacientes são anonimizados (0 = nunca)
  inatividade_min: '15',    // painel: bloqueia a tela (e encerra a sessão) após esse tempo sem uso
};

for (const [chave, valor] of Object.entries(CONFIG_PADRAO)) {
  db.prepare('INSERT OR IGNORE INTO config (chave, valor) VALUES (?, ?)').run(chave, valor);
}

function getConfig() {
  const cfg = { ...CONFIG_PADRAO };
  for (const row of db.prepare('SELECT chave, valor FROM config').all()) cfg[row.chave] = row.valor;
  return cfg;
}

function setConfig(valores) {
  const stmt = db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor');
  for (const chave of Object.keys(CONFIG_PADRAO)) {
    if (valores[chave] !== undefined) stmt.run(chave, String(valores[chave]));
  }
}

// ---------- dados iniciais ----------
// ---------- primeiro acesso ----------
// Na primeira execução não existe senha padrão: é gerada uma senha aleatória para o "admin",
// mostrada no log e gravada (só para o dono do serviço/administradores) em PRIMEIRO-ACESSO.txt.
// O arquivo é apagado quando o administrador cria a própria senha.
const ARQUIVO_PRIMEIRO_ACESSO = path.join(DATA_DIR, 'PRIMEIRO-ACESSO.txt');

function gerarSenhaInicial() {
  // sem caracteres confundíveis (0/O, 1/l/I); 3 blocos de 4 = ~62 bits; sempre com letras e números
  const letras = 'abcdefghjkmnpqrstuvwxyz';
  const numeros = '23456789';
  const todos = letras + letras.toUpperCase() + numeros;
  const crypto = require('crypto');
  const bloco = () => Array.from({ length: 4 }, () => todos[crypto.randomInt(todos.length)]).join('');
  let senha;
  do { senha = `${bloco()}-${bloco()}-${bloco()}`; } while (!/[a-zA-Z]/.test(senha) || !/[0-9]/.test(senha));
  return senha;
}

function gravarPrimeiroAcesso(senha) {
  const texto = [
    'SSC - Sistema de Senhas de Consultórios/Clínicas',
    'PRIMEIRO ACESSO DO ADMINISTRADOR',
    '',
    'Usuário: admin',
    `Senha inicial: ${senha}`,
    '',
    'Abra o painel (http://IP-DO-SERVIDOR:3000/painel), entre com estes dados e crie a sua senha.',
    'Este arquivo é apagado automaticamente quando a senha for trocada.',
    '',
  ].join('\r\n');
  fs.writeFileSync(ARQUIVO_PRIMEIRO_ACESSO, texto, { mode: 0o600 });
}

const primeiroAcessoPendente = () => fs.existsSync(ARQUIVO_PRIMEIRO_ACESSO);
function concluirPrimeiroAcesso() { fs.rmSync(ARQUIVO_PRIMEIRO_ACESSO, { force: true }); }

function seed(hashSenha) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM usuarios').get();
  if (n === 0) {
    // SSC_SENHA_INICIAL permite definir a senha inicial (ex.: em testes automatizados)
    const senha = process.env.SSC_SENHA_INICIAL || gerarSenhaInicial();
    db.prepare('INSERT INTO usuarios (nome, usuario, senha_hash, perfil, trocar_senha) VALUES (?, ?, ?, ?, 1)')
      .run('Administrador', 'admin', hashSenha(senha), 'admin');
    gravarPrimeiroAcesso(senha);
    console.log('');
    console.log('  ================= PRIMEIRO ACESSO =================');
    console.log('    Usuário:        admin');
    console.log(`    Senha inicial:  ${senha}`);
    console.log(`    (também em ${ARQUIVO_PRIMEIRO_ACESSO})`);
    console.log('    O sistema pede uma nova senha no primeiro login.');
    console.log('  ===================================================');
  }
  const { l } = db.prepare('SELECT COUNT(*) AS l FROM locais').get();
  if (l === 0) {
    const ins = db.prepare('INSERT INTO locais (nome, tipo, profissional) VALUES (?, ?, ?)');
    ins.run('Guichê 1', 'guiche', null);
    ins.run('Guichê 2', 'guiche', null);
    ins.run('Consultório 1', 'consultorio', null);
    ins.run('Consultório 2', 'consultorio', null);
  }
}

module.exports = { db, hoje, agora, getConfig, setConfig, seed, DATA_DIR, ARQUIVO_PRIMEIRO_ACESSO, primeiroAcessoPendente, concluirPrimeiroAcesso };

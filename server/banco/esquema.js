const ESQUEMA_DO_BANCO = `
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
  criado_em       TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  -- consultas recorrentes: todas as da série levam o id da primeira
  serie_id        INTEGER
);

-- tipos das senhas da recepção (botões do totem); a letra abre o código (N001, E001...)
CREATE TABLE IF NOT EXISTS tipos_de_senha (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  letra         TEXT NOT NULL UNIQUE,
  descricao     TEXT,
  preferencial  INTEGER NOT NULL DEFAULT 0,
  ativo         INTEGER NOT NULL DEFAULT 1,
  ordem         INTEGER NOT NULL DEFAULT 0,
  cor           TEXT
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
  finalizada_em   TEXT,
  -- acompanhamento pelo celular (QR da senha): aleatório, para ninguém adivinhar o de outra pessoa
  token_publico   TEXT
);
CREATE INDEX IF NOT EXISTS idx_senhas_data ON senhas (data, fila, status);
CREATE INDEX IF NOT EXISTS idx_agendamentos_data ON agendamentos (data);

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT
);

-- TVs cadastradas: cada uma abre em /tv/?tela=<endereco> e mostra só as chamadas dos seus locais
-- (locais = JSON com os ids, ou NULL para todos)
CREATE TABLE IF NOT EXISTS tvs (
  id              INTEGER PRIMARY KEY,
  nome            TEXT NOT NULL UNIQUE COLLATE NOCASE,
  endereco        TEXT NOT NULL UNIQUE,
  locais          TEXT,
  som             TEXT NOT NULL DEFAULT 'padrao' CHECK (som IN ('padrao','campainha','mudo')),
  mostrar_avisos  INTEGER NOT NULL DEFAULT 1,
  ativa           INTEGER NOT NULL DEFAULT 1,
  -- o desenho da tela: padrao, guiches ou serena (v2.35)
  estilo          TEXT NOT NULL DEFAULT 'padrao'
);

-- avisos que as TVs mostram nos intervalos entre as chamadas (texto ou imagem); tvs = JSON com os ids, ou NULL para todas
CREATE TABLE IF NOT EXISTS avisos_da_tv (
  id         INTEGER PRIMARY KEY,
  tipo       TEXT NOT NULL CHECK (tipo IN ('texto','imagem','video')),
  titulo     TEXT,
  mensagem   TEXT,
  imagem     TEXT,
  video      TEXT,
  duracao    INTEGER NOT NULL DEFAULT 10,
  inicio     TEXT,
  fim        TEXT,
  tvs        TEXT,
  -- programação (v2.28): dias da semana [0..6] e horários [["08:00","12:00"]] em JSON; NULL = todos / o dia todo
  dias       TEXT,
  horarios   TEXT,
  -- quantas vezes o aviso aparece em cada rodada (1 a 3)
  frequencia INTEGER NOT NULL DEFAULT 1,
  ativo      INTEGER NOT NULL DEFAULT 1,
  ordem      INTEGER NOT NULL DEFAULT 0
);

-- térmicas de rede do totem (v2.29): o servidor imprime a senha direto, na porta 9100; a padrão serve os totens
-- que não escolhem outra (?impressora=<id>). A última situação mostra à recepção se a impressora parou.
CREATE TABLE IF NOT EXISTS impressoras (
  id              INTEGER PRIMARY KEY,
  nome            TEXT NOT NULL,
  endereco        TEXT NOT NULL,
  porta           INTEGER NOT NULL DEFAULT 9100,
  largura         INTEGER NOT NULL DEFAULT 80 CHECK (largura IN (58, 80)),
  padrao          INTEGER NOT NULL DEFAULT 0,
  ultima_situacao TEXT,
  ultimo_erro     TEXT,
  ultima_em       TEXT,
  -- impressora num computador do totem: o programa de impressão dele imprime pelo driver (v2.30); nulo = térmica de rede
  programa_id      TEXT,
  impressora_local TEXT,
  -- como o programa imprime: automatico, driver, escpos, epl, zpl ou tspl (v2.33)
  linguagem        TEXT NOT NULL DEFAULT 'automatico'
);

-- programa de impressão instalado num computador do totem; só recebe senhas depois de aprovado no painel
CREATE TABLE IF NOT EXISTS programas_de_impressao (
  id            TEXT PRIMARY KEY,
  segredo_hash  TEXT NOT NULL,
  computador    TEXT NOT NULL,
  sistema       TEXT NOT NULL,
  versao        TEXT,
  impressoras   TEXT NOT NULL DEFAULT '[]',
  aprovado      INTEGER NOT NULL DEFAULT 0,
  criado_em     TEXT NOT NULL,
  visto_em      TEXT NOT NULL,
  -- de onde se apresentou da última vez (o painel mostra, para conferir antes de aprovar)
  ip            TEXT,
  -- 1 quando se apresentou pela porta HTTPS da clínica (programa e app a partir da 2.42)
  conexao_segura INTEGER NOT NULL DEFAULT 0
);

-- feriados e recessos: a agenda não oferece horários e o servidor recusa consultas; todo_ano repete o dia e o mês
CREATE TABLE IF NOT EXISTS dias_sem_atendimento (
  id         INTEGER PRIMARY KEY,
  data       TEXT NOT NULL,
  descricao  TEXT NOT NULL,
  todo_ano   INTEGER NOT NULL DEFAULT 0
);

-- férias, congressos, cirurgias: horários de um profissional fora da agenda; sem horas, o dia inteiro
CREATE TABLE IF NOT EXISTS bloqueios_de_agenda (
  id               INTEGER PRIMARY KEY,
  profissional_id  INTEGER NOT NULL REFERENCES profissionais(id),
  data_inicio      TEXT NOT NULL,
  data_fim         TEXT NOT NULL,
  hora_inicio      TEXT,
  hora_fim         TEXT,
  motivo           TEXT NOT NULL,
  criado_por       INTEGER REFERENCES usuarios(id),
  criado_em        TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_bloqueios_prof ON bloqueios_de_agenda (profissional_id, data_inicio, data_fim);

-- quem espera uma vaga; nome e telefone entram na anonimização (LGPD) depois de encerrado o pedido
CREATE TABLE IF NOT EXISTS lista_de_espera (
  id               INTEGER PRIMARY KEY,
  paciente         TEXT NOT NULL,
  telefone         TEXT,
  profissional_id  INTEGER REFERENCES profissionais(id),
  periodo          TEXT NOT NULL DEFAULT 'qualquer' CHECK (periodo IN ('manha','tarde','qualquer')),
  dias_semana      TEXT,
  observacoes      TEXT,
  situacao         TEXT NOT NULL DEFAULT 'aguardando' CHECK (situacao IN ('aguardando','encaixado','desistiu')),
  agendamento_id   INTEGER REFERENCES agendamentos(id),
  criado_por       INTEGER REFERENCES usuarios(id),
  criado_em        TEXT NOT NULL,
  encerrado_em     TEXT
);

-- aparências salvas (nome, cores, modos e logos), trocadas com um clique; aparencia é JSON (FotografiaDaAparencia)
CREATE TABLE IF NOT EXISTS perfis_de_aparencia (
  id             INTEGER PRIMARY KEY,
  nome           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  aparencia      TEXT NOT NULL,
  atualizado_em  TEXT NOT NULL
);

-- quem fez o quê e quando (sem dados de pacientes)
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
`;

module.exports = { ESQUEMA_DO_BANCO };

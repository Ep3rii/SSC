const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { TrilhaDeAuditoria } = require('../../server/auditoria/trilha-de-auditoria');
const { verificarIntegridade } = require('../../server/auditoria/verificar-integridade');
const { prepararBanco } = require('../../server/banco/abrir-banco');
const { anonimizarPacientesAnterioresA } = require('../../server/manutencao/anonimizar-pacientes');

const BANCO_DA_PRIMEIRA_VERSAO = `
  CREATE TABLE locais (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, tipo TEXT NOT NULL, profissional TEXT, ativo INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE agendamentos (id INTEGER PRIMARY KEY, paciente TEXT NOT NULL, telefone TEXT, documento TEXT, consultorio_id INTEGER,
    data TEXT NOT NULL, hora TEXT NOT NULL, observacoes TEXT, status TEXT NOT NULL DEFAULT 'agendado', senha_id INTEGER, criado_por INTEGER);
  CREATE TABLE auditoria (id INTEGER PRIMARY KEY, quando TEXT NOT NULL, usuario_id INTEGER, usuario TEXT, acao TEXT NOT NULL, detalhe TEXT, ip TEXT);
  INSERT INTO locais (nome, tipo, profissional) VALUES ('Consultório 1', 'consultorio', ' Dr. Rui ');
  INSERT INTO agendamentos (paciente, telefone, consultorio_id, data, hora) VALUES
    ('Ana', '11', 1, '2020-01-01', '09:00'), ('Bia', '22', 1, '2030-01-01', '09:00');
  INSERT INTO auditoria (quando, acao) VALUES ('2025-01-01 10:00:00', 'login'), ('2025-01-01 11:00:00', 'logout');`;

function abrirBancoDaPrimeiraVersao() {
  const conexao = new DatabaseSync(':memory:');
  conexao.exec(BANCO_DA_PRIMEIRA_VERSAO);
  return prepararBanco(conexao);
}

test('atualizar um banco antigo cria os profissionais e mantém os agendamentos', () => {
  const banco = abrirBancoDaPrimeiraVersao();
  assert.equal(banco.buscarUm('SELECT nome FROM profissionais').nome, 'Dr. Rui');
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM agendamentos WHERE profissional_id = 1'), 2);
});

test('registros de auditoria antigos entram na cadeia e continuam verificáveis', () => {
  const banco = abrirBancoDaPrimeiraVersao();
  const auditoria = new TrilhaDeAuditoria({ banco, relogio: () => new Date(), logger: { info() {}, erro: (evento, erro) => { throw erro; } } });
  auditoria.encadearRegistrosAntigos();
  auditoria.registrar({ acao: 'backup' });
  assert.deepEqual(verificarIntegridade(banco.percorrer('SELECT * FROM auditoria ORDER BY id')), { integra: true, verificados: 3, problema_id: null });
});

test('anonimização apaga só os pacientes anteriores ao limite', () => {
  const banco = abrirBancoDaPrimeiraVersao();
  assert.deepEqual(anonimizarPacientesAnterioresA(banco, '2025-01-01'), { senhas: 0, agendamentos: 1, lista_de_espera: 0 });
  const pacientes = banco.buscarTodos('SELECT paciente, telefone FROM agendamentos ORDER BY data').map((linha) => ({ ...linha }));
  assert.deepEqual(pacientes, [{ paciente: 'Anonimizado', telefone: null }, { paciente: 'Bia', telefone: '22' }]);
});

test('lista de espera: anonimiza só os pedidos encerrados antes do limite; quem ainda espera continua', () => {
  const banco = abrirBancoDaPrimeiraVersao();
  banco.executarScript(`INSERT INTO lista_de_espera (paciente, telefone, situacao, criado_em, encerrado_em) VALUES
    ('Caio', '33', 'encaixado', '2024-05-01 09:00:00', '2024-06-01 10:00:00'),
    ('Duda', '44', 'desistiu', '2024-05-01 09:00:00', '2025-02-01 10:00:00'),
    ('Elis', '55', 'aguardando', '2020-05-01 09:00:00', NULL)`);
  assert.equal(anonimizarPacientesAnterioresA(banco, '2025-01-01').lista_de_espera, 1);
  const pedidos = banco.buscarTodos('SELECT paciente, telefone FROM lista_de_espera ORDER BY id').map((linha) => ({ ...linha }));
  assert.deepEqual(pedidos, [{ paciente: 'Anonimizado', telefone: null }, { paciente: 'Duda', telefone: '44' }, { paciente: 'Elis', telefone: '55' }]);
});

test('migração interrompida no meio não deixa o banco pela metade: a próxima abertura refaz tudo', () => {
  const conexao = new DatabaseSync(':memory:');
  conexao.exec(BANCO_DA_PRIMEIRA_VERSAO);
  // a conversão dos consultórios em profissionais falha depois de criar a coluna (queda, disco cheio…)
  conexao.exec(`CREATE TABLE profissionais (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, consultorio_id INTEGER);
    CREATE TRIGGER falha_na_conversao BEFORE INSERT ON profissionais BEGIN SELECT RAISE(ABORT, 'queda simulada'); END;`);
  assert.throws(() => prepararBanco(conexao), /queda simulada/);
  const colunas = conexao.prepare('PRAGMA table_info(agendamentos)').all().map(({ name }) => name);
  assert.ok(!colunas.includes('profissional_id'), 'a coluna nova voltou atrás junto com a conversão');
  conexao.exec('DROP TRIGGER falha_na_conversao');
  const banco = prepararBanco(conexao);
  assert.equal(banco.buscarUm('SELECT nome FROM profissionais').nome, 'Dr. Rui');
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM agendamentos WHERE profissional_id = 1'), 2);
});

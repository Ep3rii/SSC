const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco, abrirBancoEm } = require('../../server/banco/abrir-banco');
const { ListaDeBackups, conferirBackup } = require('../../server/manutencao/lista-de-backups');
const { RestauracaoDeBackup } = require('../../server/manutencao/restauracao-de-backup');

const AGORA = new Date(2026, 11, 9, 21, 5, 30);

/** Instalação de teste: banco com um administrador e um guichê. */
function instalacao() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-backups-'));
  const banco = abrirBanco(pasta);
  banco.executar("INSERT INTO usuarios (nome, usuario, senha_hash, perfil) VALUES ('Administrador', 'admin', 'x', 'admin')");
  banco.executar("INSERT INTO locais (nome, tipo) VALUES ('Guichê 1', 'guiche')");
  const lista = new ListaDeBackups({ banco, pasta: path.join(pasta, 'backups'), relogio: () => AGORA });
  const restauracao = new RestauracaoDeBackup({ banco, caminhoDoBanco: path.join(pasta, 'ssc.db'), lista, abrirBancoEm });
  return { pasta, banco, lista, restauracao, apagar: () => { banco.conexao.close(); fs.rmSync(pasta, { recursive: true, force: true }); } };
}

const nomesDosLocais = (banco) => banco.buscarTodos('SELECT nome FROM locais ORDER BY id').map(({ nome }) => nome);
/** Quem restaura: o administrador logado, com a senha (hash) de agora. */
const ADMINISTRADOR = { usuario: 'admin', nome: 'Administrador', senhaHash: 'hash-de-hoje' };
const senhaNoBanco = (banco, usuario) => banco.buscarUm('SELECT senha_hash, perfil, ativo, trocar_senha FROM usuarios WHERE usuario = ?', usuario);

test('backup manual entra na lista com data, tamanho e tipo; nomes fora do padrão não são aceitos', () => {
  const { lista, apagar } = instalacao();
  const nome = lista.fazerManual();
  assert.equal(nome, 'ssc-2026-12-09-210530-manual.db');
  const [item] = lista.listar();
  assert.equal(item.nome, nome);
  assert.equal(item.tipo, 'manual');
  assert.ok(item.tamanho > 0);
  for (const ruim of ['../ssc.db', 'ssc.db', 'ssc-x.db/../../ssc.db', 'nao-existe.db', 'ssc-2026-01-01.db']) {
    assert.throws(() => lista.caminhoDe(ruim), /Backup não encontrado/, ruim);
  }
  apagar();
});

test('conferência: só aceita um banco do SSC íntegro e com administrador', () => {
  const { pasta, lista, apagar } = instalacao();
  const bom = path.join(pasta, 'backups', lista.fazerManual());
  assert.equal(conferirBackup(bom), null);
  const texto = path.join(pasta, 'texto.db');
  fs.writeFileSync(texto, 'isto não é um banco');
  assert.match(conferirBackup(texto) ?? '', /não é um banco do SSC/);
  const outroSqlite = path.join(pasta, 'outro');
  fs.mkdirSync(outroSqlite);
  const outro = abrirBanco(outroSqlite);
  outro.conexao.close();
  assert.match(conferirBackup(path.join(outroSqlite, 'ssc.db')) ?? '', /administrador/);
  apagar();
});

test('restaurar volta os dados do backup, guarda antes o estado atual e encerra as sessões', () => {
  const { banco, lista, restauracao, apagar } = instalacao();
  const nome = lista.fazerManual();
  banco.executar("INSERT INTO locais (nome, tipo) VALUES ('Consultório depois do backup', 'consultorio')");
  banco.executar("INSERT INTO sessoes (token, usuario_id) VALUES ('abc', 1)");
  const { seguranca } = restauracao.restaurar(nome, ADMINISTRADOR);
  assert.deepEqual(nomesDosLocais(banco), ['Guichê 1']);
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM sessoes'), 0);
  assert.match(seguranca, /^ssc-2026-12-09-210530-antes-da-restauracao\.db$/);
  assert.equal(lista.listar().find((item) => item.nome === seguranca)?.tipo, 'seguranca');
  // a cópia de segurança tem o estado de antes: dá para desfazer a restauração
  restauracao.restaurar(seguranca, ADMINISTRADOR);
  assert.deepEqual(nomesDosLocais(banco), ['Guichê 1', 'Consultório depois do backup']);
  apagar();
});

test('arquivo enviado: conferido antes de entrar na lista; inválido é recusado e não fica guardado', () => {
  const { pasta, lista, apagar } = instalacao();
  const bom = fs.readFileSync(path.join(pasta, 'backups', lista.fazerManual()));
  assert.equal(lista.guardarEnviado(bom), 'ssc-2026-12-09-210530-enviado.db');
  assert.throws(() => lista.guardarEnviado(Buffer.from('lixo')), /não é um banco do SSC/);
  assert.deepEqual(lista.listar().map(({ tipo }) => tipo).sort(), ['enviado', 'manual']);
  apagar();
});

test('quem restaura continua entrando com a senha de agora, mesmo que o backup tenha outra (ex.: a senha inicial)', () => {
  const { banco, lista, restauracao, apagar } = instalacao();
  banco.executar("UPDATE usuarios SET senha_hash = 'hash-da-instalacao', trocar_senha = 1 WHERE usuario = 'admin'");
  const daInstalacao = lista.fazerManual();
  banco.executar("UPDATE usuarios SET senha_hash = 'hash-de-hoje', trocar_senha = 0 WHERE usuario = 'admin'");
  restauracao.restaurar(daInstalacao, ADMINISTRADOR);
  assert.deepEqual({ ...senhaNoBanco(banco, 'admin') }, { senha_hash: 'hash-de-hoje', perfil: 'admin', ativo: 1, trocar_senha: 0 });
  apagar();
});

test('administrador criado depois do backup: volta como administrador no banco restaurado', () => {
  const { banco, lista, restauracao, apagar } = instalacao();
  const antigo = lista.fazerManual();
  const novo = { usuario: 'maria', nome: 'Maria Gerente da TI', senhaHash: 'hash-da-maria' };
  restauracao.restaurar(antigo, novo);
  assert.deepEqual({ ...senhaNoBanco(banco, 'maria') }, { senha_hash: 'hash-da-maria', perfil: 'admin', ativo: 1, trocar_senha: 0 });
  apagar();
});

test('quem fez cada backup fica guardado ao lado dos arquivos (sobrevive a uma restauração); o automático é do sistema', () => {
  const { lista, restauracao, apagar } = instalacao();
  const manual = lista.fazerManual('Maria (maria)');
  const { seguranca } = restauracao.restaurar(manual, ADMINISTRADOR);
  const autores = Object.fromEntries(lista.listar().map(({ nome, autor }) => [nome, autor]));
  assert.equal(autores[manual], 'Maria (maria)', 'o banco voltou ao de antes, mas o autor continua');
  assert.equal(autores[seguranca], 'Administrador (admin)');
  apagar();
});

test('juntar a lista: cada backup uma vez, dizendo se está no servidor, na cópia ou nos dois', () => {
  const { juntarBackups } = require('../../server/manutencao/juntar-backups');
  const doServidor = [
    { nome: 'ssc-2026-12-10.db', tipo: 'automatico', criadoEm: '2026-12-10T03:00:00.000Z', tamanho: 10, autor: null },
    { nome: 'ssc-2026-12-10-090000-manual.db', tipo: 'manual', criadoEm: '2026-12-10T09:00:00.000Z', tamanho: 10, autor: 'Maria (maria)' },
  ];
  const daCopia = [
    { nome: 'ssc-2026-12-10.db', criadoEm: '2026-12-10T03:00:05.000Z', tamanho: 10 },
    { nome: 'ssc-2026-12-01.db', criadoEm: '2026-12-01T03:00:00.000Z', tamanho: 9 },
  ];
  const juntos = juntarBackups(doServidor, daCopia);
  assert.deepEqual(juntos.map(({ nome, locais }) => [nome, locais]), [
    ['ssc-2026-12-10-090000-manual.db', ['servidor']], ['ssc-2026-12-10.db', ['servidor', 'copia']], ['ssc-2026-12-01.db', ['copia']],
  ]);
  assert.deepEqual(juntos[2], { nome: 'ssc-2026-12-01.db', tipo: 'automatico', criadoEm: '2026-12-01T03:00:00.000Z', tamanho: 9, autor: null, locais: ['copia'] });
});

test('LGPD: backups do painel mais antigos que o prazo de retenção são apagados; um backup pode ser apagado pelo nome', () => {
  const { lista, apagar } = instalacao();
  const velho = lista.fazerManual('Ana (ana)');
  const novo = lista.copiarBancoAtual('antes-da-atualizacao', null);
  // o manual é de um ano e meio atrás
  const antigo = new Date(AGORA.getTime() - 540 * 24 * 3600 * 1000);
  fs.utimesSync(lista.caminhoDe(velho), antigo, antigo);
  assert.deepEqual(lista.apagarDoPainelAnterioresA(new Date(AGORA.getTime() - 365 * 24 * 3600 * 1000)), [velho]);
  assert.deepEqual(lista.listar().map(({ nome }) => nome), [novo]);
  lista.apagar(novo);
  assert.deepEqual(lista.listar(), []);
  assert.throws(() => lista.apagar('../ssc.db'), /Backup não encontrado/);
  apagar();
});

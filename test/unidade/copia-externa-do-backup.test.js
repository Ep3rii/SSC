const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { RepositorioDeConfiguracoes } = require('../../server/configuracoes/repositorio-de-configuracoes');
const { BackupDiario } = require('../../server/manutencao/backup-diario');
const { CopiaExternaDoBackup } = require('../../server/manutencao/copia-externa-do-backup');

const GB = 1024 ** 3;

/** @param {{ dia?: number, espaco?: (pasta: string) => { livre: number, total: number } }} [opcoes] */
function instalacao({ dia = 10, espaco = () => ({ livre: 50 * GB, total: 100 * GB }) } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-copia-'));
  const banco = abrirBanco(pasta);
  const configuracoes = new RepositorioDeConfiguracoes({ banco });
  const relogio = () => new Date(2026, 11, dia, 3, 0, 0);
  const backup = new BackupDiario({ banco, pasta: path.join(pasta, 'backups'), diasMantidos: 2, relogio });
  const copia = new CopiaExternaDoBackup({ configuracoes, backup, diasMantidos: 2, relogio, medirEspaco: espaco });
  const pendrive = path.join(pasta, 'pendrive');
  fs.mkdirSync(pendrive);
  return { pasta, banco, backup, copia, pendrive, apagar: () => { banco.conexao.close(); fs.rmSync(pasta, { recursive: true, force: true }); } };
}

test('sem pasta escolhida, nada é copiado e não há alerta', () => {
  const { backup, copia, apagar } = instalacao();
  backup.fazerSeFaltar();
  assert.equal(copia.copiarSeFaltar(), null);
  assert.deepEqual(copia.situacao().alertas, []);
  apagar();
});

test('com a pasta escolhida, o backup do dia vai para SSC-backups e só os últimos dias ficam lá', () => {
  const { backup, copia, pendrive, pasta, banco, apagar } = instalacao();
  copia.definirDestino(pendrive);
  for (const dia of [8, 9, 10]) {
    const relogio = () => new Date(2026, 11, dia, 3, 0, 0);
    Object.assign(backup, { relogio });
    Object.assign(copia, { relogio });
    backup.fazerSeFaltar();
    assert.equal(copia.copiarSeFaltar(), `ssc-2026-12-${String(dia).padStart(2, '0')}.db`);
  }
  assert.deepEqual(fs.readdirSync(path.join(pendrive, 'SSC-backups')).sort(), ['ssc-2026-12-09.db', 'ssc-2026-12-10.db']);
  assert.equal(copia.copiarSeFaltar(), null, 'o de hoje já foi copiado');
  const situacao = copia.situacao();
  assert.equal(situacao.destino, pendrive);
  assert.equal(situacao.erro, null);
  assert.match(situacao.ultima_copia ?? '', /^2026-12-10 03:00/);
  assert.deepEqual(situacao.alertas, []);
  assert.ok(pasta && banco);
  apagar();
});

test('pasta que não existe é recusada; pen drive tirado depois vira alerta, e a cópia volta quando ele volta', () => {
  const { backup, copia, pendrive, apagar } = instalacao();
  assert.throws(() => copia.definirDestino(path.join(pendrive, 'nao-existe')), /não foi encontrada/);
  assert.throws(() => copia.definirDestino('relativo/pasta'), /caminho completo/);
  copia.definirDestino(pendrive);
  backup.fazerSeFaltar();
  fs.rmSync(pendrive, { recursive: true });
  assert.throws(() => copia.copiarSeFaltar(), /não foi encontrada/);
  assert.deepEqual(copia.situacao().alertas.map(({ tipo }) => tipo), ['copia_falhou']);
  fs.mkdirSync(pendrive);
  assert.equal(copia.copiarSeFaltar(), 'ssc-2026-12-10.db');
  assert.deepEqual(copia.situacao().alertas, []);
  apagar();
});

test('disco quase cheio (menos de 1 GB ou de 10% livre) vira alerta, no servidor e na pasta da cópia', () => {
  const { copia, pendrive, apagar } = instalacao({ espaco: (pasta) => (pasta.includes('pendrive') ? { livre: 0.5 * GB, total: 16 * GB } : { livre: 5 * GB, total: 100 * GB }) });
  copia.definirDestino(pendrive);
  const alertas = copia.situacao().alertas.map(({ tipo }) => tipo);
  assert.deepEqual(alertas.sort(), ['disco_cheio_destino', 'disco_cheio_servidor']);
  apagar();
});

test('cópia atrasada: com a pasta escolhida e nenhuma cópia há mais de 2 dias, avisa; desligada, não cobra', () => {
  const { copia, pendrive, apagar } = instalacao();
  copia.definirDestino(pendrive);
  assert.deepEqual(copia.situacao().alertas, [], 'acabou de escolher');
  Object.assign(copia, { relogio: () => new Date(2026, 11, 13, 9, 0, 0) });
  assert.deepEqual(copia.situacao().alertas.map(({ tipo }) => tipo), ['copia_atrasada']);
  copia.definirDestino('');
  assert.deepEqual(copia.situacao().alertas, []);
  apagar();
});

test('cópia protegida com senha: vai cifrada (.cifrado), entra na lista e é decifrada com a chave guardada', async () => {
  const { decifrarConteudo } = require('../../server/manutencao/backup-cifrado');
  const { backup, copia, pendrive, apagar } = instalacao();
  copia.definirDestino(pendrive);
  assert.throws(() => copia.definirSenha('curta'), /ao menos 8 caracteres/);
  copia.definirSenha('Cofre-da-Clinica-2026');
  assert.equal(copia.situacao().cifrada, true);
  backup.fazerSeFaltar();
  assert.equal(copia.copiarSeFaltar(), 'ssc-2026-12-10.db.cifrado');
  const arquivo = path.join(pendrive, 'SSC-backups', 'ssc-2026-12-10.db.cifrado');
  const conteudo = fs.readFileSync(arquivo);
  assert.equal(conteudo.includes(Buffer.from('SQLite format 3')), false);
  assert.ok(decifrarConteudo(conteudo, 'Cofre-da-Clinica-2026').subarray(0, 15).equals(Buffer.from('SQLite format 3')));
  assert.equal(copia.copiarSeFaltar(), null, 'a de hoje já está lá');
  assert.deepEqual(copia.listarCopias().map(({ nome }) => nome), ['ssc-2026-12-10.db.cifrado']);
  assert.ok(copia.lerCopia('ssc-2026-12-10.db.cifrado').subarray(0, 15).equals(Buffer.from('SQLite format 3')), 'trazer para o servidor decifra');
  copia.definirSenha('');
  assert.equal(copia.situacao().cifrada, false);
  apagar();
});

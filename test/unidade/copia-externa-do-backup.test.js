const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { RepositorioDeConfiguracoes } = require('../../server/configuracoes/repositorio-de-configuracoes');
const { BackupDiario } = require('../../server/manutencao/backup-diario');
const { CopiaExternaDoBackup } = require('../../server/manutencao/copia-externa-do-backup');
const { pastaDaCopiaNaHora } = require('../apoio/pasta-da-copia-na-hora');

const GB = 1024 ** 3;

/** @param {{ dia?: number, espaco?: (pasta: string) => { livre: number, total: number } }} [opcoes] */
function instalacao({ dia = 10, espaco = () => ({ livre: 50 * GB, total: 100 * GB }) } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-copia-'));
  const banco = abrirBanco(pasta);
  const configuracoes = new RepositorioDeConfiguracoes({ banco });
  const relogio = () => new Date(2026, 11, dia, 3, 0, 0);
  const backup = new BackupDiario({ banco, pasta: path.join(pasta, 'backups'), diasMantidos: 2, relogio });
  const pastaDaCopia = pastaDaCopiaNaHora({ medir: async (destino) => (fs.existsSync(destino) ? espaco(destino) : null) });
  const copia = new CopiaExternaDoBackup({ configuracoes, backup, diasMantidos: 2, relogio, medirEspaco: espaco, pastaDaCopia });
  const pendrive = path.join(pasta, 'pendrive');
  fs.mkdirSync(pendrive);
  return { pasta, banco, backup, copia, pendrive, apagar: () => { banco.conexao.close(); fs.rmSync(pasta, { recursive: true, force: true }); } };
}

test('sem pasta escolhida, nada é copiado e não há alerta', async () => {
  const { backup, copia, apagar } = instalacao();
  backup.fazerSeFaltar();
  assert.equal(await copia.copiarSeFaltar(), null);
  assert.deepEqual((await copia.situacao()).alertas, []);
  apagar();
});

test('com a pasta escolhida, o backup do dia vai para SSC-backups e só os últimos dias ficam lá', async () => {
  const { backup, copia, pendrive, pasta, banco, apagar } = instalacao();
  await copia.definirDestino(pendrive);
  for (const dia of [8, 9, 10]) {
    const relogio = () => new Date(2026, 11, dia, 3, 0, 0);
    Object.assign(backup, { relogio });
    Object.assign(copia, { relogio });
    backup.fazerSeFaltar();
    assert.equal(await copia.copiarSeFaltar(), `ssc-2026-12-${String(dia).padStart(2, '0')}.db`);
  }
  assert.deepEqual(fs.readdirSync(path.join(pendrive, 'SSC-backups')).sort(), ['ssc-2026-12-09.db', 'ssc-2026-12-10.db']);
  assert.equal(await copia.copiarSeFaltar(), null, 'o de hoje já foi copiado');
  const situacao = await copia.situacao();
  assert.equal(situacao.destino, pendrive);
  assert.equal(situacao.erro, null);
  assert.match(situacao.ultima_copia ?? '', /^2026-12-10 03:00/);
  assert.deepEqual(situacao.alertas, []);
  assert.ok(pasta && banco);
  apagar();
});

test('pasta que não existe é recusada; pen drive tirado depois vira alerta, e a cópia volta quando ele volta', async () => {
  const { backup, copia, pendrive, apagar } = instalacao();
  await assert.rejects(copia.definirDestino(path.join(pendrive, 'nao-existe')), /não foi encontrada/);
  await assert.rejects(copia.definirDestino('relativo/pasta'), /caminho completo/);
  await copia.definirDestino(pendrive);
  backup.fazerSeFaltar();
  fs.rmSync(pendrive, { recursive: true });
  await assert.rejects(copia.copiarSeFaltar(), /não foi encontrada/);
  assert.deepEqual((await copia.situacao()).alertas.map(({ tipo }) => tipo), ['copia_falhou']);
  fs.mkdirSync(pendrive);
  assert.equal(await copia.copiarSeFaltar(), 'ssc-2026-12-10.db');
  assert.deepEqual((await copia.situacao()).alertas, []);
  apagar();
});

test('disco quase cheio (menos de 1 GB ou de 10% livre) vira alerta, no servidor e na pasta da cópia', async () => {
  const { copia, pendrive, apagar } = instalacao({ espaco: (pasta) => (pasta.includes('pendrive') ? { livre: 0.5 * GB, total: 16 * GB } : { livre: 5 * GB, total: 100 * GB }) });
  await copia.definirDestino(pendrive);
  const alertas = (await copia.situacao()).alertas.map(({ tipo }) => tipo);
  assert.deepEqual(alertas.sort(), ['disco_cheio_destino', 'disco_cheio_servidor']);
  apagar();
});

test('cópia atrasada: com a pasta escolhida e nenhuma cópia há mais de 2 dias, avisa; desligada, não cobra', async () => {
  const { copia, pendrive, apagar } = instalacao();
  await copia.definirDestino(pendrive);
  assert.deepEqual((await copia.situacao()).alertas, [], 'acabou de escolher');
  Object.assign(copia, { relogio: () => new Date(2026, 11, 13, 9, 0, 0) });
  assert.deepEqual((await copia.situacao()).alertas.map(({ tipo }) => tipo), ['copia_atrasada']);
  await copia.definirDestino('');
  assert.deepEqual((await copia.situacao()).alertas, []);
  apagar();
});

test('cópia protegida com senha: vai cifrada (.cifrado), entra na lista e é decifrada com a chave guardada', async () => {
  const { decifrarConteudo } = require('../../server/manutencao/backup-cifrado');
  const { backup, copia, pendrive, apagar } = instalacao();
  await copia.definirDestino(pendrive);
  assert.throws(() => copia.definirSenha('curta'), /ao menos 8 caracteres/);
  copia.definirSenha('Cofre-da-Clinica-2026');
  assert.equal((await copia.situacao()).cifrada, true);
  backup.fazerSeFaltar();
  assert.equal(await copia.copiarSeFaltar(), 'ssc-2026-12-10.db.cifrado');
  const arquivo = path.join(pendrive, 'SSC-backups', 'ssc-2026-12-10.db.cifrado');
  const conteudo = fs.readFileSync(arquivo);
  assert.equal(conteudo.includes(Buffer.from('SQLite format 3')), false);
  assert.ok(decifrarConteudo(conteudo, 'Cofre-da-Clinica-2026').subarray(0, 15).equals(Buffer.from('SQLite format 3')));
  assert.equal(await copia.copiarSeFaltar(), null, 'a de hoje já está lá');
  assert.deepEqual((await copia.listarCopias()).map(({ nome }) => nome), ['ssc-2026-12-10.db.cifrado']);
  assert.ok((await copia.lerCopia('ssc-2026-12-10.db.cifrado')).subarray(0, 15).equals(Buffer.from('SQLite format 3')), 'trazer para o servidor decifra');
  copia.definirSenha('');
  assert.equal((await copia.situacao()).cifrada, false);
  apagar();
});

test('pasta da cópia que não responde (rede fora do ar) vira alerta, e a medição vale por um minuto', async () => {
  const { copia, pendrive, apagar } = instalacao();
  await copia.definirDestino(pendrive);
  let medicoes = 0;
  Object.assign(copia.pastaDaCopia, {
    medir: async () => {
      medicoes += 1;
      throw new Error('A pasta não respondeu em 5 s.');
    },
  });
  assert.deepEqual((await copia.situacao()).alertas.map(({ tipo }) => tipo), ['copia_sem_resposta']);
  await copia.situacao();
  assert.equal(medicoes, 1, 'o painel pergunta a cada poucos segundos: a pasta não é medida de novo');
  Object.assign(copia, { relogio: () => new Date(2026, 11, 10, 3, 2, 0) });
  await copia.situacao();
  assert.equal(medicoes, 2);
  apagar();
});

test('o "Copiar agora" e a manutenção ao mesmo tempo fazem uma cópia só', async () => {
  const { backup, copia, pendrive, apagar } = instalacao();
  await copia.definirDestino(pendrive);
  backup.fazerSeFaltar();
  const [primeira, segunda] = await Promise.all([copia.copiarSeFaltar(), copia.copiarSeFaltar()]);
  assert.deepEqual([primeira, segunda], ['ssc-2026-12-10.db', 'ssc-2026-12-10.db']);
  assert.equal(await copia.copiarSeFaltar(), null);
  apagar();
});

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { InstaladorDeAtualizacao } = require('../../server/atualizacoes/instalador-de-atualizacao');

const ORIGEM = 'https://github.com/Ep3rii/SSC/releases/download/';
const CONTEUDO = Buffer.from('instalador de teste');
const SHA256 = crypto.createHash('sha256').update(CONTEUDO).digest('hex');
/** a chave das versões de teste (a de verdade fica com o titular) */
const CHAVES = crypto.generateKeyPairSync('ed25519');
const CHAVE_PUBLICA = CHAVES.publicKey.export({ type: 'spki', format: 'pem' }).toString();

/** @param {string} nome @param {Partial<{ endereco: string, tamanho: number | null, sha256: string | null }>} [mudancas] */
const anexo = (nome, mudancas = {}) => ({ nome, endereco: `${ORIGEM}v2.40.0/${nome}`, tamanho: null, sha256: null, ...mudancas });

/**
 * Os anexos da versão: o instalador, o manifesto com o SHA-256 dele e a assinatura do manifesto.
 * @param {{ nome?: string, shaNoManifesto?: string, assinarCom?: crypto.KeyObject, semAssinatura?: boolean, instalador?: object }} [opcoes]
 */
function versao({ nome = 'SSC-Instalador-Windows-2.40.0-AT.exe', shaNoManifesto = SHA256, assinarCom = CHAVES.privateKey, semAssinatura = false, instalador = {} } = {}) {
  const manifesto = Buffer.from(`${shaNoManifesto}  ${nome}\n`);
  const conteudos = {
    [nome]: CONTEUDO,
    'SSC-2.40.0-SHA256SUMS.txt': manifesto,
    'SSC-2.40.0-SHA256SUMS.txt.sig': Buffer.from(crypto.sign(null, manifesto, assinarCom).toString('base64')),
  };
  const pacote = {
    instalador: anexo(nome, { tamanho: CONTEUDO.length, sha256: SHA256, ...instalador }),
    manifesto: semAssinatura ? null : anexo('SSC-2.40.0-SHA256SUMS.txt'),
    assinatura: semAssinatura ? null : anexo('SSC-2.40.0-SHA256SUMS.txt.sig'),
  };
  return { pacote, conteudos };
}

/** @param {{ plataforma?: string, conteudos?: Record<string, Buffer>, status?: number, limpar?: (pasta: string) => void }} [opcoes] */
function criar({ plataforma = 'win32', conteudos = versao().conteudos, status = 200, limpar } = {}) {
  const pasta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-atualizacao-')), 'atualizacao');
  /** @type {{ arquivo: string, usuario: string }[]} */
  const iniciados = [];
  /** @type {string[]} */
  const baixados = [];
  /** @type {string[]} */
  const backups = [];
  /** @type {string[]} */
  const erros = [];
  const instalador = new InstaladorDeAtualizacao({
    pasta, origemPermitida: ORIGEM, plataforma, chavePublica: CHAVE_PUBLICA, logger: { info() {}, erro: (evento) => { erros.push(evento); } },
    buscar: async (endereco) => {
      baixados.push(endereco);
      const conteudo = conteudos[endereco.split('/').pop() ?? ''];
      return new Response(conteudo ?? null, { status: conteudo ? status : 404 });
    },
    iniciarInstalador: async (caminho, usuario) => { iniciados.push({ arquivo: caminho, usuario }); },
    guardarBackup: (versaoNova) => { backups.push(versaoNova); return `ssc-antes-da-atualizacao-${versaoNova}.db`; },
    ...(limpar ? { apagarPasta: limpar } : {}),
  });
  return { instalador, pasta, iniciados, baixados, backups, erros };
}

test('Windows: confere a assinatura da versão, guarda um backup do banco e inicia a instalação silenciosa', async () => {
  const { instalador, pasta, iniciados, backups } = criar();
  await instalador.iniciar(versao().pacote, '2.40.0', 'admin');
  assert.deepEqual(instalador.situacao(), { etapa: 'instalando', versao: '2.40.0', erro: null, comando: null });
  assert.deepEqual(backups, ['2.40.0'], 'o backup vem antes de instalar');
  assert.deepEqual(iniciados, [{ arquivo: path.join(pasta, 'SSC-Instalador-Windows-2.40.0-AT.exe'), usuario: 'admin' }]);
});

test('Linux: baixa o .run conferido para o servidor e mostra o comando (instalar exige root)', async () => {
  const nome = 'SSC-Linux-x64-2.40.0-AT.run';
  const { pacote, conteudos } = versao({ nome });
  const { instalador, pasta, iniciados, backups } = criar({ plataforma: 'linux', conteudos });
  await instalador.iniciar(pacote, '2.40.0', 'admin');
  assert.equal(instalador.situacao().etapa, 'pronta');
  assert.equal(instalador.situacao().comando, `sudo sh ${path.join(pasta, nome)}`);
  assert.deepEqual(backups, ['2.40.0']);
  assert.deepEqual(iniciados, []);
});

test('sem a assinatura, assinada por outra chave ou com o instalador diferente do manifesto: recusa e não instala', async () => {
  const outraChave = crypto.generateKeyPairSync('ed25519').privateKey;
  const casos = [
    [versao({ semAssinatura: true }), /não traz a assinatura/],
    [versao({ assinarCom: outraChave }), /assinatura da versão não confere/],
    [versao({ shaNoManifesto: '0'.repeat(64), instalador: { sha256: null } }), /diferente do publicado/],
  ];
  for (const [{ pacote, conteudos }, motivo] of casos) {
    const { instalador, pasta, iniciados, backups } = criar({ conteudos });
    await instalador.iniciar(pacote, '2.40.0', 'admin');
    assert.equal(instalador.situacao().etapa, 'erro');
    assert.match(instalador.situacao().erro ?? '', motivo);
    assert.deepEqual(iniciados, []);
    assert.deepEqual(backups, []);
    assert.ok(!fs.existsSync(pasta) || fs.readdirSync(pasta).length === 0, 'nenhum instalador fica na pasta');
  }
});

test('arquivo diferente do que o GitHub informa (SHA-256 ou tamanho): não instala', async () => {
  for (const mudancas of [{ sha256: '0'.repeat(64) }, { tamanho: 999 }]) {
    const { pacote, conteudos } = versao({ instalador: mudancas });
    const { instalador, iniciados } = criar({ conteudos });
    await instalador.iniciar(pacote, '2.40.0', 'admin');
    assert.match(instalador.situacao().erro ?? '', /diferente do publicado/);
    assert.deepEqual(iniciados, []);
  }
});

test('download recusado pelo servidor vira erro com o código, sem lançar', async () => {
  const { instalador } = criar({ status: 403 });
  await instalador.iniciar(versao().pacote, '2.40.0', 'admin');
  assert.match(instalador.situacao().erro ?? '', /403/);
});

test('só baixa do endereço oficial das versões, e uma atualização por vez', async () => {
  const { instalador, baixados } = criar();
  const { pacote } = versao();
  assert.throws(() => instalador.iniciar({ ...pacote, instalador: { ...pacote.instalador, endereco: 'https://exemplo.com/SSC.exe' } }, '2.40.0', 'admin'), /endereço oficial/);
  assert.throws(() => instalador.iniciar({ ...pacote, manifesto: anexo('x', { endereco: 'https://exemplo.com/x' }) }, '2.40.0', 'admin'), /endereço oficial/);
  assert.throws(() => instalador.iniciar({ ...pacote, instalador: { ...pacote.instalador, nome: '../fora.exe' } }, '2.40.0', 'admin'), /Nome de instalador inválido/);
  const primeira = instalador.iniciar(pacote, '2.40.0', 'admin');
  assert.throws(() => instalador.iniciar(pacote, '2.40.0', 'admin'), (erro) => erro.status === 409);
  await primeira;
  assert.equal(baixados.length, 3, 'manifesto, assinatura e instalador');
});

test('ao iniciar o servidor, apaga as sobras da atualização anterior; se o Windows não deixar, só registra', async () => {
  const nome = 'SSC-Linux-x64-2.40.0-AT.run';
  const { pacote, conteudos } = versao({ nome });
  const { instalador, pasta } = criar({ plataforma: 'linux', conteudos });
  await instalador.iniciar(pacote, '2.40.0', 'admin');
  assert.equal(fs.readdirSync(pasta).length, 1);
  instalador.limparSobras();
  assert.equal(fs.existsSync(pasta), false);
  // o instalador que acabou de reiniciar o serviço ainda está rodando: apagá-lo dá EPERM no Windows
  const ocupado = criar({ limpar: () => { throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' }); } });
  assert.doesNotThrow(() => ocupado.instalador.limparSobras());
  assert.deepEqual(ocupado.erros, ['sobras_da_atualizacao_ficaram']);
});

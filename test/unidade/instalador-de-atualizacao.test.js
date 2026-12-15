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

/** @param {Partial<{ nome: string, endereco: string, tamanho: number | null, sha256: string | null }>} [mudancas] */
const arquivo = (mudancas = {}) => ({
  nome: 'SSC-Instalador-Windows-2.27.0-AT.exe', endereco: `${ORIGEM}v2.27.0/SSC-Instalador-Windows-2.27.0-AT.exe`,
  tamanho: CONTEUDO.length, sha256: SHA256, ...mudancas,
});

/** @param {{ plataforma?: string, conteudo?: Buffer, status?: number }} [opcoes] */
function criar({ plataforma = 'win32', conteudo = CONTEUDO, status = 200 } = {}) {
  const pasta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-atualizacao-')), 'atualizacao');
  /** @type {{ arquivo: string, usuario: string }[]} */
  const iniciados = [];
  /** @type {string[]} */
  const baixados = [];
  const instalador = new InstaladorDeAtualizacao({
    pasta, origemPermitida: ORIGEM, plataforma, logger: { info() {}, erro() {} },
    buscar: async (endereco) => { baixados.push(endereco); return new Response(conteudo, { status }); },
    iniciarInstalador: async (caminho, usuario) => { iniciados.push({ arquivo: caminho, usuario }); },
  });
  return { instalador, pasta, iniciados, baixados };
}

test('Windows: baixa o instalador da edição, confere tamanho e SHA-256 e inicia a instalação silenciosa', async () => {
  const { instalador, pasta, iniciados } = criar();
  await instalador.iniciar(arquivo(), '2.27.0', 'admin');
  assert.deepEqual(instalador.situacao(), { etapa: 'instalando', versao: '2.27.0', erro: null, comando: null });
  assert.deepEqual(iniciados, [{ arquivo: path.join(pasta, 'SSC-Instalador-Windows-2.27.0-AT.exe'), usuario: 'admin' }]);
});

test('Linux: baixa o .run para o servidor e mostra o comando (instalar exige root)', async () => {
  const { instalador, pasta, iniciados } = criar({ plataforma: 'linux' });
  const nome = 'SSC-Linux-x64-2.27.0-AT.run';
  await instalador.iniciar(arquivo({ nome, endereco: `${ORIGEM}v2.27.0/${nome}` }), '2.27.0', 'admin');
  assert.equal(instalador.situacao().etapa, 'pronta');
  assert.equal(instalador.situacao().comando, `sudo sh ${path.join(pasta, nome)}`);
  assert.deepEqual(iniciados, []);
});

test('arquivo diferente do publicado (SHA-256 ou tamanho): não instala e apaga o download', async () => {
  for (const mudancas of [{ sha256: '0'.repeat(64) }, { tamanho: 999 }]) {
    const { instalador, pasta, iniciados } = criar();
    await instalador.iniciar(arquivo(mudancas), '2.27.0', 'admin');
    assert.equal(instalador.situacao().etapa, 'erro');
    assert.match(instalador.situacao().erro ?? '', /diferente do publicado/);
    assert.deepEqual(iniciados, []);
    assert.ok(!fs.existsSync(pasta) || fs.readdirSync(pasta).length === 0, 'nenhum instalador fica na pasta');
  }
});

test('download recusado pelo servidor vira erro com o código, sem lançar', async () => {
  const { instalador } = criar({ status: 404 });
  await instalador.iniciar(arquivo(), '2.27.0', 'admin');
  assert.match(instalador.situacao().erro ?? '', /404/);
});

test('só baixa do endereço oficial das versões, e uma atualização por vez', async () => {
  const { instalador, baixados } = criar();
  assert.throws(() => instalador.iniciar(arquivo({ endereco: 'https://exemplo.com/SSC.exe' }), '2.27.0', 'admin'), /endereço oficial/);
  assert.throws(() => instalador.iniciar(arquivo({ nome: '../fora.exe' }), '2.27.0', 'admin'), /Nome de instalador inválido/);
  const primeira = instalador.iniciar(arquivo(), '2.27.0', 'admin');
  assert.throws(() => instalador.iniciar(arquivo(), '2.27.0', 'admin'), (erro) => erro.status === 409);
  await primeira;
  assert.equal(baixados.length, 1);
});

test('ao iniciar o servidor, apaga os instaladores que sobraram da atualização anterior', async () => {
  const { instalador, pasta } = criar({ plataforma: 'linux' });
  await instalador.iniciar(arquivo({ nome: 'SSC-Linux-x64-2.27.0-AT.run', endereco: `${ORIGEM}v/SSC-Linux-x64-2.27.0-AT.run` }), '2.27.0', 'admin');
  assert.equal(fs.readdirSync(pasta).length, 1);
  instalador.limparSobras();
  assert.equal(fs.existsSync(pasta), false);
});

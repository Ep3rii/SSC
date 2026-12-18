const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4480);
let token = '';

/** @param {Buffer} dados @returns {number} */
function crc32(dados) {
  let resto = 0xffffffff;
  for (const byte of dados) {
    resto ^= byte;
    for (let bit = 0; bit < 8; bit += 1) resto = resto & 1 ? 0xedb88320 ^ (resto >>> 1) : resto >>> 1;
  }
  return (resto ^ 0xffffffff) >>> 0;
}

/** @param {string} tipo @param {Buffer} dados @returns {Buffer} */
function blocoPng(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const conteudo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados]);
  const soma = Buffer.alloc(4);
  soma.writeUInt32BE(crc32(conteudo));
  return Buffer.concat([tamanho, conteudo, soma]);
}

/**
 * PNG 16 x 8 com transparência: a metade esquerda na cor dada, a direita transparente.
 * @param {number[]} cor [r, g, b] @returns {Buffer}
 */
function logoMeioTransparente(cor) {
  const linha = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 16 }, (_, x) => Buffer.from(x < 8 ? [...cor, 255] : [0, 0, 0, 0]))]);
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(16, 0);
  cabecalho.writeUInt32BE(8, 4);
  cabecalho.set([8, 6], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocoPng('IHDR', cabecalho), blocoPng('IDAT', zlib.deflateSync(Buffer.concat(Array(8).fill(linha)))), blocoPng('IEND', Buffer.alloc(0)),
  ]);
}

/** @param {Buffer} png @returns {Promise<void>} */
const enviarLogo = (png) => fetch(`${painel.servidor.base}/api/admin/aparencia/logo`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: png })
  .then((resposta) => assert.equal(resposta.status, 200));

/** @returns {Promise<boolean>} se o logo da faixa da recepção serena ganhou a placa branca */
async function faixaComPlaca() {
  const tv = await painel.contexto.newPage();
  await tv.goto(`${painel.servidor.base}/tv/?tela=serena`);
  await tv.waitForSelector('#faixa img.logo[alt="Logo da clínica"]');
  await tv.waitForFunction(() => /** @type {HTMLImageElement} */ (document.querySelector('#faixa img.logo')).complete);
  await tv.waitForTimeout(300);
  const temPlaca = await tv.evaluate(() => document.querySelector('#faixa img.logo')?.classList.contains('logo-com-placa') ?? false);
  await tv.close();
  return temPlaca;
}

before(async () => {
  await painel.iniciar();
  token = await painel.servidor.entrarComoAdmin();
  await painel.servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'Serena', estilo: 'serena' } });
});
after(() => painel.parar());

test('TV: o logo colorido com fundo transparente fica sem placa; o escuro, que sumiria na faixa, ganha a placa branca', async () => {
  await enviarLogo(logoMeioTransparente([176, 30, 36]));
  assert.equal(await faixaComPlaca(), false, 'o vermelho aparece sobre a faixa: o logo fica como foi enviado');
  await enviarLogo(logoMeioTransparente([12, 30, 58]));
  assert.equal(await faixaComPlaca(), true, 'marinho sobre marinho: sem a placa, o logo sumiria');
});

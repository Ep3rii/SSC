const assert = require('node:assert/strict');
const { test } = require('node:test');
const { logoEmEscPos, medidasDoLogo, redimensionar } = require('../../server/impressoras/pontos-do-logo');
const { senhaDesenhada } = require('../../server/impressoras/senha-desenhada');
const { cupomDaSenha } = require('../../server/impressoras/cupom-da-senha');
const { pdfDaSenha } = require('../../programa-de-impressao/pdf-da-senha');

/**
 * Um logo de mentira, a 12 pontos por mm: um retângulo preto cheio.
 * @param {number} largura @param {number} altura @returns {import('../../server/tipos').PontosDoLogo}
 */
function logoCheio(largura, altura) {
  const bytesPorLinha = Math.ceil(largura / 8);
  return { largura, altura, pontos: Buffer.alloc(bytesPorLinha * altura, 0xff).toString('base64') };
}

const BASE = { clinica: 'Clínica', codigo: 'N001', tipo: 'Normal', aFrente: 0, linkDoCelular: null, quando: new Date(2026, 11, 17, 9, 5) };

test('o logo cabe na caixa da senha impressa pelo navegador: 14 x 60 mm no papel de 80, 11 x 44 mm no de 58', () => {
  assert.deepEqual(medidasDoLogo(logoCheio(360, 168), 80), { larguraMm: 30, alturaMm: 14 });
  assert.deepEqual(medidasDoLogo(logoCheio(360, 168), 58), { larguraMm: 23.6, alturaMm: 11 });
  // largo demais: a largura manda e a altura diminui
  assert.deepEqual(medidasDoLogo(logoCheio(1440, 168), 80), { larguraMm: 60, alturaMm: 7 });
});

test('redimensionar mantém os pontos (o mais próximo), 8 por byte e 1 = preto', () => {
  const metade = { largura: 16, altura: 2, pontos: Buffer.from([0xff, 0x00, 0xff, 0x00]).toString('base64') };
  assert.deepEqual([...redimensionar(metade, 8, 1)], [0xf0]);
});

test('na senha desenhada, o logo vem primeiro, em mm, com os pontos', () => {
  const senha = senhaDesenhada({ ...BASE, largura: 80, logo: logoCheio(360, 168) });
  const [primeiro] = senha.blocos;
  assert.equal(primeiro.tipo, 'imagem');
  assert.equal(primeiro.tipo === 'imagem' && primeiro.alturaMm, 14);
  assert.equal(senhaDesenhada({ ...BASE, largura: 80, logo: null }).blocos[0].tipo, 'texto', 'sem logo, começa pela clínica');
});

test('na térmica de rede, o logo sai em GS v 0, centralizado, antes do nome da clínica', () => {
  const cupom = cupomDaSenha({ ...BASE, largura: 80, logo: logoCheio(360, 168) });
  const imagem = cupom.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0x00]));
  assert.ok(imagem > 0, 'GS v 0');
  // 30 mm a 8 pontos por mm = 240 pontos = 30 bytes; 14 mm = 112 linhas
  assert.deepEqual([...cupom.subarray(imagem + 4, imagem + 8)], [30, 0, 112, 0]);
  assert.ok(imagem < cupom.indexOf(Buffer.from('Cl')), 'antes da clínica');
  assert.equal(logoEmEscPos(null, 80).length, 0);
});

test('no PDF do Linux, o logo vai como imagem de 1 bit (ImageMask)', () => {
  const { pdf } = pdfDaSenha(senhaDesenhada({ ...BASE, largura: 58, logo: logoCheio(360, 168) }));
  const texto = pdf.toString('latin1');
  assert.match(texto, /\/Subtype \/Image \/Width 360 \/Height 168 \/ImageMask true \/BitsPerComponent 1 \/Decode \[1 0\]/);
  assert.match(texto, /\/XObject << \/Logo 7 0 R >>/);
  assert.match(texto, /\/Logo Do/);
});

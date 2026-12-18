const assert = require('node:assert/strict');
const { test } = require('node:test');

/**
 * Pixels RGBA de mentira: cada entrada é [r, g, b, a] repetida "vezes".
 * @param {[number, number, number, number, number][]} partes @returns {Uint8ClampedArray}
 */
function pixels(partes) {
  return Uint8ClampedArray.from(partes.flatMap(([r, g, b, a, vezes]) => Array.from({ length: vezes }, () => [r, g, b, a]).flat()));
}

const MARINHO = [11, 31, 58];

test('logo colorido com fundo transparente, sobre o marinho da TV: sem placa, como a clínica enviou', async () => {
  const { precisaDePlaca } = await import('../../web/shared/placa-do-logo.js');
  // o vermelho da Haima, a gota branca e o resto transparente
  assert.equal(precisaDePlaca(pixels([[176, 30, 36, 255, 60], [255, 255, 255, 255, 15], [0, 0, 0, 0, 100]]), MARINHO), false);
});

test('logo escuro sobre o fundo escuro: ganha a placa branca para não sumir', async () => {
  const { precisaDePlaca } = await import('../../web/shared/placa-do-logo.js');
  assert.equal(precisaDePlaca(pixels([[15, 30, 60, 255, 70], [0, 0, 0, 0, 100]]), MARINHO), true);
  assert.equal(precisaDePlaca(pixels([[0, 0, 0, 255, 50], [255, 255, 255, 255, 50]]), MARINHO), true, 'metade preta: a metade sumiria');
});

test('sem pixels visíveis ou sem cor de fundo conhecida, não põe placa', async () => {
  const { precisaDePlaca, corDoFundo } = await import('../../web/shared/placa-do-logo.js');
  assert.equal(precisaDePlaca(pixels([[0, 0, 0, 0, 10]]), MARINHO), false);
  assert.equal(precisaDePlaca(pixels([[0, 0, 0, 255, 10]]), null), false);
  assert.deepEqual(corDoFundo('rgb(11, 31, 58)'), MARINHO);
  assert.deepEqual(corDoFundo('rgba(11, 31, 58, 0.5)'), MARINHO);
  assert.equal(corDoFundo('rgba(0, 0, 0, 0)'), null, 'transparente: não dá para saber o fundo');
});

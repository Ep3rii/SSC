const assert = require('node:assert/strict');
const { test } = require('node:test');
const { codigoEmLexend } = require('../../server/impressoras/codigo-em-lexend');

/** @param {NonNullable<ReturnType<typeof codigoEmLexend>>} imagem @param {number} x @param {number} y @returns {boolean} se o ponto é preto */
const preto = (imagem, x, y) => {
  const bytes = Buffer.from(imagem.pontos, 'base64');
  return (bytes[y * Math.ceil(imagem.largura / 8) + (x >> 3)] & (0x80 >> (x & 7))) !== 0;
};

test('código da senha em Lexend: imagem de 1 bit do tamanho da letra, sem sobras em volta', () => {
  const imagem = codigoEmLexend('N001', { pt: 50, pontosPorMm: 12, larguraMaximaMm: 72 });
  assert.ok(imagem);
  // altura das maiúsculas da Lexend (cerca de 0,7 do tamanho): 50 pt = 17,6 mm
  assert.ok(imagem.alturaMm > 11 && imagem.alturaMm < 14, `altura de ${imagem.alturaMm} mm`);
  assert.ok(imagem.larguraMm > 30 && imagem.larguraMm < 72, `largura de ${imagem.larguraMm} mm`);
  assert.equal(imagem.largura, Math.round(imagem.larguraMm * 12));
  assert.equal(Buffer.from(imagem.pontos, 'base64').length, Math.ceil(imagem.largura / 8) * imagem.altura);
  const linhaDoMeio = Math.floor(imagem.altura / 2);
  assert.ok(preto(imagem, 1, linhaDoMeio), 'a haste do N encosta na borda esquerda');
});

test('o furo do O fica branco e as letras que se confundem saem diferentes', () => {
  const letraO = codigoEmLexend('O', { pt: 50, pontosPorMm: 12, larguraMaximaMm: 72 });
  assert.ok(letraO);
  assert.equal(preto(letraO, Math.floor(letraO.largura / 2), Math.floor(letraO.altura / 2)), false, 'o centro do O é furo');
  const desenho = (/** @type {string} */ texto) => codigoEmLexend(texto, { pt: 50, pontosPorMm: 12, larguraMaximaMm: 72 })?.pontos;
  assert.notEqual(desenho('0'), desenho('O'));
  assert.notEqual(desenho('1'), desenho('I'));
});

test('código largo demais diminui até caber; caractere fora da fonte devolve null (fica o texto)', () => {
  const larga = codigoEmLexend('MW999', { pt: 50, pontosPorMm: 8, larguraMaximaMm: 40 });
  assert.ok(larga);
  assert.ok(larga.larguraMm <= 40, `largura de ${larga.larguraMm} mm`);
  assert.equal(codigoEmLexend('N-01', { pt: 50, pontosPorMm: 8, larguraMaximaMm: 72 }), null);
  assert.equal(codigoEmLexend('', { pt: 50, pontosPorMm: 8, larguraMaximaMm: 72 }), null);
});

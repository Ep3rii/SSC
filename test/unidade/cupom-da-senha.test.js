const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cupomDaSenha, textoNaImpressora } = require('../../server/impressoras/cupom-da-senha');

const DADOS = {
  clinica: 'Clínica São José', codigo: 'PD007', tipo: 'Pediatria', aFrente: 1, linkDoCelular: null,
  quando: new Date(2026, 11, 17, 9, 5), largura: /** @type {58 | 80} */ (80),
};

/** @param {Buffer} cupom @param {number[] | Buffer} trecho @returns {boolean} */
const contem = (cupom, trecho) => cupom.includes(Buffer.from(trecho));

test('acentos do português na página de código 850, a que as térmicas usam', () => {
  assert.deepEqual([...textoNaImpressora('ÁÉÍÓÚáéíóú')], [0xb5, 0x90, 0xd6, 0xe0, 0xe9, 0xa0, 0x82, 0xa1, 0xa2, 0xa3]);
  assert.deepEqual([...textoNaImpressora('ãõâêôçÇ à 1º')], [0xc6, 0xe4, 0x83, 0x88, 0x93, 0x87, 0x80, 0x20, 0x85, 0x20, 0x31, 0xa7]);
  assert.equal(textoNaImpressora('–…€').toString('latin1'), '-...?', 'o que a página 850 não tem vira o mais parecido, ou "?"');
});

test('senha impressa: inicia a impressora, escolhe a página 850, centraliza e corta no fim', () => {
  const cupom = cupomDaSenha(DADOS);
  assert.ok(contem(cupom.subarray(0, 2), [0x1b, 0x40]), 'ESC @ no começo');
  assert.ok(contem(cupom, [0x1b, 0x74, 0x02]), 'ESC t 2 = página 850');
  assert.ok(contem(cupom, [0x1b, 0x61, 0x01]), 'centralizado');
  assert.ok(contem(cupom, textoNaImpressora('Clínica São José')));
  assert.ok(contem(cupom, textoNaImpressora('SUA SENHA')));
  assert.ok(contem(cupom, textoNaImpressora('1 pessoa à sua frente')));
  assert.ok(contem(cupom, textoNaImpressora('17/12/2026 às 09:05')));
  assert.ok(contem(cupom.subarray(-4), [0x1d, 0x56, 0x42, 0x00]), 'avança o papel e corta');
});

test('o código sai desenhado na Lexend, a letra da TV, em imagem (GS v 0) que cabe na largura do papel', () => {
  for (const largura of /** @type {(58 | 80)[]} */ ([80, 58])) {
    const cupom = cupomDaSenha({ ...DADOS, largura });
    assert.ok(!contem(cupom, Buffer.from('PD007')), 'o código não vai em texto');
    const inicio = cupom.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0x00]), cupom.indexOf(textoNaImpressora('SUA SENHA')));
    assert.ok(inicio > 0, 'imagem depois de "SUA SENHA"');
    const bytesPorLinha = cupom[inicio + 4] + cupom[inicio + 5] * 256;
    assert.ok(bytesPorLinha * 8 <= (largura - 8) * 8, `${bytesPorLinha * 8} pontos no papel de ${largura} mm`);
  }
});

test('com o acompanhamento pelo celular, o QR vai junto (GS ( k); sem ele, não', () => {
  const link = 'http://192.168.0.10:3000/fila/abc';
  const comQr = cupomDaSenha({ ...DADOS, linkDoCelular: link });
  assert.ok(contem(comQr, [0x1d, 0x28, 0x6b]), 'comando do QR');
  assert.ok(contem(comQr, [0x1d, 0x28, 0x6b, link.length + 3, 0x00, 0x31, 0x50, 0x30, ...Buffer.from(link)]), 'o link guardado no QR');
  assert.ok(!contem(cupomDaSenha(DADOS), [0x1d, 0x28, 0x6b]));
  assert.ok(contem(cupomDaSenha({ ...DADOS, aFrente: 0 }), textoNaImpressora('Você é o próximo')));
});

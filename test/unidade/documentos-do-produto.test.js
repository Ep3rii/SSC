const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const RAIZ = path.join(__dirname, '..', '..');
const ler = (/** @type {string} */ arquivo) => fs.readFileSync(path.join(RAIZ, arquivo), 'utf8');

test('SECURITY.md não fixa uma versão como "atual": a regra é relativa e não envelhece a cada versão', () => {
  const politica = ler('SECURITY.md');
  assert.doesNotMatch(politica, /\d+\.\d+\.x\s*\(atual\)/i);
  assert.match(politica, /A versão atual/);
});

test('o guia da recepção cita os atalhos que o Atendimento oferece', () => {
  const guia = ler('docs/GUIA-DA-RECEPCAO.md');
  const atalhos = ler('web/painel/telas/atendimento/atalhos-do-atendimento.js');
  for (const tecla of ['p', 'r', 'e', 'i', 'a', 'f']) {
    assert.match(atalhos, new RegExp(`\\b${tecla}: '`), `o atalho ${tecla} existe no painel`);
    assert.match(guia, new RegExp(`\\*\\*${tecla.toUpperCase()}\\*\\*`), `o guia explica a tecla ${tecla.toUpperCase()}`);
  }
});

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

test('o guia de instalação aponta para os outros guias e usa as portas que o instalador propõe', () => {
  const guia = ler('docs/INSTALACAO.md');
  for (const link of ['GUIA-DA-RECEPCAO.md', 'SEGURANCA.md', 'TERMO-DE-ENTREGA-E-ACEITE.md']) assert.match(guia, new RegExp(link.replace('.', '\\.')));
  const portas = ler('scripts/instalador/pagina-portas.nsh');
  for (const porta of ['3000', '3443']) {
    assert.match(portas, new RegExp(porta), `o instalador propõe a porta ${porta}`);
    assert.match(guia, new RegExp(`\\*\\*${porta}\\*\\*`), `o guia cita a porta ${porta}`);
  }
  for (const link of guia.matchAll(/\]\(([^)#]+\.md)\)/g)) assert.ok(fs.existsSync(path.join(RAIZ, 'docs', link[1])), `link quebrado: ${link[1]}`);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const WEB = path.join(__dirname, '..', '..', 'web');

/** @param {string} pasta @returns {string[]} */
const folhas = (pasta) => fs.readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
  const caminho = path.join(pasta, item.name);
  if (item.isDirectory()) return folhas(caminho);
  return item.name.endsWith('.css') ? [caminho] : [];
});

test('folhas de estilo com chaves equilibradas: uma "}" a mais anula em silêncio a regra seguinte (o cabeçalho do totem, na 2.47)', () => {
  for (const arquivo of folhas(WEB)) {
    const semComentarios = fs.readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
    let nivel = 0;
    semComentarios.split('\n').forEach((linha, indice) => {
      for (const caractere of linha) {
        if (caractere === '{') nivel += 1;
        if (caractere === '}') nivel -= 1;
        assert.ok(nivel >= 0, `${path.relative(WEB, arquivo)}: "}" sem par perto da linha ${indice + 1} (sem contar comentários)`);
      }
    });
    assert.equal(nivel, 0, `${path.relative(WEB, arquivo)}: falta fechar ${nivel} chave(s)`);
  }
});

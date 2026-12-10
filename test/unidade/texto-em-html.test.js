const assert = require('node:assert/strict');
const { test } = require('node:test');
const { textoEmHtml } = require('../../server/sobre/texto-em-html');

test('títulos, parágrafos, negrito, itálico e código', () => {
  const html = textoEmHtml('# Termos\n\nUm **texto** com *ênfase* e `C:\\SSC`.\nNa linha de baixo.\n\n## 1. Seção');
  assert.equal(html, '<h1>Termos</h1>\n<p>Um <strong>texto</strong> com <em>ênfase</em> e <code>C:\\SSC</code>. Na linha de baixo.</p>\n<h2>1. Seção</h2>');
});

test('listas com marcador, numeradas e com subitens', () => {
  const html = textoEmHtml('- um\n- dois:\n  - dois a\n  - dois b\n\n1. primeiro\n2. segundo');
  assert.equal(html, '<ul><li>um</li><li>dois:<ul><li>dois a</li><li>dois b</li></ul></li></ul>\n<ol><li>primeiro</li><li>segundo</li></ol>');
});

test('tabela com cabeçalho e citação', () => {
  const html = textoEmHtml('| Papel | Quem |\n|---|---|\n| **Controlador** | A clínica |\n\n> **Aviso:** leia.');
  assert.equal(html, '<table><thead><tr><th>Papel</th><th>Quem</th></tr></thead><tbody><tr><td><strong>Controlador</strong></td><td>A clínica</td></tr></tbody></table>'
    + '\n<blockquote><p><strong>Aviso:</strong> leia.</p></blockquote>');
});

test('escapa HTML: nada do texto vira marcação', () => {
  const html = textoEmHtml('<script>alert(1)</script> & "aspas" **<b>x</b>**');
  assert.equal(html, '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;aspas&quot; <strong>&lt;b&gt;x&lt;/b&gt;</strong></p>');
});

test('links: http(s) abrem; os documentos do SSC viram as páginas do Sobre; o resto fica só como texto', () => {
  const html = textoEmHtml('[GitHub](https://github.com/Ep3rii) · [Termos](TERMOS-DE-LICENCA.md) · [LGPD](docs/PRIVACIDADE-LGPD.md) · [x](javascript:alert(1))');
  assert.equal(html, '<p><a href="https://github.com/Ep3rii" rel="noopener" target="_blank">GitHub</a> · <a href="/sobre/termos">Termos</a>'
    + ' · <a href="/sobre/privacidade">LGPD</a> · x</p>');
});

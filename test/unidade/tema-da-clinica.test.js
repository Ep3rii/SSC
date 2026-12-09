const assert = require('node:assert/strict');
const { test } = require('node:test');
const { contraste } = require('../../server/aparencia/cores-acessiveis');
const { PALETAS_PRONTAS } = require('../../server/aparencia/paletas-prontas');
const { cssDoTema, gerarTemaDaClinica } = require('../../server/aparencia/tema-da-clinica');

const BRANCO = '#FFFFFF';

test('contraste segue a WCAG: preto no branco 21:1, mesma cor 1:1', () => {
  assert.equal(Math.round(contraste('#000000', BRANCO)), 21);
  assert.equal(contraste('#0B2A4A', '#0B2A4A'), 1);
});

test('paleta padrão não muda nada: valem os tons do guia de marca', () => {
  assert.deepEqual(gerarTemaDaClinica({ paleta: 'ssc', cor_principal: '', cor_destaque: '' }), { variaveis: {}, ajustes: [] });
});

test('nenhuma paleta pronta precisa de ajuste, e todos os tons derivados são legíveis', () => {
  for (const [id, paleta] of Object.entries(PALETAS_PRONTAS).filter(([chave]) => chave !== 'ssc')) {
    const { variaveis, ajustes } = gerarTemaDaClinica({ paleta: id, cor_principal: '', cor_destaque: '' });
    assert.deepEqual(ajustes, [], id);
    assert.equal(variaveis['--marinho'], paleta.principal, id);
    assert.ok(contraste(variaveis['--verde-texto'], BRANCO) >= 4.5, `${id}: --verde-texto`);
    assert.ok(contraste(variaveis['--verde-texto-claro'], variaveis['--verde-claro']) >= 4.5, `${id}: --verde-texto-claro`);
    assert.ok(contraste(variaveis['--aqua'], variaveis['--noite']) >= 4.5, `${id}: --aqua sobre --noite`);
  }
});

test('cor personalizada clara demais é escurecida e o ajuste é explicado', () => {
  const { variaveis, ajustes } = gerarTemaDaClinica({ paleta: 'personalizada', cor_principal: '#F5F5F5', cor_destaque: '#FFE066' });
  assert.equal(ajustes.length, 2);
  assert.ok(contraste(variaveis['--marinho'], '#EEF3F8') >= 4.5);
  assert.ok(contraste(variaveis['--verde'], BRANCO) >= 3);
});

test('a folha de estilo só tem variáveis de cor', () => {
  const css = cssDoTema(gerarTemaDaClinica({ paleta: 'vinho', cor_principal: '', cor_destaque: '' }));
  assert.match(css, /^\/\*[^*]+\*\/\n:root \{\n( {2}--[a-z-]+: #[0-9A-F]{6};\n)+\}\n$/);
});

test('cores dos tipos de senha: todas legíveis com texto branco (botões do totem)', () => {
  const { CORES_DOS_TIPOS } = require('../../server/tipos-de-senha/cores-dos-tipos');
  assert.ok(CORES_DOS_TIPOS.length >= 6);
  for (const { cor, nome } of CORES_DOS_TIPOS) assert.ok(contraste(cor, BRANCO) >= 4.5, `${nome} (${cor}): ${contraste(cor, BRANCO).toFixed(2)}:1`);
});

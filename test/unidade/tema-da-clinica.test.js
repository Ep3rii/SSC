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

const SEM_CORES = { cor_principal: '', cor_destaque: '', cor_terciaria: '' };

test('paleta padrão não muda nada: valem os tons do guia de marca', () => {
  assert.deepEqual(gerarTemaDaClinica({ paleta: 'ssc', ...SEM_CORES }), { variaveis: {}, ajustes: [] });
});

test('toda paleta pronta tem três cores distintas: primária, secundária e terciária', () => {
  for (const [id, { principal, destaque, terciaria }] of Object.entries(PALETAS_PRONTAS)) {
    for (const cor of [principal, destaque, terciaria]) assert.match(cor, /^#[0-9A-F]{6}$/, id);
    assert.equal(new Set([principal, destaque, terciaria]).size, 3, id);
  }
});

test('nenhuma paleta pronta precisa de ajuste, e todos os tons derivados são legíveis', () => {
  for (const [id, paleta] of Object.entries(PALETAS_PRONTAS).filter(([chave]) => chave !== 'ssc')) {
    const { variaveis, ajustes } = gerarTemaDaClinica({ paleta: id, ...SEM_CORES });
    assert.deepEqual(ajustes, [], id);
    assert.equal(variaveis['--marinho'], paleta.principal, id);
    assert.equal(variaveis['--azul'], paleta.terciaria, id);
    assert.ok(contraste(variaveis['--azul'], variaveis['--azul-claro']) >= 4.5, `${id}: --azul sobre --azul-claro`);
    assert.ok(contraste(variaveis['--marinho'], variaveis['--nevoa']) >= 4.5, `${id}: --marinho sobre --nevoa`);
    assert.ok(contraste(variaveis['--cinza'], variaveis['--nevoa']) >= 4.5, `${id}: --cinza sobre --nevoa`);
    assert.ok(contraste(variaveis['--borda-campo'], BRANCO) >= 3, `${id}: --borda-campo`);
    assert.ok(contraste(variaveis['--texto-no-escuro'], variaveis['--noite']) >= 4.5, `${id}: --texto-no-escuro`);
    assert.ok(contraste(variaveis['--verde-texto'], BRANCO) >= 4.5, `${id}: --verde-texto`);
    assert.ok(contraste(variaveis['--verde-texto-claro'], variaveis['--verde-claro']) >= 4.5, `${id}: --verde-texto-claro`);
    assert.ok(contraste(variaveis['--aqua'], variaveis['--noite']) >= 4.5, `${id}: --aqua sobre --noite`);
  }
});

test('cor personalizada clara demais é escurecida e o ajuste é explicado', () => {
  const { variaveis, ajustes } = gerarTemaDaClinica({ paleta: 'personalizada', cor_principal: '#F5F5F5', cor_destaque: '#FFE066', cor_terciaria: '#9FD3FF' });
  assert.equal(ajustes.length, 3);
  assert.ok(contraste(variaveis['--marinho'], variaveis['--nevoa']) >= 4.5);
  assert.ok(contraste(variaveis['--verde'], BRANCO) >= 3);
  assert.ok(contraste(variaveis['--azul'], variaveis['--azul-claro']) >= 4.5);
});

test('instalação antiga sem cor terciária usa a da paleta padrão', () => {
  const { variaveis } = gerarTemaDaClinica({ paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#0A7D6B', cor_terciaria: '' });
  assert.equal(variaveis['--azul'], PALETAS_PRONTAS.ssc.terciaria);
});

test('a folha de estilo só tem variáveis de cor', () => {
  const css = cssDoTema(gerarTemaDaClinica({ paleta: 'vinho', ...SEM_CORES }));
  assert.match(css, /^\/\*[^*]+\*\/\n:root \{\n( {2}--[a-z-]+: #[0-9A-F]{6};\n)+\}\n$/);
});

test('cores dos tipos de senha: todas legíveis com texto branco (botões do totem)', () => {
  const { CORES_DOS_TIPOS } = require('../../server/tipos-de-senha/cores-dos-tipos');
  assert.ok(CORES_DOS_TIPOS.length >= 6);
  for (const { cor, nome } of CORES_DOS_TIPOS) assert.ok(contraste(cor, BRANCO) >= 4.5, `${nome} (${cor}): ${contraste(cor, BRANCO).toFixed(2)}:1`);
});

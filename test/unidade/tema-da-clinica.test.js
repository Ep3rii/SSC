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
  const { variaveis, ajustes } = gerarTemaDaClinica({ paleta: 'ssc', ...SEM_CORES });
  assert.deepEqual({ variaveis, ajustes }, { variaveis: {}, ajustes: [] });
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
  const [claro] = css.split('@media');
  assert.match(claro, /^\/\*[^*]+\*\/\n:root \{\n( {2}--[a-z-]+: #[0-9A-F]{6};\n)+\}\n$/);
  // no escuro, além das cores, só a sombra e o color-scheme (controles do navegador escuros)
  for (const linha of css.split('\n').filter((texto) => texto.startsWith('    --'))) assert.match(linha, /^ {4}--[a-z-]+: (#[0-9A-F]{6}|0 [^;]+);$/, linha);
});

test('cores dos tipos de senha: todas legíveis com texto branco (botões do totem)', () => {
  const { CORES_DOS_TIPOS } = require('../../server/tipos-de-senha/cores-dos-tipos');
  assert.ok(CORES_DOS_TIPOS.length >= 6);
  for (const { cor, nome } of CORES_DOS_TIPOS) assert.ok(contraste(cor, BRANCO) >= 4.5, `${nome} (${cor}): ${contraste(cor, BRANCO).toFixed(2)}:1`);
});

test('modo escuro: toda paleta (inclusive a do SSC) gera tons escuros legíveis', () => {
  for (const id of Object.keys(PALETAS_PRONTAS)) {
    const { escuras: e } = gerarTemaDaClinica({ paleta: id, ...SEM_CORES });
    /** @param {string} texto @param {string} fundo @param {number} minimo */
    const legivel = (texto, fundo, minimo = 4.5) => assert.ok(contraste(e[texto], e[fundo]) >= minimo,
      `${id}: ${texto} sobre ${fundo} = ${contraste(e[texto], e[fundo]).toFixed(2)}:1`);
    legivel('--texto-forte', '--superficie', 7);
    legivel('--texto-forte', '--nevoa', 7);
    legivel('--cinza', '--superficie');
    legivel('--cinza', '--nevoa');
    legivel('--verde-na-tela', '--superficie');
    legivel('--verde-texto-claro', '--verde-claro');
    legivel('--azul-na-tela', '--superficie');
    legivel('--azul-na-tela', '--azul-claro');
    legivel('--perigo-na-tela', '--perigo-claro');
    legivel('--alerta-na-tela', '--alerta-claro');
    legivel('--borda-campo', '--superficie', 3);
    assert.ok(contraste(e['--superficie'], '#FFFFFF') > 12, `${id}: a superfície é escura`);
  }
});

test('folha de estilo: o escuro vale por escolha (data-tema) ou pelo sistema, nunca na impressão', () => {
  const css = cssDoTema(gerarTemaDaClinica({ paleta: 'ssc', ...SEM_CORES }));
  assert.match(css, /@media screen \{\n {2}html\[data-tema="escuro"\] \{/);
  assert.match(css, /@media screen and \(prefers-color-scheme: dark\) \{\n {2}html:not\(\[data-tema\]\) \{/);
  assert.match(css, /color-scheme: dark;/);
});

test('modo escuro: anel de foco e marcadores na primária visíveis (3:1), e o texto secundário legível também sobre os tons de seleção', () => {
  const { contraste } = require('../../server/aparencia/cores-acessiveis');
  const { gerarTonsEscuros } = require('../../server/aparencia/tema-escuro');
  const paletas = [['#0B2A4A', '#0FA08A', '#1F5FD6'], ['#7A1F3D', '#F4B400', '#00BCD4'], ['#2E7D32', '#81C784', '#1565C0'], ['#333333', '#999999', '#555555']];
  for (const [principal, destaque, terciaria] of paletas) {
    const escuro = gerarTonsEscuros({ principal, destaque, terciaria });
    const superficie = escuro['--superficie'];
    assert.ok(contraste(escuro['--foco'], superficie) >= 3, `foco em ${principal}`);
    assert.ok(contraste(escuro['--foco'], escuro['--nevoa']) >= 3, `foco sobre o fundo em ${principal}`);
    assert.ok(contraste(escuro['--marinho-na-tela'], superficie) >= 3, `ponto "agendada" em ${principal}`);
    assert.ok(contraste('#FFFFFF', escuro['--marinho-na-tela']) >= 4.5, `texto branco do selo "em atendimento" em ${principal}`);
    for (const tom of ['--verde-claro', '--azul-claro', '--perigo-claro', '--alerta-claro']) {
      assert.ok(contraste(escuro['--cinza'], escuro[tom]) >= 4.5, `cinza sobre ${tom} em ${principal}`);
    }
  }
});

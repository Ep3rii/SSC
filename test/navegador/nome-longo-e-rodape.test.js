const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const NOME_LONGO = 'HAIMA - INSTITUTO DE HEMOTERAPIA E HEMATOLOGIA DO MARANHÃO';
const painel = new PainelNoNavegador(4419);

/** O texto inteiro cabe na caixa: nem cortado embaixo (linhas) nem do lado. @param {string} seletor */
const cabeInteiro = (seletor) => painel.pagina.locator(seletor).evaluate((elemento) => (
  elemento.textContent.length > 0 && elemento.scrollHeight <= elemento.clientHeight + 1 && elemento.scrollWidth <= elemento.clientWidth + 1));

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  const token = await painel.servidor.entrarComoAdmin();
  await painel.servidor.pedir('PUT', '/api/admin/config', { token, corpo: { nome_clinica: NOME_LONGO } });
});
after(() => painel.parar());

test('nome longo da clínica aparece inteiro no totem, na TV e no painel (menu e barra do celular)', async () => {
  const { pagina } = painel;
  await pagina.setViewportSize({ width: 497, height: 920 });
  await painel.abrirTela('/totem/');
  await pagina.waitForSelector(`#nome-clinica:text-is("${NOME_LONGO}")`);
  assert.ok(await cabeInteiro('#nome-clinica'), 'totem');
  await pagina.setViewportSize({ width: 1280, height: 720 });
  await painel.abrirTela('/tv/');
  await pagina.waitForSelector(`#nome-clinica:text-is("${NOME_LONGO}")`, { state: 'attached' });
  assert.ok(await cabeInteiro('#nome-clinica'), 'TV');
  await painel.abrir();
  await pagina.hover('#lateral');
  await pagina.waitForSelector(`#app-clinica:text-is("${NOME_LONGO}")`);
  await pagina.waitForTimeout(300);
  assert.ok(await cabeInteiro('#app-clinica'), 'menu do painel');
  await pagina.setViewportSize({ width: 390, height: 844 });
  await pagina.waitForTimeout(300);
  assert.ok(await cabeInteiro('#topo-clinica'), 'barra do topo no celular');
});

test('tocar no usuário abre Trocar senha e Sair; Esc fecha', async () => {
  const { pagina } = painel;
  await pagina.setViewportSize({ width: 1280, height: 800 });
  await painel.abrir();
  await pagina.hover('#lateral');
  assert.equal(await pagina.isVisible('#menu-do-usuario'), false, 'fechado de início');
  await pagina.click('#botao-usuario');
  await pagina.waitForSelector('#menu-do-usuario [data-acao="sair"]', { state: 'visible' });
  assert.equal(await pagina.getAttribute('#botao-usuario', 'aria-expanded'), 'true');
  assert.ok(await pagina.isVisible('#menu-do-usuario [data-acao="trocarSenha"]'));
  await pagina.keyboard.press('Escape');
  await pagina.waitForSelector('#menu-do-usuario', { state: 'hidden' });
  assert.deepEqual(painel.errosDaPagina, []);
});

test('o modo fica num ícone no canto: abre as opções e, escolhido, mostra sol, lua ou A', async () => {
  const { pagina } = painel;
  await painel.abrir();
  await pagina.hover('#lateral');
  await pagina.click('#botao-tema');
  await pagina.waitForSelector('#opcoes-de-tema [data-modo="escuro"]', { state: 'visible' });
  await pagina.click('#opcoes-de-tema [data-modo="escuro"]');
  await pagina.waitForSelector('#opcoes-de-tema', { state: 'hidden' });
  assert.equal(await pagina.getAttribute('html', 'data-tema'), 'escuro');
  assert.equal(await pagina.getAttribute('#botao-tema', 'data-modo'), 'escuro');
  assert.match(await pagina.getAttribute('#botao-tema', 'aria-label') ?? '', /Escuro/);
  await pagina.click('#botao-tema');
  await pagina.click('#opcoes-de-tema [data-modo="automatico"]');
  assert.equal(await pagina.getAttribute('#botao-tema', 'data-modo'), 'automatico');
  assert.equal((await pagina.textContent('#botao-tema'))?.trim(), 'A');
  // a escolha fica guardada neste computador
  await painel.abrir();
  assert.equal(await pagina.getAttribute('#botao-tema', 'data-modo'), 'automatico');
  assert.deepEqual(painel.errosDaPagina, []);
});

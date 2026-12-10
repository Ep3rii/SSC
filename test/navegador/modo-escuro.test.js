const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4361);

/** @param {import('playwright-core').Page} pagina @param {string} seletor @returns {Promise<number>} luminância (0 a 1) do fundo */
const claridadeDoFundo = (pagina, seletor) => pagina.evaluate((alvo) => {
  const [r, g, b] = getComputedStyle(/** @type {Element} */ (document.querySelector(alvo))).backgroundColor.match(/\d+/g).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}, seletor);

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
});
after(() => tela.parar());

test('painel: cada pessoa escolhe Claro, Escuro ou Automático, e a escolha fica no computador', async () => {
  const { pagina } = tela;
  assert.equal(await pagina.getAttribute('html', 'data-tema'), null, 'o padrão é Automático (segue o sistema)');
  await pagina.click('#btn-menu').catch(() => {});
  await pagina.locator('[data-acao="tema"][data-modo="escuro"]').dispatchEvent('click');
  assert.equal(await pagina.getAttribute('html', 'data-tema'), 'escuro');
  assert.ok(await claridadeDoFundo(pagina, '.cartao') < 0.2, 'cartão escuro');
  await pagina.reload();
  await pagina.waitForSelector('#tela-app:not(.oculto)');
  assert.equal(await pagina.getAttribute('html', 'data-tema'), 'escuro', 'a escolha volta ao abrir de novo');
  await pagina.locator('[data-acao="tema"][data-modo="claro"]').dispatchEvent('click');
  assert.ok(await claridadeDoFundo(pagina, '.cartao') > 0.9, 'cartão claro');
});

test('painel em Automático segue o sistema; a impressão é sempre clara', async () => {
  const { pagina } = tela;
  await pagina.locator('[data-acao="tema"][data-modo="automatico"]').dispatchEvent('click');
  assert.equal(await pagina.getAttribute('html', 'data-tema'), null);
  await pagina.emulateMedia({ colorScheme: 'dark' });
  assert.ok(await claridadeDoFundo(pagina, '.cartao') < 0.2, 'sistema escuro: painel escuro');
  await pagina.emulateMedia({ colorScheme: 'dark', media: 'print' });
  assert.ok(await claridadeDoFundo(pagina, '.cartao') > 0.9, 'impressão clara');
  await pagina.emulateMedia({ colorScheme: 'light', media: 'screen' });
});

test('TV e totem: o modo vem das Configurações, igual para todos os aparelhos', async () => {
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('PUT', '/api/admin/config', { token, corpo: { tv_tema: 'escuro', totem_tema: 'claro' } });
  const tv = await tela.contexto.newPage();
  await tv.goto(`${tela.servidor.base}/tv/?som=off`);
  await tv.waitForFunction(() => document.documentElement.dataset.tema === 'escuro');
  assert.ok(await claridadeDoFundo(tv, '.ultimas') < 0.2, 'TV escura');
  const totem = await tela.contexto.newPage();
  await totem.emulateMedia({ colorScheme: 'dark' });
  await totem.goto(`${tela.servidor.base}/totem/`);
  await totem.waitForSelector('.opcao');
  assert.equal(await totem.getAttribute('html', 'data-tema'), 'claro', 'o totem não segue o sistema');
  assert.equal((await tela.servidor.pedir('PUT', '/api/admin/config', { token, corpo: { tv_tema: 'roxo' } })).status, 400);
  assert.deepEqual(tela.errosDaPagina, []);
});

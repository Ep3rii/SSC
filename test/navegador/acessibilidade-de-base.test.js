const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4476);
before(() => painel.iniciar());
after(() => painel.parar());

/**
 * O painel aberto num monitor Full HD, com a janela de um tamanho (o zoom de 200% é a janela pela metade em pixels CSS).
 * @param {{ width: number, height: number }} janela @returns {Promise<number>} a base do texto, em px
 */
async function baseDoTexto(janela) {
  const contexto = await painel.navegador.newContext({ viewport: janela, screen: { width: 1920, height: 1080 }, locale: 'pt-BR' });
  const pagina = await contexto.newPage();
  await pagina.goto(`${painel.servidor.base}/painel/`);
  await pagina.waitForSelector('#form-login');
  const base = await pagina.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await contexto.close();
  return base;
}

test('zoom de 200%: a base do texto não encolhe, e o zoom a dobra de verdade (antes, o texto crescia só 1,4 vez)', async () => {
  const semZoom = await baseDoTexto({ width: 1920, height: 990 });
  const comZoom = await baseDoTexto({ width: 960, height: 495 });
  assert.equal(comZoom, semZoom);
  // a mesma escala de antes, sem zoom: Full HD com a janela maximizada fica em cerca de 17,4 px
  assert.ok(semZoom > 16.5 && semZoom < 18.5, `base de ${semZoom}px`);
});

test('teclado e leitor de tela: menu diz a tela aberta, envio de arquivo alcançável pelo Tab e avisos anunciados', async () => {
  const { pagina } = painel;
  await painel.entrarComoAdmin();
  assert.equal(await pagina.getAttribute('#menu button[aria-current="page"]', 'aria-label'), 'Atendimento');
  await painel.irPara('Configurações');
  assert.equal(await pagina.getAttribute('#menu button[aria-current="page"]', 'aria-label'), 'Configurações');
  // o campo do logo não está mais escondido do Tab: recebe o foco, e o botão em volta mostra o anel
  await pagina.focus('#arquivo-logo');
  assert.equal(await pagina.evaluate(() => document.activeElement?.id), 'arquivo-logo');
  assert.equal(await pagina.locator('#arquivo-logo').evaluate((campo) => campo.hidden), false);
  // aviso de sucesso: a região viva fixa recebe o texto, e o leitor de tela o anuncia
  await pagina.click('#form-config button[type=submit]');
  await pagina.waitForFunction(() => document.getElementById('anuncio-educado')?.textContent === 'Configurações salvas.');
  assert.equal(await pagina.getAttribute('#anuncio-educado', 'aria-live'), 'polite');
  assert.deepEqual(painel.errosDaPagina, []);
});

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

test('zoom de 75% e 50%: a base cresce com a janela, como antes da 2.50, e o painel continua ocupando a tela', async () => {
  // a conta pela janela, a de sempre: clamp(13px, min(0.62vw + 7px, 1.25vh + 5px), 22px)
  const pelaJanela = ({ width, height }) => Math.min(22, Math.max(13, Math.min(0.0062 * width + 7, 0.0125 * height + 5)));
  for (const janela of [{ width: 2560, height: 1320 }, { width: 3840, height: 1980 }]) {
    const base = await baseDoTexto(janela);
    assert.ok(Math.abs(base - pelaJanela(janela)) < 0.05, `janela ${janela.width}x${janela.height}: base ${base}px, esperada ${pelaJanela(janela)}px`);
  }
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

test('zoom de 200%: o menu vira a gaveta (janela baixa) e a tabela larga rola dentro do cartão, sem alargar a página', async () => {
  const token = await painel.servidor.entrarComoAdmin();
  await painel.servidor.cadastrarLocaisDeExemplo(token);
  await painel.servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  const contexto = await painel.navegador.newContext({ viewport: { width: 960, height: 495 }, deviceScaleFactor: 2, screen: { width: 1920, height: 1080 }, locale: 'pt-BR' });
  const pagina = await contexto.newPage();
  await pagina.goto(`${painel.servidor.base}/painel/?aba=senhas`);
  await pagina.fill('#form-login [name=usuario]', 'admin');
  await pagina.fill('#form-login [name=senha]', require('../apoio/servidor-de-teste').SENHA_DO_ADMIN);
  await pagina.click('#form-login button[type=submit]');
  await pagina.waitForSelector('.tabela-senhas');
  assert.equal(await pagina.isVisible('#btn-menu'), true, 'a barra do topo com o botão da gaveta');
  const { largura, rolagem } = await pagina.evaluate(() => ({ largura: document.documentElement.clientWidth, rolagem: document.documentElement.scrollWidth }));
  assert.ok(rolagem <= largura, `a página rola para o lado: ${rolagem}px de conteúdo em ${largura}px`);
  // Relatórios: a barra de filtros, alta, não fica presa no alto cobrindo os números ao rolar
  await pagina.click('#btn-menu');
  await pagina.click('#menu button[aria-label="Relatórios"]');
  await pagina.waitForSelector('.barra-do-relatorio');
  assert.equal(await pagina.locator('.barra-do-relatorio').evaluate((barra) => getComputedStyle(barra).position), 'static');
  await contexto.close();
});

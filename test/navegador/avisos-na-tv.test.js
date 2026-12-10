const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

/** Menor PNG válido (1×1 px): o cartaz do aviso de imagem. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const tela = new PainelNoNavegador(4387);
/** @type {import('playwright-core').Page} */
let tv;
let token = '';

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  token = await tela.servidor.entrarComoAdmin();
  await tela.irPara('TVs');
});
after(() => tela.parar());

/** @returns {Promise<string>} o código chamado no Guichê 1 */
async function chamarUmaSenha() {
  const [guiche] = (await tela.servidor.pedir('GET', '/api/locais', { token })).corpo;
  const [normal] = (await tela.servidor.pedir('GET', '/api/tipos-de-senha', { token })).corpo;
  await tela.servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao', tipo_id: normal.id } });
  return (await tela.servidor.pedir('POST', '/api/senhas/proxima', { token, corpo: { local_id: guiche.id } })).corpo.codigo;
}

test('aviso de texto cadastrado no painel aparece na lista com a miniatura', async () => {
  const { pagina } = tela;
  await pagina.locator('#secao-avisos', { hasText: 'Nenhum aviso ainda' }).waitFor();
  await pagina.click('[data-aviso="novo"][data-tipo="texto"]');
  await pagina.fill('#modal-corpo [name=titulo]', 'Campanha de vacinação');
  await pagina.fill('#modal-corpo [name=mensagem]', 'De 1º a 30 de abril.');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  await pagina.locator('.cartao-aviso .previa-texto strong:text-is("Campanha de vacinação")').waitFor();
  assert.match(await pagina.textContent('.cartao-aviso') ?? '', /Sempre · 10 s · Todas as TVs/);
});

test('aviso de imagem: a imagem sobe ao ser escolhida e aparece na prévia', async () => {
  const { pagina } = tela;
  await pagina.click('[data-aviso="novo"][data-tipo="imagem"]');
  await pagina.setInputFiles('#arquivo-do-aviso', { name: 'cartaz.png', mimeType: 'image/png', buffer: PNG });
  await pagina.locator('#previa-da-imagem img[src^="/midia-da-tv/"]').waitFor();
  await pagina.fill('#modal-corpo [name=titulo]', 'Cartaz');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  await pagina.locator('.cartao-aviso .previa-do-aviso img[src^="/midia-da-tv/"]').waitFor();
  assert.equal(await pagina.locator('.cartao-aviso').count(), 2);
});

test('na TV: o aviso aparece depois de 20 s sem chamada; uma chamada o tira na hora e ele volta depois', async () => {
  tv = await tela.contexto.newPage();
  await tv.clock.install();
  await tv.goto(`${tela.servidor.base}/tv/?som=off`);
  await tv.waitForSelector('#aviso.oculto', { state: 'attached' });
  await tv.clock.fastForward(21_000);
  await tv.waitForSelector('#aviso:not(.oculto) .aviso-titulo:text-is("Campanha de vacinação")');
  assert.equal(await tv.getAttribute('.palco', 'class'), 'palco com-aviso');

  const codigo = await chamarUmaSenha();
  await tv.waitForSelector('#aviso.oculto', { state: 'attached' });
  await tv.waitForSelector(`#atual .codigo:text-is("${codigo}")`);
  // a chamada fica sozinha na tela por 20 s; depois, o revezamento recomeça pelo primeiro aviso
  await tv.clock.fastForward(21_000);
  await tv.waitForSelector('#aviso:not(.oculto) .aviso-titulo');
  assert.ok(await tv.locator(`#historico .h-codigo:text-is("${codigo}")`).count() === 1, 'com o aviso na tela, a última chamada vai para a lista lateral');
  await tv.clock.fastForward(10_000);
  await tv.waitForSelector('#aviso:not(.oculto) img.aviso-imagem[src^="/midia-da-tv/"]');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('aviso com palavras enormes e sem espaço não vaza para fora da área dele', async () => {
  const enorme = 'a'.repeat(60);
  const { corpo: aviso } = await tela.servidor.pedir('POST', '/api/avisos-da-tv', { token, corpo: { tipo: 'texto', titulo: enorme, mensagem: 'b'.repeat(200) } });
  for (let vez = 0; vez < 2; vez += 1) await tela.servidor.pedir('POST', `/api/avisos-da-tv/${aviso.id}/mover`, { token, corpo: { direcao: 'cima' } });
  const pagina = await tela.contexto.newPage();
  await pagina.clock.install();
  await pagina.setViewportSize({ width: 1280, height: 720 });
  await pagina.goto(`${tela.servidor.base}/tv/?som=off`);
  await pagina.clock.fastForward(21_000);
  await pagina.waitForSelector(`#aviso:not(.oculto) .aviso-titulo:text-is("${enorme}")`);
  const vazamento = await pagina.evaluate(() => {
    const area = /** @type {HTMLElement} */ (document.querySelector('#aviso')).getBoundingClientRect();
    // mede o texto em si (não a caixa do parágrafo, que fica no lugar mesmo quando o texto transborda)
    return [...document.querySelectorAll('#aviso .aviso-titulo, #aviso .aviso-mensagem')].map((texto) => {
      const trecho = document.createRange();
      trecho.selectNodeContents(texto);
      return { caixa: trecho.getBoundingClientRect(), largo: texto.scrollWidth > texto.clientWidth + 1 };
    }).filter(({ caixa, largo }) => largo || caixa.right > area.right + 1 || caixa.left < area.left - 1).length;
  });
  assert.equal(vazamento, 0);
  await pagina.close();
});

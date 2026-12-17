const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
  await pagina.locator('#secao-avisos', { hasText: 'Nenhum aviso nesta lista' }).waitFor();
  await pagina.click('[data-aviso="novo"][data-tipo="texto"]');
  await pagina.fill('#modal-corpo [name=titulo]', 'Campanha de vacinação');
  await pagina.fill('#modal-corpo [name=mensagem]', 'De 1º a 30 de abril.');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  await pagina.locator('.item-da-reproducao .previa-texto strong:text-is("Campanha de vacinação")').waitFor();
  const linha = await pagina.textContent('.item-da-reproducao') ?? '';
  assert.match(linha, /Texto · 10 s · Todos os dias, o dia todo/);
  assert.match(linha, /Todas as TVs/);
  assert.match(linha, /No ar hoje/);
});

test('aviso de imagem: a imagem sobe ao ser escolhida e aparece na prévia', async () => {
  const { pagina } = tela;
  await pagina.click('[data-aviso="novo"][data-tipo="imagem"]');
  await pagina.setInputFiles('#arquivo-do-aviso', { name: 'cartaz.png', mimeType: 'image/png', buffer: PNG });
  await pagina.locator('#previa-da-midia img[src^="/midia-da-tv/"]').waitFor();
  await pagina.fill('#modal-corpo [name=titulo]', 'Cartaz');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  await pagina.locator('.item-da-reproducao .previa-do-aviso img[src^="/midia-da-tv/"]').waitFor();
  assert.equal(await pagina.locator('.item-da-reproducao').count(), 2);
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

test('aviso de vídeo: o painel lê a duração do arquivo, a prévia toca sem som e a TV mostra o vídeo sem som', async () => {
  const { pagina } = tela;
  // um WebM de 2 s gravado por navegador (test/navegador/apoio): como os de celular, pode vir sem a duração
  const webm = fs.readFileSync(path.join(__dirname, 'apoio', 'video-de-teste.webm'));
  await pagina.click('[data-aviso="novo"][data-tipo="video"]');
  await pagina.setInputFiles('#arquivo-do-aviso', { name: 'campanha.webm', mimeType: 'video/webm', buffer: webm });
  await pagina.locator('#previa-da-midia video[src^="/midia-da-tv/"]').waitFor();
  assert.match(await pagina.textContent('#duracao-do-video') ?? '', /Duração do vídeo: [23] s/);
  await pagina.fill('#modal-corpo [name=titulo]', 'Vídeo da campanha');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  const item = pagina.locator('.item-da-reproducao', { hasText: 'Vídeo da campanha' });
  await item.waitFor();
  assert.match(await item.textContent() ?? '', /Vídeo · 5 s/, 'menos de 5 s: fica o mínimo de 5 s na TV');
  await item.locator('[data-aviso="previa"]').click();
  assert.equal(await pagina.$eval('.previa-na-tv video', (video) => /** @type {HTMLVideoElement} */ (video).muted), true);
  await pagina.click('#modal-ok');
});

test('programação: dia da semana de amanhã fica "Não passa hoje"; filtro por TV e ordem por arrastar', async () => {
  const { pagina } = tela;
  const amanha = new Date(Date.now() + 86_400_000).getDay();
  await pagina.click('[data-aviso="novo"][data-tipo="texto"]');
  await pagina.fill('#modal-corpo [name=titulo]', 'Só amanhã');
  for (let dia = 0; dia < 7; dia += 1) if (dia !== amanha) await pagina.uncheck(`#modal-corpo [name=dia_${dia}]`);
  await pagina.check('#modal-corpo [name=quando][value=horarios]');
  await pagina.fill('#modal-corpo [name=horario_0_inicio]', '08:00');
  await pagina.fill('#modal-corpo [name=horario_0_fim]', '12:00');
  await pagina.selectOption('#modal-corpo [name=frequencia]', '2');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Aviso salvo');
  const item = pagina.locator('.item-da-reproducao', { hasText: 'Só amanhã' });
  await item.waitFor();
  assert.match(await item.textContent() ?? '', /8h–12h · 2× por rodada/);
  assert.match(await item.textContent() ?? '', /Não passa hoje/);
  // arrasta o último para o topo: a ordem nova vale no servidor
  const ultimo = pagina.locator('.item-da-reproducao').last();
  const titulo = await ultimo.locator('.dados-do-aviso strong').textContent();
  await ultimo.locator('.alca-de-arrastar').dragTo(pagina.locator('.item-da-reproducao').first(), { targetPosition: { x: 10, y: 2 } });
  await pagina.waitForFunction((esperado) => document.querySelector('.item-da-reproducao .dados-do-aviso strong')?.textContent === esperado, titulo);
  const { corpo: avisos } = await tela.servidor.pedir('GET', '/api/avisos-da-tv', { token });
  assert.equal(avisos[0].titulo, titulo);
});

test('intervalo depois da chamada: escolhido no painel, a TV recebe', async () => {
  const { pagina } = tela;
  await pagina.selectOption('#avisos-intervalo', '45');
  await tela.esperarAviso('Intervalo salvo');
  assert.equal((await tela.servidor.pedir('GET', '/api/config')).corpo.tv_intervalo_avisos, 45);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('na TV: o vídeo entra na rodada, sem som; o aviso de amanhã não aparece hoje', async () => {
  const pagina = await tela.contexto.newPage();
  await pagina.clock.install();
  await pagina.goto(`${tela.servidor.base}/tv/?som=off`);
  await pagina.waitForSelector('#aviso.oculto', { state: 'attached' });
  // o intervalo agora é de 45 s; depois, a rodada passa por todos os avisos de hoje
  await pagina.clock.fastForward(46_000);
  /** @type {string[]} */
  const vistos = [];
  for (let passo = 0; passo < 30; passo += 1) {
    vistos.push(await pagina.evaluate(() => (document.querySelector('#aviso video') ? 'video' : document.querySelector('#aviso .aviso-titulo')?.textContent ?? '')));
    if (vistos.at(-1) === 'video') break;
    await pagina.clock.fastForward(5_000);
  }
  assert.ok(vistos.includes('video'), `o vídeo não entrou na rodada: ${vistos.join(' | ')}`);
  assert.equal(await pagina.$eval('#aviso video', (video) => /** @type {HTMLVideoElement} */ (video).muted), true);
  assert.ok(!vistos.includes('Só amanhã'));
  await pagina.close();
  assert.deepEqual(tela.errosDaPagina, []);
});

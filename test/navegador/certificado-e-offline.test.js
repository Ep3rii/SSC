const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4261);
before(() => tela.iniciar());
after(() => tela.parar());

test('página do certificado: impressão digital, passo a passo por sistema e endereços seguros', async () => {
  const { pagina, servidor } = tela;
  const { impressao_digital: impressao, porta } = (await servidor.pedir('GET', '/api/https')).corpo;
  await tela.abrirTela('/certificado/');
  // a impressão digital tem <wbr> entre os pares (quebra de linha no celular): compara o texto inteiro
  await pagina.waitForFunction((esperada) => document.getElementById('impressao')?.textContent === esperada, impressao);
  assert.equal(await pagina.locator('#indisponivel.oculto').count(), 1);
  assert.equal(await pagina.locator('[role=tab][aria-selected="true"]').count(), 1);
  await pagina.click('[role=tab][data-aba="android"]');
  assert.equal(await pagina.getAttribute('[role=tab][data-aba="android"]', 'aria-selected'), 'true');
  assert.equal(await pagina.locator('[data-painel="android"]:not(.oculto)').count(), 1);
  assert.equal(await pagina.locator('[data-painel]:not(.oculto)').count(), 1);
  const enderecos = await pagina.locator('#enderecos a').allTextContents();
  assert.deepEqual(enderecos, ['painel', 'tv', 'totem'].map((tela) => `https://127.0.0.1:${porta}/${tela}/`));
  assert.deepEqual(tela.errosDaPagina, []);
});

test('app instalado: sem servidor, abre a tela guardada ou o aviso de sem conexão, e volta sozinho', async () => {
  const { pagina, contexto } = tela;
  await tela.abrirTela('/painel/');
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  await pagina.reload();
  await pagina.waitForFunction(async () => (await caches.keys()).some((nome) => nome.startsWith('ssc-app-')));
  const guardados = await pagina.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((nome) => nome.startsWith('ssc-app-')));
    return (await cache.keys()).map(({ url }) => new URL(url).pathname);
  });
  assert.ok(guardados.includes('/offline.html') && guardados.includes('/painel/'), guardados.join(', '));
  assert.equal(guardados.some((caminho) => caminho.startsWith('/api/')), false);
  await contexto.setOffline(true);
  await tela.abrirTela('/painel/');
  assert.equal(await pagina.title(), 'SSC - Painel');
  await tela.abrirTela('/totem/');
  await pagina.waitForSelector('h1:text-is("Sem conexão com o servidor do SSC")');
  await contexto.setOffline(false);
  await pagina.waitForSelector('#escolha', { timeout: 15_000 });
});

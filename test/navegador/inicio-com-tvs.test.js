const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4395);
let token = '';

before(async () => {
  await tela.iniciar();
  token = await tela.servidor.entrarComoAdmin();
});
after(() => tela.parar());

test('página inicial: sem TVs cadastradas, só o cartão da TV; com TVs, a lista com o link e os locais de cada uma', async () => {
  const { pagina, servidor } = tela;
  await pagina.goto(`${servidor.base}/`);
  await pagina.waitForSelector('#tvs-cadastradas.oculto', { state: 'attached' });
  await servidor.cadastrarLocaisDeExemplo(token);
  const locais = (await servidor.pedir('GET', '/api/locais', { token })).corpo;
  const guiches = locais.filter(({ tipo }) => tipo === 'guiche');
  await servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'TV da recepção', locais: guiches.map(({ id }) => id) } });
  await servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'TV do corredor' } });
  await servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'TV desligada', ativa: false } });
  await pagina.reload();
  await pagina.waitForSelector('#tvs-cadastradas:not(.oculto)');
  assert.equal(await pagina.getAttribute('#tvs-cadastradas a:has-text("TV da recepção")', 'href'), '/tv/?tela=tv-da-recepcao');
  assert.equal(await pagina.locator('#tvs-cadastradas a:has-text("TV desligada")').count(), 0);
  assert.equal(await pagina.textContent('#tvs-cadastradas a:has-text("TV da recepção") span'), 'Guichê 1, Guichê 2');
  assert.equal(await pagina.textContent('#tvs-cadastradas a:has-text("TV do corredor") span'), 'Todos os guichês e consultórios');
  // o cartão "TV de chamadas" já abre a TV com todas as chamadas: a lista não repete esse link
  assert.equal(await pagina.locator('#tvs-cadastradas a').count(), 2);
  assert.deepEqual(tela.errosDaPagina, []);
});

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4477);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('trocar de tela: a área fica ocupada enquanto carrega e, se falhar, mostra o erro no lugar com "Tentar de novo"', async () => {
  const { pagina } = painel;
  let liberar = () => {};
  const segurando = new Promise((resolve) => { liberar = resolve; });
  await pagina.route('**/api/usuarios', async (rota) => {
    await segurando;
    await rota.abort('internetdisconnected');
  });
  await pagina.click('#menu button[aria-label="Usuários"]');
  await pagina.waitForSelector('#conteudo[aria-busy="true"]');
  liberar();
  await pagina.waitForSelector('#conteudo .falha-da-tela h1:text-is("Usuários")');
  assert.equal(await pagina.getAttribute('#conteudo', 'aria-busy'), 'false');
  assert.match(await pagina.textContent('#conteudo .falha-da-tela') ?? '', /Não foi possível abrir esta tela/);
  await pagina.unroute('**/api/usuarios');
  await pagina.click('#conteudo .falha-da-tela button:has-text("Tentar de novo")');
  await pagina.waitForSelector('#conteudo table');
  assert.equal(await pagina.locator('#conteudo .falha-da-tela').count(), 0);
  assert.deepEqual(painel.errosDaPagina.filter((erro) => !/ERR_INTERNET_DISCONNECTED/.test(erro)), []);
});

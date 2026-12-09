const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4281);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin({ comLocaisDeExemplo: false });
});
after(() => painel.parar());

test('instalação nova: cada tela vazia diz o que falta e leva ao cadastro certo', async () => {
  const { pagina } = painel;
  await pagina.waitForSelector('.estado-vazio:has-text("Nenhum guichê ou consultório cadastrado")');
  await pagina.click('.estado-vazio button:has-text("Cadastrar guichês e consultórios")');
  await pagina.waitForSelector('#conteudo h1:text-is("Guichês e consultórios")');
  await painel.irPara('Emitir senha');
  await pagina.waitForSelector('.estado-vazio:has-text("Nenhum consultório cadastrado")');
  assert.equal(await pagina.locator('#form-emitir').count(), 0);
  await painel.irPara('Agenda');
  await pagina.click('.estado-vazio button:has-text("Cadastrar profissionais")');
  await pagina.waitForSelector('#conteudo h1:text-is("Profissionais")');
  await pagina.click('.estado-vazio button:has-text("+ Novo profissional")');
  await pagina.waitForSelector('#modal [name=nome]');
  assert.deepEqual(painel.errosDaPagina, []);
});

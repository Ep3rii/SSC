const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4454);
before(() => tela.iniciar());
after(() => tela.parar());

test('toque duplo em "Concluir": o segundo toque não cai na opção que aparece embaixo e não emite outra senha', async () => {
  const { pagina, servidor } = tela;
  await pagina.setViewportSize({ width: 1080, height: 1920 });
  await pagina.addInitScript(() => { window.print = () => {}; });
  await tela.abrirTela('/totem/');
  await pagina.click('.opcao >> nth=0');
  await pagina.waitForSelector('#resultado:not(.oculto) #senha-codigo');
  // o totem aceita uma senha a cada 1,5 s por aparelho: espera passar, como um paciente que lê a senha
  await pagina.waitForTimeout(1600);
  const caixa = await pagina.locator('#voltar').boundingBox();
  assert.ok(caixa);
  await pagina.mouse.dblclick(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  await pagina.waitForSelector('#escolha:not(.oculto)');
  await pagina.waitForTimeout(800);
  const token = await servidor.entrarComoAdmin();
  const emitidas = (await servidor.pedir('GET', '/api/senhas', { token })).corpo.map((senha) => senha.codigo);
  assert.equal(emitidas.length, 1, `senhas emitidas: ${emitidas.join(', ')}`);
  assert.equal(await pagina.isVisible('#escolha'), true);
});

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const tela = new PainelNoNavegador(4271);
/** @type {import('playwright-core').Page} */
let totem;
/** @type {import('playwright-core').Page} */
let tv;

/** @param {import('playwright-core').Page} pagina @returns {Promise<string>} */
const corPrincipal = (pagina) => pagina.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--marinho').trim().toUpperCase());

before(async () => {
  await tela.iniciar();
  await tela.contexto.addInitScript(() => { window.print = () => {}; });
  await tela.entrarComoAdmin();
  totem = await tela.contexto.newPage();
  await totem.goto(`${tela.servidor.base}/totem/`);
  tv = await tela.contexto.newPage();
  await tv.goto(`${tela.servidor.base}/tv/?som=off`);
});
after(() => tela.parar());

test('tipo de senha cadastrado no painel vira botão no totem, com a própria letra', async () => {
  const { pagina } = tela;
  await tela.irPara('Tipos de senha');
  await pagina.waitForSelector('.tabela td:has-text("Atendimento Normal")');
  await pagina.click('[data-acao="editarTipoDeSenha"]:has-text("Novo tipo")');
  await pagina.fill('#modal [name=nome]', 'Exames');
  await pagina.fill('#modal [name=descricao]', 'Coleta e resultados');
  await pagina.fill('#modal [name=letra]', 'e');
  await tela.escolher('Cor', 'Roxo');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td:has-text("E001")');
  // o totem recebe o aviso e redesenha os botões sozinho
  await totem.waitForSelector('.opcao[data-letra="E"]:has-text("Coleta e resultados")');
  assert.equal(await totem.locator('.opcao').count(), 3);
  // cada tipo com a sua cor: Exames em roxo, diferente do azul do Atendimento Normal
  const fundo = (seletor) => totem.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, seletor);
  assert.equal(await fundo('.opcao[data-letra="E"]'), 'rgb(107, 63, 160)');
  assert.notEqual(await fundo('.opcao[data-letra="N"]'), await fundo('.opcao[data-letra="E"]'));
  await totem.click('.opcao[data-letra="E"]');
  await totem.waitForSelector('#senha-codigo:text-is("E001")');
  assert.equal(await totem.textContent('#senha-tipo'), 'Exames');
  assert.equal(await totem.textContent('#impressao .i-tipo'), 'Exames');
});

test('paleta escolhida nas configurações muda as cores do painel, da TV e do totem na hora', async () => {
  const { pagina } = tela;
  assert.equal(await corPrincipal(tv), '#0B2A4A');
  await tela.irPara('Configurações');
  await pagina.click('.opcao-paleta:has-text("Vinho")');
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas.');
  for (const aberta of [pagina, tv, totem]) await aberta.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--marinho').trim().toUpperCase() === '#4A0B1F');
});

test('cor personalizada clara demais é ajustada e o painel avisa', async () => {
  const { pagina } = tela;
  await pagina.click('.opcao-paleta:has-text("Personalizada")');
  await pagina.locator('#form-config [name=cor_destaque]').fill('#ffe066');
  await pagina.click('#form-config button[type=submit]');
  await pagina.waitForSelector('.aviso-tema:has-text("Cor de destaque escurecida")');
});

test('logo da clínica substitui o do SSC, que fica só na assinatura discreta', async () => {
  const { pagina } = tela;
  await pagina.setInputFiles('#arquivo-logo', { name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await tela.esperarAviso('Logo enviado');
  await pagina.waitForSelector('#logo-atual img[src^="/marca/logo-da-clinica"]');
  await tv.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica"]');
  assert.ok(await tv.isVisible('.rodape .assinatura-ssc'));
  // o logo da clínica já identifica a clínica: o nome escrito ao lado sai da TV e do totem
  assert.equal(await tv.isVisible('#nome-clinica'), false);
  await totem.waitForSelector('#nome-clinica', { state: 'hidden' });
  await totem.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica"]');
  assert.match(await totem.getAttribute('.impressao .i-logo', 'src'), /^\/marca\/logo-da-clinica/);
  // no menu recolhido, um logo largo ficaria ilegível: entra o selo com as iniciais da clínica
  assert.equal(await pagina.textContent('.marca .simbolo-da-clinica'), 'C');
  assert.ok(await pagina.isVisible('.marca .simbolo-da-clinica'));
  assert.ok(await pagina.isVisible('.cores-personalizadas'));
  await pagina.click('.opcao-paleta:has-text("Grafite")');
  assert.equal(await pagina.isVisible('.cores-personalizadas'), false);
  await pagina.click('#remover-logo');
  await pagina.waitForSelector('#remover-logo', { state: 'hidden' });
  await tv.waitForSelector('.topo .logo[src="/shared/marca/ssc-logo-horizontal-cor.svg"]');
  assert.equal(await tv.isVisible('.rodape .assinatura-ssc'), false);
  assert.ok(await tv.isVisible('#nome-clinica'));
  // sem logo, nada de selo com iniciais (nem no menu, nem na barra do topo das telas estreitas)
  await pagina.waitForFunction(() => !document.documentElement.classList.contains('com-logo-da-clinica'));
  assert.equal(await pagina.isVisible('.marca .simbolo-da-clinica'), false);
  await pagina.setViewportSize({ width: 800, height: 1000 });
  assert.equal(await pagina.isVisible('.topo-marca .simbolo-da-clinica'), false);
  assert.ok(await pagina.isVisible('.topo-marca .simbolo'));
  await pagina.setViewportSize({ width: 1366, height: 768 });
  assert.deepEqual(tela.errosDaPagina, []);
});

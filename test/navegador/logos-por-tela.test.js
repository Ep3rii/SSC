const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

/** Dois PNGs válidos diferentes: o logo geral (1×1) e o da TV (2×1). */
const PNG_GERAL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PNG_DA_TV = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8AAQv8BD/kD/YURmXYAAAAASUVORK5CYII=', 'base64');

const tela = new PainelNoNavegador(4351);
/** @type {import('playwright-core').Page} */
let tv;
/** @type {import('playwright-core').Page} */
let totem;

before(async () => {
  await tela.iniciar();
  await tela.contexto.addInitScript(() => { window.print = () => {}; });
  await tela.entrarComoAdmin();
  tv = await tela.contexto.newPage();
  await tv.goto(`${tela.servidor.base}/tv/?som=off`);
  totem = await tela.contexto.newPage();
  await totem.goto(`${tela.servidor.base}/totem/`);
  await tela.irPara('Configurações');
});
after(() => tela.parar());

test('logo próprio da TV: a TV usa o dela, o totem e o painel continuam com o geral', async () => {
  const { pagina } = tela;
  await pagina.setInputFiles('#arquivo-logo', { name: 'geral.png', mimeType: 'image/png', buffer: PNG_GERAL });
  await tela.esperarAviso('Logo enviado');
  const celulaDaTv = pagina.locator('.logo-da-tela[data-tela="tv"]');
  assert.match(await celulaDaTv.textContent() ?? '', /Usa o logo geral/);
  await pagina.setInputFiles('.logo-da-tela[data-tela="tv"] input[type=file]', { name: 'tv.png', mimeType: 'image/png', buffer: PNG_DA_TV });
  await celulaDaTv.locator('button:has-text("Usar o geral")').waitFor();
  await tv.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica/tv"]');
  await totem.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica?v="]');
  assert.match(await pagina.getAttribute('.marca .simbolo', 'src') ?? '', /^\/marca\/logo-da-clinica\?v=/);
  // a senha impressa do totem segue o logo de impressão (sem um próprio, o geral)
  assert.match(await totem.getAttribute('.impressao .i-logo', 'src') ?? '', /^\/marca\/logo-da-clinica\?v=/);
});

test('"Usar o geral" tira o logo próprio, e a TV volta ao geral', async () => {
  const { pagina } = tela;
  await pagina.click('.logo-da-tela[data-tela="tv"] button:has-text("Usar o geral")');
  await tv.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica?v="]');
  await pagina.locator('.logo-da-tela[data-tela="tv"]', { hasText: 'Usa o logo geral' }).waitFor();
  assert.deepEqual(tela.errosDaPagina, []);
});

test('nome por tela: a TV e a senha impressa mostram o nome próprio; o painel e o totem, o geral', async () => {
  const { pagina } = tela;
  await pagina.fill('#form-config [name=nome_clinica]', 'Clínica Vida Plena');
  await pagina.fill('#form-config [name=nome_tv]', 'Clínica Vida - Recepção');
  await pagina.fill('#form-config [name=nome_impressao]', 'Clínica Vida Plena Ltda.');
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas');
  await pagina.waitForSelector('#form-config [name=nome_totem][placeholder="Clínica Vida Plena"]');
  await tv.waitForSelector('#nome-clinica:text-is("Clínica Vida - Recepção")');
  await totem.waitForSelector('#nome-clinica:text-is("Clínica Vida Plena")');
  // o papel da senha é montado na emissão
  await tela.servidor.cadastrarLocaisDeExemplo(await tela.servidor.entrarComoAdmin());
  await totem.click('.opcao');
  await totem.waitForSelector('#impressao .i-clinica:text-is("Clínica Vida Plena Ltda.")', { state: 'attached' });
  assert.equal(await pagina.textContent('#app-clinica'), 'Clínica Vida Plena');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('"Sem nome" na TV: o nome e o traço ao lado do logo somem só na TV', async () => {
  const { pagina } = tela;
  await pagina.check('#form-config [name=sem_nome_tv]');
  assert.ok(await pagina.isDisabled('#form-config [name=nome_tv]'), 'o campo do nome fica desativado');
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas');
  await tv.waitForFunction(() => document.getElementById('nome-clinica')?.textContent === '');
  assert.equal(await tv.isVisible('.topo .divisor'), false);
  assert.ok(await totem.isVisible('#nome-clinica'));
  await pagina.waitForSelector('#form-config [name=sem_nome_tv]:checked');
  assert.deepEqual(tela.errosDaPagina, []);
});

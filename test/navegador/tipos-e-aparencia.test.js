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
  await pagina.waitForSelector('.aviso-tema:has-text("Cor secundária")');
  // as três cores da personalizada: primária, secundária e terciária
  assert.equal(await pagina.locator('.cores-personalizadas input[type=color]').count(), 3);
});

test('logo da clínica substitui o do SSC, que fica só na assinatura discreta', async () => {
  const { pagina } = tela;
  await pagina.setInputFiles('#arquivo-logo', { name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await tela.esperarAviso('Logo enviado');
  await pagina.waitForSelector('#logo-atual img[src^="/marca/logo-da-clinica"]');
  await tv.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica"]');
  assert.ok(await tv.isVisible('.rodape .assinatura-ssc'));
  // o nome da clínica continua ao lado do logo na TV e no totem
  assert.ok(await tv.isVisible('#nome-clinica'));
  await totem.waitForSelector('.topo .logo[src^="/marca/logo-da-clinica"]');
  assert.ok(await totem.isVisible('#nome-clinica'));
  assert.match(await totem.getAttribute('.impressao .i-logo', 'src'), /^\/marca\/logo-da-clinica/);
  // login: logo quadrado ou alto fica limitado (antes ocupava a largura toda, 16rem de altura)
  const login = await tela.contexto.newPage();
  await login.goto(`${tela.servidor.base}/painel/`);
  await login.waitForSelector('#tela-login .logo-login[src^="/marca/logo-da-clinica"]');
  const { altura, limite } = await login.evaluate(() => ({
    altura: /** @type {HTMLElement} */ (document.querySelector('#tela-login .logo-login')).getBoundingClientRect().height,
    limite: 7 * parseFloat(getComputedStyle(document.documentElement).fontSize),
  }));
  assert.ok(altura <= limite + 1, `logo do login com ${altura} px de altura (máximo ${limite})`);
  await login.close();
  // página inicial: logo e nome da clínica no topo, o SSC só na assinatura do rodapé, ícones na paleta
  const inicio = await tela.contexto.newPage();
  await inicio.goto(`${tela.servidor.base}/`);
  await inicio.waitForSelector('.faixa img[src^="/marca/logo-da-clinica"]');
  assert.equal((await inicio.textContent('#nome-clinica'))?.trim(), (await tv.textContent('#nome-clinica'))?.trim());
  assert.ok(await inicio.isVisible('.assinatura-ssc'));
  assert.equal(await inicio.locator('img[src*="ssc-icone"]').count(), 0);
  assert.equal(await corPrincipal(inicio), await corPrincipal(tv));
  await inicio.close();
  // o menu do painel mostra o logo da clínica no lugar do símbolo do SSC
  await pagina.waitForSelector('.marca .simbolo[src^="/marca/logo-da-clinica"]');
  assert.ok(await pagina.isVisible('.marca .simbolo'));
  assert.ok(await pagina.isVisible('.cores-personalizadas'));
  await pagina.click('.opcao-paleta:has-text("Grafite")');
  assert.equal(await pagina.isVisible('.cores-personalizadas'), false);
  await pagina.click('#remover-logo');
  await pagina.waitForSelector('#remover-logo', { state: 'hidden' });
  await tv.waitForSelector('.topo .logo[src="/shared/marca/ssc-logo-horizontal-cor.svg"]');
  assert.equal(await tv.isVisible('.rodape .assinatura-ssc'), false);
  assert.ok(await tv.isVisible('#nome-clinica'));
  // sem logo, o símbolo do SSC volta ao menu e à barra do topo das telas estreitas
  await pagina.waitForSelector('.marca .simbolo[src="/shared/marca/ssc-simbolo-cor.svg"]');
  await pagina.setViewportSize({ width: 800, height: 1000 });
  assert.equal(await pagina.getAttribute('.topo-marca .simbolo', 'src'), '/shared/marca/ssc-simbolo-cor.svg');
  assert.ok(await pagina.isVisible('.topo-marca .simbolo'));
  await pagina.setViewportSize({ width: 1366, height: 768 });
  // a paleta escolhida acima ainda não foi salva: o rodapé avisa, e sair da tela perguntaria antes
  assert.equal(await pagina.isVisible('#config-pendente'), true);
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('prefixo de 2 letras: o campo aceita, a tabela mostra EI001 e o totem emite a senha', async () => {
  const { pagina } = tela;
  await tela.irPara('Tipos de senha');
  await pagina.click('[data-acao="editarTipoDeSenha"]:has-text("Novo tipo")');
  await pagina.fill('#modal [name=nome]', 'Exames de imagem');
  await pagina.fill('#modal [name=letra]', 'eix');
  assert.equal(await pagina.inputValue('#modal [name=letra]'), 'ei', 'o campo para em 2 letras');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td:has-text("EI001")');
  await totem.waitForSelector('.opcao[data-letra="EI"]');
  // o totem aceita uma senha a cada 1,5 s por aparelho
  await totem.waitForTimeout(1600);
  // totem estreito: o código de 5 caracteres diminui até caber, sem sair da tela
  await totem.setViewportSize({ width: 480, height: 900 });
  await totem.click('.opcao[data-letra="EI"]');
  await totem.waitForSelector('#senha-codigo:text-is("EI001")');
  const cabe = await totem.$eval('#senha-codigo', (codigo) => codigo.scrollWidth <= codigo.clientWidth + 1);
  assert.ok(cabe, 'o código da senha transborda a largura do totem');
  assert.deepEqual(tela.errosDaPagina, []);
});

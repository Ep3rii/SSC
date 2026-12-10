const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const TELAS_DO_PAINEL = [
  'Atendimento', 'Agenda', 'Emitir senha', 'Senhas do dia', 'Relatórios', 'Profissionais',
  'Guichês e consultórios', 'Tipos de senha', 'Usuários', 'Configurações', 'Auditoria',
];
const painel = new PainelNoNavegador(4291);

/** @returns {Promise<number>} largura do conteúdo da página, em px */
const larguraDaPagina = () => painel.pagina.evaluate(() => document.documentElement.scrollWidth);

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('nenhuma tela do painel fica mais larga que a tela em tablet (800 px) e celular (390 px)', async () => {
  const { pagina } = painel;
  for (const largura of [800, 390]) {
    await pagina.setViewportSize({ width: largura, height: 900 });
    for (const tela of TELAS_DO_PAINEL) {
      await pagina.click('#btn-menu');
      await pagina.locator(`#menu button[aria-label="${tela}"]`).click();
      await pagina.waitForSelector(`#conteudo h1:text-is("${tela}")`);
      assert.ok(await larguraDaPagina() <= largura, `${tela} em ${largura} px tem ${await larguraDaPagina()} px`);
    }
  }
  assert.deepEqual(painel.errosDaPagina, []);
});

test('páginas públicas no celular cabem na tela', async () => {
  await painel.pagina.setViewportSize({ width: 390, height: 844 });
  for (const caminho of ['/', '/certificado/', '/offline.html', '/totem/']) {
    await painel.abrirTela(caminho);
    await painel.pagina.waitForLoadState('networkidle');
    assert.ok(await larguraDaPagina() <= 390, `${caminho} tem ${await larguraDaPagina()} px`);
  }
});

test('botão principal: texto branco com contraste de pelo menos 4,5:1, no modo claro e no escuro', async () => {
  const { pagina } = painel;
  await pagina.setViewportSize({ width: 1280, height: 900 });
  for (const modo of ['light', 'dark']) {
    await pagina.emulateMedia({ colorScheme: modo });
    await painel.abrir('profissionais');
    await pagina.waitForSelector('#conteudo .btn:not(.secundario):not(.claro):not(.link)');
    const razao = await pagina.evaluate(() => {
      const botao = /** @type {HTMLElement} */ (document.querySelector('#conteudo .btn:not(.secundario):not(.claro):not(.link)'));
      const canal = (/** @type {string} */ cor) => (cor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const luz = (/** @type {number[]} */ rgb) => rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
        .reduce((soma, c, i) => soma + c * [0.2126, 0.7152, 0.0722][i], 0);
      const [fundo, texto] = [luz(canal(getComputedStyle(botao).backgroundColor)), luz(canal(getComputedStyle(botao).color))];
      return (Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05);
    });
    assert.ok(razao >= 4.5, `modo ${modo}: contraste ${razao.toFixed(2)}:1`);
  }
  await pagina.emulateMedia({ colorScheme: 'light' });
});

test('agenda no celular: o check-in ocupa a largura do cartão', async () => {
  const { pagina, servidor } = painel;
  const token = await servidor.entrarComoAdmin();
  const profissional = (await servidor.pedir('POST', '/api/profissionais', { token, corpo: { nome: 'Dra. Larga' } })).corpo;
  const hoje = await pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  await servidor.pedir('POST', '/api/agendamentos', { token, corpo: { paciente: 'Teste', profissional_id: profissional.id, data: hoje, hora: '23:59' } });
  await pagina.setViewportSize({ width: 390, height: 844 });
  await painel.abrir('agenda');
  const [checkin, acoes] = await Promise.all(['.dia-agenda [data-acao="checkin"]', '.dia-agenda .acoes'].map((seletor) => pagina.locator(seletor).first().boundingBox()));
  assert.ok(checkin && acoes && checkin.width >= acoes.width - 1, `check-in ${checkin?.width} de ${acoes?.width}`);
});

test('totem com 4 tipos: 2x2 no monitor deitado, botões da mesma altura, títulos inteiros e cores sem repetir', async () => {
  const { pagina, servidor } = painel;
  const token = await servidor.entrarComoAdmin();
  for (const [nome, letra] of [['Atendimento de retorno prolongado', 'R'], ['Teste 2', 'U']]) {
    await servidor.pedir('POST', '/api/tipos-de-senha', { token, corpo: { nome, letra } });
  }
  await pagina.setViewportSize({ width: 925, height: 920 });
  await painel.abrirTela('/totem/');
  await pagina.waitForSelector('.opcao[data-letra="U"]');
  const botoes = await pagina.locator('.opcao').evaluateAll((todos) => todos.map((botao) => {
    const caixa = botao.getBoundingClientRect();
    const titulo = /** @type {HTMLElement} */ (botao.querySelector('.titulo'));
    const cabe = titulo.scrollWidth <= botao.clientWidth;
    return { x: Math.round(caixa.x), altura: Math.round(caixa.height), cabe, cor: getComputedStyle(botao).backgroundColor };
  }));
  assert.equal(botoes.length, 4);
  assert.equal(new Set(botoes.map(({ x }) => x)).size, 2, 'duas colunas');
  assert.equal(new Set(botoes.map(({ altura }) => altura)).size, 1, `alturas ${botoes.map(({ altura }) => altura)}`);
  assert.ok(botoes.every(({ cabe }) => cabe), 'nenhum título passa da borda do botão');
  assert.equal(new Set(botoes.map(({ cor }) => cor)).size, 4, 'cada tipo com uma cor');
});

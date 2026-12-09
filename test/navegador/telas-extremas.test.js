const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

// Tamanhos de tela fora do comum: TV em pé, monitor ultralargo, totem em tablet barato, notebook baixo.
const tela = new PainelNoNavegador(4301);
let token = '';
const pedir = (metodo, caminho, corpo) => tela.servidor.pedir(metodo, caminho, { token, corpo });

/** @param {string} seletor @returns {Promise<DOMRect>} */
const caixa = (seletor) => tela.pagina.evaluate((alvo) => document.querySelector(alvo).getBoundingClientRect().toJSON(), seletor);
/** Onde o texto está de fato (um bloco pode ser estreito e o texto vazar dele). @param {string} seletor @returns {Promise<DOMRect>} */
const caixaDoTexto = (seletor) => tela.pagina.evaluate((alvo) => {
  const trecho = document.createRange();
  trecho.selectNodeContents(/** @type {Element} */ (document.querySelector(alvo)));
  return trecho.getBoundingClientRect().toJSON();
}, seletor);

before(async () => {
  await tela.iniciar();
  token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.cadastrarLocaisDeExemplo(token);
  const guiche = (await pedir('GET', '/api/locais')).corpo.find(({ tipo }) => tipo === 'guiche').id;
  for (const tipo of [1, 2, 1]) await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: tipo });
  for (let vez = 0; vez < 3; vez++) await pedir('POST', '/api/senhas/proxima', { local_id: guiche });
});
after(() => tela.parar());

test('TV em pé, comum e ultralarga: a senha e o histórico cabem inteiros na tela', async () => {
  const { pagina } = tela;
  for (const [largura, altura] of [[1080, 1920], [800, 480], [2560, 600], [1000, 1000]]) {
    await pagina.setViewportSize({ width: largura, height: altura });
    await tela.abrirTela('/tv/?som=auto');
    await pagina.waitForSelector('#atual .codigo');
    await pagina.waitForSelector('#destaque', { state: 'hidden', timeout: 15_000 });
    const codigo = await caixaDoTexto('#atual .codigo');
    const historico = await caixaDoTexto('#historico li');
    const tamanho = `${largura}x${altura}`;
    assert.ok(codigo.left >= 0 && codigo.right <= largura, `${tamanho}: senha de ${codigo.left} a ${codigo.right}`);
    assert.ok(historico.right <= largura && historico.bottom <= altura, `${tamanho}: histórico até ${historico.right}x${historico.bottom}`);
    assert.ok(await pagina.isVisible('#nome-clinica'), `${tamanho}: nome da clínica`);
  }
});

test('totem em tela pequena: nada passa por cima do cabeçalho e os botões rolam acima do rodapé', async () => {
  const { pagina } = tela;
  for (const [largura, altura] of [[480, 800], [320, 480]]) {
    await pagina.setViewportSize({ width: largura, height: altura });
    await tela.abrirTela('/totem/');
    await pagina.waitForSelector('.opcao[data-letra="P"]');
    const topo = await caixa('.topo');
    const boasVindas = await caixa('.boas-vindas');
    const conteudo = await caixa('#escolha');
    const rodape = await caixa('.rodape');
    assert.ok(boasVindas.top >= topo.bottom, `${largura}x${altura}: boas-vindas em ${boasVindas.top}, cabeçalho até ${topo.bottom}`);
    assert.ok(conteudo.bottom <= rodape.top + 1, `${largura}x${altura}: conteúdo até ${conteudo.bottom}, rodapé em ${rodape.top}`);
    // o último botão é alcançável rolando o conteúdo
    await pagina.locator('.opcao').last().scrollIntoViewIfNeeded();
    const ultimo = await pagina.locator('.opcao').last().boundingBox();
    assert.ok(ultimo && ultimo.y + ultimo.height <= rodape.top + 1, `${largura}x${altura}: último botão coberto pelo rodapé`);
  }
});

test('notebook e monitor de tela baixa: o menu do painel mostra todos os itens sem rolar', async () => {
  const { pagina } = tela;
  await pagina.setViewportSize({ width: 1366, height: 800 });
  await tela.entrarComoAdmin();
  for (const [largura, altura] of [[1366, 800], [1366, 768], [1280, 600]]) {
    await pagina.setViewportSize({ width: largura, height: altura });
    const menu = await pagina.evaluate(() => {
      const lista = /** @type {HTMLElement} */ (document.getElementById('menu'));
      return { rolagem: lista.scrollHeight, visivel: lista.clientHeight };
    });
    assert.ok(menu.rolagem <= menu.visivel + 1, `${largura}x${altura}: menu precisa de ${menu.rolagem} px, tem ${menu.visivel}`);
  }
  assert.deepEqual(tela.errosDaPagina, []);
});

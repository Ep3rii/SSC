const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4251);
/** O totem limita uma senha a cada 1,5 s por aparelho. */
const esperarLimiteDoTotem = () => new Promise((resolve) => { setTimeout(resolve, 1600); });

before(async () => {
  await tela.iniciar();
  // a impressão de verdade abriria a janela do sistema: só contamos os pedidos
  await tela.contexto.addInitScript(() => { window.impressoes = 0; window.print = () => { window.impressoes += 1; }; });
});
after(() => tela.parar());

test('senha normal: número, posição na fila, impressão e volta ao início', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/totem/');
  await pagina.waitForSelector('#rodape-titulo:text-is("Retire sua senha na saída abaixo")');
  await pagina.click('.opcao[data-prioridade="normal"]');
  await pagina.waitForSelector('#resultado:not(.oculto) #senha-codigo:text-is("N001")');
  assert.equal(await pagina.textContent('#senha-info'), 'Você é o próximo!');
  assert.equal(await pagina.textContent('#senha-tipo'), 'Atendimento Normal');
  await pagina.waitForFunction(() => window.impressoes === 1);
  assert.match(await pagina.textContent('#impressao .i-codigo'), /N001/);
  // o código na Lexend, como na TV: na tela do totem e na senha impressa pelo navegador
  const letras = await pagina.evaluate(async () => {
    await document.fonts.ready;
    const letra = (/** @type {string} */ seletor) => getComputedStyle(/** @type {Element} */ (document.querySelector(seletor))).fontFamily;
    return { tela: letra('#senha-codigo'), papel: letra('#impressao .i-codigo'), tipo: letra('#senha-tipo') };
  });
  assert.match(letras.tela, /^"?Lexend/);
  assert.match(letras.papel, /^"?Lexend/);
  assert.match(letras.tipo, /^"?Poppins/);
  assert.match(await pagina.textContent('#voltar'), /^Concluir \(\d+\)$/);
  await pagina.click('#voltar');
  await pagina.waitForSelector('#escolha:not(.oculto)');
  assert.equal(await pagina.textContent('#voltar'), 'Concluir');
});

test('preferencial passa à frente e informa quantos aguardam', async () => {
  const { pagina } = tela;
  await esperarLimiteDoTotem();
  await pagina.click('.opcao[data-prioridade="preferencial"]');
  await pagina.waitForSelector('#senha-codigo:text-is("P001")');
  assert.equal(await pagina.textContent('#senha-info'), 'Você é o próximo!');
  assert.equal(await pagina.getAttribute('#senha-tipo', 'class'), 'tipo preferencial');
  await pagina.click('#voltar');
  await esperarLimiteDoTotem();
  await pagina.click('.opcao[data-prioridade="normal"]');
  await pagina.waitForSelector('#senha-codigo:text-is("N002")');
  assert.equal(await pagina.textContent('#senha-info'), '2 pessoas à sua frente');
  await pagina.click('#voltar');
});

test('sem impressão: avisa para guardar o número e não imprime', async () => {
  const { pagina, servidor } = tela;
  const token = await servidor.entrarComoAdmin();
  await servidor.pedir('PUT', '/api/admin/config', { token, corpo: { totem_impressao: '0', totem_mensagem: 'Escolha abaixo' } });
  await tela.abrirTela('/totem/');
  await pagina.waitForSelector('#rodape-titulo:text-is("Guarde o número da sua senha")');
  await pagina.waitForSelector('#mensagem:text-is("Escolha abaixo")');
  await esperarLimiteDoTotem();
  await pagina.click('.opcao[data-prioridade="normal"]');
  await pagina.waitForSelector('#senha-codigo:text-is("N003")');
  await pagina.waitForTimeout(300);
  assert.equal(await pagina.evaluate(() => window.impressoes), 0);
  await pagina.click('#voltar');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('falha ao gerar a senha mostra o erro em tela cheia e libera os botões', async () => {
  const { pagina } = tela;
  await pagina.route('**/api/totem/senha', (rota) => rota.fulfill({ status: 503, contentType: 'application/json', body: '{"erro":"Servidor ocupado."}' }));
  // o teste anterior acabou de tocar em Concluir: as opções ignoram toques por 0,8 s (toque duplo)
  await pagina.waitForTimeout(900);
  await pagina.click('.opcao[data-prioridade="normal"]');
  await pagina.waitForSelector('#resultado.erro #senha-rotulo:text-is("NÃO FOI POSSÍVEL GERAR A SENHA")');
  assert.equal(await pagina.textContent('#senha-info'), 'Servidor ocupado.');
  await pagina.click('#voltar');
  await pagina.waitForSelector('#escolha:not(.oculto)');
  assert.equal(await pagina.locator('.opcao:disabled').count(), 0);
  assert.equal(await pagina.textContent('.opcao[data-prioridade="normal"] .descricao'), 'Consultas, retornos e informações');
  await pagina.unroute('**/api/totem/senha');
});

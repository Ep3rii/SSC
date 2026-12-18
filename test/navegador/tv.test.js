const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4241);
let token = '';
/** @type {{ guiche: number, consultorio: number }} */
const locais = { guiche: 0, consultorio: 0 };
const pedir = (metodo, caminho, corpo) => tela.servidor.pedir(metodo, caminho, { token, corpo });

before(async () => {
  await tela.iniciar();
  token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.cadastrarLocaisDeExemplo(token);
  const { corpo } = await pedir('GET', '/api/locais');
  locais.guiche = corpo.find(({ tipo }) => tipo === 'guiche').id;
  locais.consultorio = corpo.find(({ tipo }) => tipo === 'consultorio').id;
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Teste' });
});
after(() => tela.parar());

test('sem chamadas mostra a espera, o nome da clínica e o relógio', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/tv/?som=auto');
  await pagina.waitForSelector('#nome-clinica:text-is("Clínica Teste")');
  await pagina.waitForSelector('#atual.vazio:has-text("Aguardando chamadas")');
  assert.match(await pagina.textContent('#hora'), /^\d{2}:\d{2}$/);
  assert.match(await pagina.textContent('#data'), /^[a-zá]{3}, \d{2} [a-z]{3}$/);
  assert.equal(await pagina.locator('#ativar-som:not(.oculto)').count(), 0);
  assert.equal(await pagina.title(), 'Clínica Teste - TV');
  assert.equal(await pagina.isVisible('.ultimas'), false, 'sem chamadas, a coluna das últimas não ocupa a tela');
  assert.equal(await pagina.textContent('#atual.vazio .clinica-na-espera'), 'Clínica Teste');
});

test('chamada aparece em destaque e depois na tela, com o nome abreviado', async () => {
  const { pagina } = tela;
  await pedir('POST', '/api/senhas', { paciente: 'Maria da Silva Souza', consultorio_id: locais.consultorio });
  await pedir('POST', '/api/senhas/proxima', { local_id: locais.consultorio });
  await pagina.waitForSelector('#destaque:not(.oculto) .codigo:text-is("C001")');
  // a marca da clínica acompanha a tela cheia: o logo (o da clínica, quando houver) e o nome
  assert.equal(await pagina.isVisible('.marca-do-destaque img[data-logo-da-clinica]'), true);
  assert.equal(await pagina.textContent('.marca-do-destaque [data-nome-da-clinica]'), 'Clínica Teste');
  // a senha usa a Lexend (zero mais estreito que o O, 1 com pé e I com barras); o resto da TV segue na Poppins
  const letras = await pagina.evaluate(async () => {
    await document.fonts.ready;
    const letra = (seletor) => getComputedStyle(/** @type {Element} */ (document.querySelector(seletor))).fontFamily;
    return { senha: letra('#destaque .codigo'), local: letra('#destaque .local'), carregada: document.fonts.check('700 40px Lexend') };
  });
  assert.match(letras.senha, /^"?Lexend/);
  assert.match(letras.local, /^"?Poppins/);
  assert.equal(letras.carregada, true, 'a Lexend vem do próprio servidor, sem internet');
  await pagina.waitForSelector('#atual .codigo:text-is("C001")');
  assert.equal(await pagina.textContent('#atual .paciente'), 'Maria S.');
  assert.equal(await pagina.textContent('#atual .local'), 'Consultório 1');
  await pagina.waitForSelector('#destaque.oculto', { state: 'attached', timeout: 20_000 });
  assert.equal(await pagina.isVisible('.marca-do-destaque'), false, 'fora da chamada, a marca do destaque some');
});

test('a chamada anterior vai para o histórico', async () => {
  const { pagina } = tela;
  await tela.servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  await pedir('POST', '/api/senhas/proxima', { local_id: locais.guiche });
  await pagina.waitForSelector('#atual .codigo:text-is("N001")');
  await pagina.waitForSelector('#historico li .h-codigo:text-is("C001")');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('TV de uma fila só mostra apenas aquela fila', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/tv/?fila=consultorio&som=auto');
  await pagina.waitForSelector('#atual .codigo:text-is("C001")');
  assert.equal(await pagina.locator('#historico li').count(), 0);
});

test('sem som: rodapé sem voz; som manual: pede um toque para ativar', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/tv/?som=off');
  await pagina.waitForSelector('#mensagem-rodape:text-is("Fique atento à TV")');
  await tela.abrirTela('/tv/');
  await pagina.waitForSelector('#ativar-som:not(.oculto)');
  await pagina.waitForSelector('#mensagem-rodape:text-is("Fique atento à TV e ao chamado por voz")');
  // a faixa pede o toque sem esconder as chamadas (antes, uma camada cobria a TV inteira)
  const faixa = await pagina.locator('#ativar-som').boundingBox();
  const tamanho = pagina.viewportSize();
  assert.ok(faixa && tamanho && faixa.height < tamanho.height * 0.15, `a faixa ocupa ${faixa?.height}px de ${tamanho?.height}px`);
  assert.equal(await pagina.locator('.chamada-atual').isVisible(), true);
  await pagina.mouse.click(10, tamanho.height - 10);
  await pagina.waitForSelector('#ativar-som.oculto', { state: 'attached' });
  assert.deepEqual(tela.errosDaPagina, []);
});

test('local com nome comprido não corta o nome do paciente', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/tv/?som=off');
  const longo = (await pedir('POST', '/api/locais', { nome: 'Consultório de Fisioterapia e Reabilitação 3', tipo: 'consultorio' })).corpo;
  const senha = (await pedir('POST', '/api/senhas', { paciente: 'Ana Beatriz Cavalcanti', consultorio_id: locais.consultorio })).corpo;
  await pedir('POST', `/api/senhas/${senha.id}/chamar`, { local_id: longo.id });
  await pagina.waitForSelector(`#atual .codigo:text-is("${senha.codigo}")`);
  await pagina.waitForSelector('#destaque.oculto', { state: 'attached', timeout: 20_000 });
  for (const tamanho of [{ width: 1600, height: 900 }, { width: 1366, height: 768 }]) {
    await pagina.setViewportSize(tamanho);
    await pagina.waitForTimeout(300);
    // o nome aparece inteiro: a caixa tem pelo menos a altura da letra
    const { altura, letra } = await pagina.$eval('#atual .paciente', (elemento) => ({
      altura: elemento.getBoundingClientRect().height, letra: Number.parseFloat(getComputedStyle(elemento).fontSize),
    }));
    assert.ok(altura >= letra * 0.95, `${tamanho.width}x${tamanho.height}: nome com ${altura}px para letra de ${letra}px`);
    // o local cabe inteiro, sem reticências e sem virar letra miúda
    const local = await pagina.$eval('#atual .local', (elemento) => ({
      letra: Number.parseFloat(getComputedStyle(elemento).fontSize),
      // os acentos e o "ç" da Poppins passam um pouco da linha: só conta como cortado se sobrar uma linha
      inteiro: elemento.scrollHeight <= elemento.clientHeight + Number.parseFloat(getComputedStyle(elemento).fontSize) * 0.4,
    }));
    assert.ok(local.inteiro, `${tamanho.width}x${tamanho.height}: o local foi cortado`);
    assert.ok(local.letra > tamanho.height * 0.05, `${tamanho.width}x${tamanho.height}: local com letra de ${local.letra}px`);
  }
});

test('preferencial e chamada repetida aparecem escritos; o histórico diz há quanto tempo', async () => {
  const { pagina } = tela;
  await pagina.setViewportSize({ width: 1600, height: 900 });
  await tela.abrirTela('/tv/?som=off');
  const tipos = (await pedir('GET', '/api/tipos-de-senha')).corpo;
  const preferencial = tipos.find((tipo) => tipo.preferencial);
  const senha = (await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: preferencial.id })).corpo;
  await pedir('POST', `/api/senhas/${senha.id}/chamar`, { local_id: locais.guiche });
  await pagina.waitForSelector(`#destaque:not(.oculto) .etiqueta:text-is("Preferencial")`);
  await pagina.waitForSelector('#destaque.oculto', { state: 'attached', timeout: 20_000 });
  await pedir('POST', `/api/senhas/${senha.id}/chamar`, { local_id: locais.guiche });
  await pagina.waitForSelector(`#destaque:not(.oculto) .etiqueta:text-is("Chamando novamente")`);
  await pagina.waitForSelector('#destaque.oculto', { state: 'attached', timeout: 20_000 });
  assert.match(await pagina.textContent('#atual .etiquetas') ?? '', /Preferencial.*Chamando novamente/);
  assert.match(await pagina.textContent('#historico li:first-child .h-quando') ?? '', /^(agora|há \d+ min)$/);
  assert.deepEqual(tela.errosDaPagina, []);
});

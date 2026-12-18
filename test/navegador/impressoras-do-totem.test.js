const assert = require('node:assert/strict');
const net = require('node:net');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { codigoNaTermica } = require('../apoio/codigo-na-termica');

/** Térmica de rede de mentira: responde ao papel (byte `papel.valor`) e ao modelo, e guarda o que recebe. */
async function impressoraFalsa() {
  /** @type {Buffer[]} */
  const recebido = [];
  const papel = { valor: 0x12 };
  const servidor = net.createServer((conexao) => conexao.on('data', (trecho) => {
    recebido.push(trecho);
    if (trecho.includes(Buffer.from([0x10, 0x04, 0x04]))) conexao.write(Buffer.from([papel.valor]));
    if (trecho.includes(Buffer.from([0x1d, 0x49, 0x43]))) conexao.write(Buffer.concat([Buffer.from('_TM-T20'), Buffer.from([0])]));
  }));
  await new Promise((pronto) => { servidor.listen(0, '127.0.0.1', () => pronto(undefined)); });
  return {
    porta: /** @type {net.AddressInfo} */ (servidor.address()).port, papel,
    // o código da senha vai desenhado na Lexend: procura os pontos dele (papel de 80 mm, o padrão do cadastro)
    recebeu: (/** @type {string} */ codigo) => Buffer.concat(recebido).includes(codigoNaTermica(codigo)),
    fechar: () => new Promise((pronto) => { servidor.close(pronto); }),
  };
}

/** @type {Awaited<ReturnType<typeof impressoraFalsa>>} */
let impressora;
/** @type {PainelNoNavegador} */
let tela;

before(async () => {
  impressora = await impressoraFalsa();
  tela = new PainelNoNavegador(4345, { variaveis: { SSC_BUSCA_DE_IMPRESSORAS: `127.0.0.1:${impressora.porta}` } });
  await tela.iniciar();
  await tela.entrarComoAdmin();
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'TV do térreo' } });
  await tela.irPara('Configurações');
});
after(async () => {
  await tela.parar();
  await impressora.fechar();
});

test('procurar na rede acha a térmica com o modelo; "Adicionar" já preenche o endereço', async () => {
  const { pagina } = tela;
  await pagina.click('[data-impressora="procurar"]');
  await pagina.locator('.impressoras-encontradas li:has-text("TM-T20")').waitFor();
  await pagina.click('.impressoras-encontradas [data-encontrada="0"]');
  assert.equal(await pagina.inputValue('#modal-corpo [name=endereco]'), '127.0.0.1');
  assert.equal(await pagina.inputValue('#modal-corpo [name=porta]'), String(impressora.porta));
  await pagina.fill('#modal-corpo [name=nome]', 'Totem da entrada');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Impressora salva');
  await pagina.locator('#secao-impressoras td:has-text("Totem da entrada")').waitFor();
  assert.match(await pagina.textContent('#secao-impressoras') ?? '', /Padrão/);
});

test('imprimir teste: chega à impressora e a situação aparece na lista', async () => {
  const { pagina } = tela;
  await pagina.click('[data-impressora="teste"]');
  await tela.esperarAviso('Teste enviado');
  assert.ok(impressora.recebeu('TESTE'));
  await pagina.locator('#secao-impressoras .selo:has-text("Imprimindo")').waitFor();
});

test('totem com "O servidor, na impressora de rede": imprime sem janela; sem papel, a senha fica na tela com o aviso', async () => {
  const { pagina } = tela;
  await pagina.selectOption('#form-config [name=impressao_da_senha]', 'rede');
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas.');
  const totem = await tela.contexto.newPage();
  await totem.addInitScript(() => { window.impressoes = 0; window.print = () => { window.impressoes += 1; }; });
  await totem.goto(`${tela.servidor.base}/totem/`);
  await totem.click('.opcao >> nth=0');
  // o servidor imprime antes de responder: quando a tela da senha aparece, a térmica já recebeu
  await totem.waitForSelector('#resultado:not(.oculto)');
  const codigo = await totem.locator('#senha-codigo').textContent();
  for (let tentativa = 0; tentativa < 20 && !impressora.recebeu(codigo ?? 'x'); tentativa += 1) await totem.waitForTimeout(100);
  assert.ok(impressora.recebeu(codigo ?? 'x'), 'o servidor mandou a senha para a térmica');
  assert.equal(await totem.evaluate(() => window.impressoes), 0, 'sem a janela de impressão do navegador');
  assert.equal(await totem.isVisible('#senha-aviso-impressao'), false);

  impressora.papel.valor = 0x72;
  await totem.click('#voltar');
  await totem.waitForTimeout(1600);
  await totem.click('.opcao >> nth=0');
  // o paciente lê o que fazer; o motivo ("sem papel") fica no painel, na situação da impressora
  await totem.locator('#senha-aviso-impressao:has-text("Mostre este número na recepção")').waitFor();
  await totem.close();
  const naLista = (await tela.servidor.pedir('GET', '/api/admin/impressoras', { token: await tela.servidor.entrarComoAdmin() })).corpo;
  assert.match(JSON.stringify(naLista), /sem_papel|sem papel/);
  assert.deepEqual(tela.errosDaPagina, []);
});

/** Abre o totem contando as janelas de impressão (window.impressoes) e tira a primeira senha. */
async function senhaNoTotem() {
  const totem = await tela.contexto.newPage();
  await totem.addInitScript(() => { window.impressoes = 0; window.print = () => { window.impressoes += 1; }; });
  await totem.goto(`${tela.servidor.base}/totem/`);
  // o servidor recusa duas senhas do mesmo IP em menos de 1,5 s (toque duplo)
  await totem.waitForTimeout(1600);
  await totem.click('.opcao >> nth=0');
  await totem.waitForSelector('#resultado:not(.oculto)');
  return totem;
}

/** @param {string} impressao @param {string} papel */
async function salvarImpressao(impressao, papel) {
  await tela.pagina.selectOption('#form-config [name=impressao_da_senha]', impressao);
  await tela.pagina.selectOption('#form-config [name=totem_papel]', papel);
  await tela.pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas.');
}

test('uma escolha só para a impressão: "Não imprimir" desliga; "navegador" com papel de 58 mm imprime na largura certa', async () => {
  await salvarImpressao('desligada', '80');
  const config = (await tela.servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(config.totem_impressao, false);
  const desligada = await senhaNoTotem();
  await desligada.waitForTimeout(500);
  assert.equal(await desligada.evaluate(() => window.impressoes), 0, 'com a impressão desligada, nenhuma janela');
  await desligada.close();

  await salvarImpressao('navegador', '58');
  assert.equal(await tela.pagina.inputValue('#form-config [name=impressao_da_senha]'), 'navegador');
  const pelaJanela = await senhaNoTotem();
  await pelaJanela.waitForFunction(() => window.impressoes === 1);
  assert.equal(await pelaJanela.evaluate(() => document.body.classList.contains('papel-58')), true);
  // a folha tem o tamanho exato da senha: no modo quiosque não há como reduzir a escala, e a folha padrão do driver a dividia
  const folha = await pelaJanela.evaluate(() => document.getElementById('folha-da-senha')?.textContent ?? '');
  const [, largura, altura] = folha.match(/size: (\d+)mm (\d+(?:\.\d+)?)mm/) ?? [];
  assert.equal(largura, '58');
  assert.ok(Number(altura) > 40 && Number(altura) < 200, folha);
  const pdf = await pelaJanela.pdf({ preferCSSPageSize: true });
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length, 1, 'a senha inteira em uma página');
  await pelaJanela.close();
  assert.deepEqual(tela.errosDaPagina, []);
});

test('modo quiosque: baixa o atalho do Windows', async () => {
  const { pagina } = tela;
  const download = pagina.waitForEvent('download');
  await pagina.click('[data-impressora="atalho"][data-sistema="windows"]');
  assert.equal((await download).suggestedFilename(), 'SSC-Totem.bat');
});

test('modo quiosque: TV e totem no mesmo computador, cada um no seu monitor, num atalho só', async () => {
  const { pagina } = tela;
  assert.equal(await pagina.isVisible('#atalho-tv-em'), false, 'só o totem: o monitor da TV não aparece');
  await pagina.selectOption('#atalho-telas', 'tv-e-totem');
  assert.equal(await pagina.isVisible('#atalho-tv-em'), true);
  assert.equal(await pagina.inputValue('#atalho-tv-em'), 'segunda', 'a TV vai para a segunda tela');
  assert.equal(await pagina.inputValue('#atalho-totem-em'), 'principal');
  const download = pagina.waitForEvent('download');
  await pagina.click('[data-impressora="atalho"][data-sistema="windows"]');
  const arquivo = await download;
  assert.equal(arquivo.suggestedFilename(), 'SSC-TV-e-Totem.bat');
  const conteudo = require('node:fs').readFileSync(await arquivo.path() ?? '', 'utf8');
  assert.match(conteudo, /call :abrir segunda .*\/tv\?som=auto/);
  await pagina.selectOption('#atalho-telas', 'tv');
  assert.equal(await pagina.isVisible('#atalho-totem-em'), false);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('modo quiosque: o atalho abre a TV cadastrada escolhida, com os locais e o estilo dela', async () => {
  const { pagina } = tela;
  await pagina.selectOption('#atalho-telas', 'tv');
  await pagina.selectOption('#atalho-tv', { label: 'TV do térreo' });
  const download = pagina.waitForEvent('download');
  await pagina.click('[data-impressora="atalho"][data-sistema="windows"]');
  const conteudo = require('node:fs').readFileSync(await (await download).path() ?? '', 'utf8');
  assert.match(conteudo, /\/tv\/\?tela=tv-do-terreo&som=auto"/);
  await pagina.selectOption('#atalho-telas', 'totem');
  assert.equal(await pagina.isVisible('#atalho-tv'), false, 'só o totem: a escolha da TV some');
  assert.deepEqual(tela.errosDaPagina, []);
});

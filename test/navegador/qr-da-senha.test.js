const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4399);
let token = '';
/** O endereço do QR da última senha emitida no totem. */
let enderecoDoQr = '';

before(async () => {
  await tela.iniciar();
  await tela.contexto.addInitScript(() => { window.print = () => {}; });
  await tela.entrarComoAdmin();
  token = await tela.servidor.entrarComoAdmin();
});
after(() => tela.parar());

test('ligar o QR em Configurações › Totem: os campos do endereço e do Wi-Fi aparecem', async () => {
  const { pagina } = tela;
  await tela.irPara('Configurações');
  assert.equal(await pagina.isVisible('#form-config [name=wifi_paciente]'), false, 'desligado por padrão');
  await pagina.check('#form-config [name=totem_qr]');
  await pagina.fill('#form-config [name=wifi_paciente]', 'Clínica Sol Visitantes');
  await pagina.fill('#form-config [name=nome_celular]', 'Clínica Sol - Acompanhe');
  assert.match(await pagina.getAttribute('#form-config [name=endereco_celular]', 'placeholder') ?? '', /^http:\/\/.+:\d+$/);
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas');
});

test('o totem mostra o QR junto com a senha e o imprime no papel', async () => {
  const totem = await tela.contexto.newPage();
  await totem.goto(`${tela.servidor.base}/totem/`);
  await totem.waitForSelector('.opcao');
  const [resposta] = await Promise.all([totem.waitForResponse('**/api/totem/senha'), totem.click('.opcao >> nth=0')]);
  enderecoDoQr = (await resposta.json()).acompanhar.endereco;
  await totem.waitForSelector('#senha-qr:not(.oculto) #senha-qr-imagem svg');
  assert.match(await totem.textContent('#senha-qr') ?? '', /Wi-Fi: Clínica Sol Visitantes/);
  await totem.waitForSelector('#impressao .i-qr svg', { state: 'attached' });
  assert.match(await totem.textContent('#impressao') ?? '', /Acompanhe a fila pelo celular/);
  await totem.close();
});

test('a página do celular acompanha a senha e, com o aviso ligado, vibra e destaca a cada chamada (inclusive a rechamada)', async () => {
  const celular = await tela.contexto.newPage();
  // conta as vibrações: o navegador do teste não vibra
  await celular.addInitScript(() => {
    Object.defineProperty(navigator, 'vibrate', { value: () => { window.vibracoes = (window.vibracoes ?? 0) + 1; return true; } });
  });
  await celular.setViewportSize({ width: 390, height: 780 });
  // o QR leva ao IP do servidor na rede; no teste, o mesmo caminho no endereço local
  await celular.goto(`${tela.servidor.base}/fila/${new URL(enderecoDoQr).search}`);
  await celular.waitForSelector('#titulo:text-is("Aguarde ser chamado")');
  await celular.waitForSelector('#nome-clinica:text-is("Clínica Sol - Acompanhe")');
  assert.match(await celular.textContent('#atualizado') ?? '', /^Atualizado às \d\d:\d\d$/);
  const codigo = await celular.textContent('#codigo');
  // o navegador só deixa tocar e vibrar depois de um toque na página
  await celular.click('#ativar-aviso');
  await celular.waitForSelector('#ativar-aviso', { state: 'hidden' });
  const [guiche] = (await tela.servidor.pedir('GET', '/api/locais', { token })).corpo;
  const chamada = (await tela.servidor.pedir('POST', '/api/senhas/proxima', { token, corpo: { local_id: guiche.id } })).corpo;
  await celular.waitForSelector('#cartao.sua-vez #titulo:text-is("Sua vez!")');
  assert.equal(await celular.textContent('#codigo'), codigo);
  assert.equal(await celular.textContent('#detalhe'), `Dirija-se a: ${guiche.nome}`);
  await celular.waitForFunction(() => window.vibracoes === 2, null, { timeout: 5000 }).catch(() => {});
  const depoisDaChamada = await celular.evaluate(() => window.vibracoes);
  assert.equal(depoisDaChamada, 2, 'uma vibração de teste ao ativar e outra na chamada');
  await tela.servidor.pedir('POST', `/api/senhas/${chamada.id}/chamar`, { token, corpo: { local_id: guiche.id } });
  await celular.waitForFunction(() => window.vibracoes === 3, null, { timeout: 5000 });
  assert.equal(await celular.getAttribute('#cartao', 'data-avisos'), '2', 'a rechamada também avisa');
  await celular.goto(`${tela.servidor.base}/fila/?s=token-que-nao-existe`);
  await celular.waitForSelector('#cartao.invalida #titulo:text-is("Senha não encontrada")');
  await celular.close();
});

test('sem conexão com a clínica, a página do celular diz para acompanhar pela TV em vez de ficar em "Carregando…"', async () => {
  const celular = await tela.contexto.newPage();
  await celular.route('**/api/fila/**', (rota) => rota.abort('internetdisconnected'));
  await celular.goto(`${tela.servidor.base}/fila/${new URL(enderecoDoQr).search}`);
  await celular.waitForSelector('#sem-conexao:visible');
  assert.match(await celular.textContent('#sem-conexao') ?? '', /Acompanhe a chamada pela TV/);
  assert.equal(await celular.textContent('#titulo'), 'Sem conexão');
  await celular.close();
});

test('na lista de TVs, o botão QR mostra o QR do endereço da TV', async () => {
  const { pagina } = tela;
  await tela.servidor.pedir('POST', '/api/tvs', { token, corpo: { nome: 'TV da recepção' } });
  await tela.irPara('TVs');
  await pagina.click('[data-acao="qrDaTv"]');
  await pagina.waitForSelector('#modal-corpo .qr-da-tv img[src^="/qr.svg?texto="]');
  assert.equal(await pagina.evaluate(() => /** @type {HTMLImageElement} */ (document.querySelector('.qr-da-tv img')).naturalWidth > 0), true);
  assert.deepEqual(tela.errosDaPagina, []);
});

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
});

test('chamada aparece em destaque e depois na tela, com o nome abreviado', async () => {
  const { pagina } = tela;
  await pedir('POST', '/api/senhas', { paciente: 'Maria da Silva Souza', consultorio_id: locais.consultorio });
  await pedir('POST', '/api/senhas/proxima', { local_id: locais.consultorio });
  await pagina.waitForSelector('#destaque:not(.oculto) .codigo:text-is("C001")');
  await pagina.waitForSelector('#atual .codigo:text-is("C001")');
  assert.equal(await pagina.textContent('#atual .paciente'), 'Maria S.');
  assert.equal(await pagina.textContent('#atual .local'), 'Consultório 1');
  await pagina.waitForSelector('#destaque.oculto', { state: 'attached', timeout: 20_000 });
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
  await pagina.click('#ativar-som');
  await pagina.waitForSelector('#ativar-som.oculto', { state: 'attached' });
  assert.deepEqual(tela.errosDaPagina, []);
});

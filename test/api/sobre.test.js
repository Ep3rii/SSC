const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { version } = require('../../package.json');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4191);
let token = '';

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

/** @param {string} caminho @returns {Promise<{ status: number, tipo: string | null, texto: string }>} */
async function abrir(caminho) {
  const resposta = await fetch(servidor.base + caminho);
  return { status: resposta.status, tipo: resposta.headers.get('content-type'), texto: await resposta.text() };
}

test('os Termos de Licença abrem como página, sem login, com a versão dos termos', async () => {
  const { status, tipo, texto } = await abrir('/sobre/termos');
  assert.equal(status, 200);
  assert.match(tipo ?? '', /^text\/html/);
  assert.match(texto, /<h1>Termos de Licença de Uso do SSC<\/h1>/);
  assert.match(texto, /Versão dos termos: \d+\.\d+/);
  assert.match(texto, /href="\/aparencia\.css"/, 'a página segue as cores da clínica');
});

test('a página de privacidade mostra as tabelas da LGPD', async () => {
  const { status, texto } = await abrir('/sobre/privacidade');
  assert.equal(status, 200);
  assert.match(texto, /<h1>Privacidade e LGPD no SSC<\/h1>/);
  assert.match(texto, /<table>/);
});

test('sem o arquivo de componentes de terceiros (fora dos instaladores), a página explica onde ele fica', async () => {
  const { status, texto } = await abrir('/sobre/terceiros');
  assert.equal(status, 200);
  assert.match(texto, /acompanha os instaladores/);
});

test('/api/sobre: versão, sistema e titular, só para quem entrou no painel', async () => {
  assert.equal((await servidor.pedir('GET', '/api/sobre')).status, 401);
  const { status, corpo } = await servidor.pedir('GET', '/api/sobre', { token });
  assert.equal(status, 200);
  assert.equal(corpo.versao, version);
  assert.match(corpo.sistema, /^(Windows|Linux|macOS)$/);
  assert.equal(corpo.titular, 'Euzébio Pereira da Silva Filho');
});

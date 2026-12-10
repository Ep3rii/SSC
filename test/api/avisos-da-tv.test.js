const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const servidor = new ServidorDeTeste(4165);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
/** @param {Buffer | string} conteudo @param {string} tipo */
const enviarImagem = (conteudo, tipo = 'image/png') => fetch(`${servidor.base}/api/avisos-da-tv/imagem`, {
  method: 'POST', headers: { 'Content-Type': tipo, Authorization: `Bearer ${token}` }, body: conteudo,
});
const hoje = () => new Date().toLocaleDateString('sv-SE');
/** @param {number} dias @returns {string} AAAA-MM-DD */
const daquiA = (dias) => new Date(Date.now() + dias * 86_400_000).toLocaleDateString('sv-SE');
const avisosDaTv = async (tela = '') => (await servidor.pedir('GET', `/api/tv/avisos${tela ? `?tela=${tela}` : ''}`)).corpo;
let tvDoSegundoAndar = 0;

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  tvDoSegundoAndar = (await pedir('POST', '/api/tvs', { nome: '2º andar' })).corpo.id;
  await pedir('POST', '/api/tvs', { nome: 'Sem avisos', mostrar_avisos: false });
});
after(() => servidor.parar());

test('aviso de texto: cadastrado, ativo e no período, aparece em todas as TVs', async () => {
  const criado = await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Campanha de vacinação', mensagem: 'De 1º a 30 de abril.', duracao: 12 });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  assert.equal(criado.corpo.ativo, 1);
  const [aviso] = await avisosDaTv();
  assert.deepEqual(aviso, { id: criado.corpo.id, tipo: 'texto', titulo: 'Campanha de vacinação', mensagem: 'De 1º a 30 de abril.', imagem: null, duracao: 12 });
  assert.equal((await avisosDaTv('2-andar')).length, 1);
});

test('aviso de imagem: a imagem é conferida pelo conteúdo e servida pelo endereço dela', async () => {
  assert.equal((await enviarImagem('<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml')).status, 400, 'SVG não: só PNG, JPEG ou WebP');
  assert.equal((await enviarImagem(Buffer.from('não é imagem'))).status, 400);
  assert.equal((await enviarImagem(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]))).status, 413);
  const envio = await enviarImagem(PNG);
  assert.equal(envio.status, 200);
  const { imagem } = await envio.json();
  assert.match(imagem, /^[0-9a-f]{12}\.png$/);
  const criado = await pedir('POST', '/api/avisos-da-tv', { tipo: 'imagem', imagem, titulo: 'Cartaz da campanha', tvs: [tvDoSegundoAndar] });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  const servida = await fetch(`${servidor.base}/midia-da-tv/${imagem}`);
  assert.equal(servida.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await servida.arrayBuffer()), PNG);
  assert.equal((await fetch(`${servidor.base}/midia-da-tv/..%2Fssc.db`)).status, 404);
});

test('cada TV recebe os avisos dela; a TV sem avisos não recebe nenhum', async () => {
  assert.deepEqual((await avisosDaTv('2-andar')).map(({ tipo }) => tipo), ['texto', 'imagem']);
  assert.deepEqual((await avisosDaTv()).map(({ tipo }) => tipo), ['texto'], 'sem ?tela=, só os avisos de todas as TVs');
  assert.deepEqual(await avisosDaTv('sem-avisos'), []);
});

test('fora do período ou inativo, o aviso não aparece; a ordem pode ser trocada', async () => {
  const futuro = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Recesso', inicio: daquiA(5), fim: daquiA(10) })).corpo;
  const vencido = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Antigo', inicio: daquiA(-10), fim: daquiA(-1) })).corpo;
  const inativo = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Rascunho', ativo: false })).corpo;
  const deHoje = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Só hoje', inicio: hoje(), fim: hoje() })).corpo;
  const titulos = (await avisosDaTv()).map(({ titulo }) => titulo);
  assert.deepEqual(titulos, ['Campanha de vacinação', 'Só hoje']);
  for (const { id } of [futuro, vencido, inativo]) assert.ok((await pedir('GET', '/api/avisos-da-tv')).corpo.some((aviso) => aviso.id === id));
  // é o 6º da lista: sobe cinco vezes até o topo, e mais uma não muda nada
  for (let vez = 0; vez < 6; vez += 1) assert.equal((await pedir('POST', `/api/avisos-da-tv/${deHoje.id}/mover`, { direcao: 'cima' })).status, 200);
  assert.deepEqual((await avisosDaTv()).map(({ titulo }) => titulo), ['Só hoje', 'Campanha de vacinação']);
});

test('recusa aviso sem título, período invertido, duração fora de 5 a 60 s, TV ou imagem que não existem', async () => {
  for (const ruim of [
    { tipo: 'texto', titulo: '' }, { tipo: 'texto', titulo: 'X', inicio: daquiA(3), fim: daquiA(1) }, { tipo: 'texto', titulo: 'X', duracao: 2 },
    { tipo: 'texto', titulo: 'X', duracao: 90 }, { tipo: 'texto', titulo: 'X', tvs: [99999] }, { tipo: 'imagem', imagem: 'abcdefabcdef.png' },
    { tipo: 'video', titulo: 'X' },
  ]) {
    const resposta = await pedir('POST', '/api/avisos-da-tv', ruim);
    assert.equal(resposta.status, 400, JSON.stringify(ruim));
    assert.ok(resposta.corpo.erro, JSON.stringify(ruim));
  }
});

test('excluir o aviso de imagem apaga a imagem que ninguém mais usa', async () => {
  const { corpo: avisos } = await pedir('GET', '/api/avisos-da-tv');
  const comImagem = avisos.find(({ tipo }) => tipo === 'imagem');
  assert.equal((await pedir('DELETE', `/api/avisos-da-tv/${comImagem.id}`)).status, 200);
  assert.equal((await fetch(`${servidor.base}/midia-da-tv/${comImagem.imagem}`)).status, 404);
});

test('só gerente e administrador mexem nos avisos; cada mudança fica na auditoria', async () => {
  const tokenDaAtendente = await servidor.criarUsuarioPronto(token, { nome: 'Lia', usuario: 'lia', perfil: 'atendente' });
  assert.equal((await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'X' }, tokenDaAtendente)).status, 403);
  for (const acao of ['aviso_criado', 'aviso_alterado', 'aviso_excluido']) {
    assert.ok((await pedir('GET', `/api/admin/auditoria?acao=${acao}`)).corpo.itens.length > 0, acao);
  }
});

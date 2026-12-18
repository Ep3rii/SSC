const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4135);
let token = '';
/** @type {Record<string, number>} */
const locais = {};
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  for (const local of (await pedir('GET', '/api/locais')).corpo) locais[local.nome] = local.id;
  // uma chamada no Guichê 1 e outra no Guichê 2
  const [normal] = (await pedir('GET', '/api/tipos-de-senha')).corpo;
  for (const guiche of ['Guichê 1', 'Guichê 2']) {
    await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: normal.id });
    await pedir('POST', '/api/senhas/proxima', { local_id: locais[guiche] });
  }
});
after(() => servidor.parar());

test('cadastra uma TV com os seus locais; o endereço vem do nome e não se repete', async () => {
  const criada = await pedir('POST', '/api/tvs', { nome: 'TV da Recepção', locais: [locais['Guichê 1']], som: 'padrao', mostrar_avisos: true, ativa: true });
  assert.equal(criada.status, 200, JSON.stringify(criada.corpo));
  assert.equal(criada.corpo.endereco, 'tv-da-recepcao');
  assert.deepEqual(criada.corpo.locais, [locais['Guichê 1']]);
  const parecida = await pedir('POST', '/api/tvs', { nome: 'TV da recepção!', locais: null, som: 'mudo' });
  assert.equal(parecida.status, 200, JSON.stringify(parecida.corpo));
  assert.equal(parecida.corpo.endereco, 'tv-da-recepcao-2');
  assert.equal(parecida.corpo.locais, null, 'sem lista: todos os locais');
});

test('recusa nome repetido, local que não existe, som desconhecido e endereço com caracteres inválidos', async () => {
  for (const ruim of [
    { nome: 'TV da Recepção' }, { nome: 'Outra', locais: [99999] }, { nome: 'Outra', som: 'alto' }, { nome: 'Outra', endereco: 'Tv Ruim/..' }, { nome: '' },
  ]) {
    const resposta = await pedir('POST', '/api/tvs', ruim);
    assert.equal(resposta.status, 400, JSON.stringify(ruim));
    assert.ok(resposta.corpo.erro, JSON.stringify(ruim));
  }
});

test('/api/tv?tela=: só as chamadas dos locais da TV, com a configuração dela; sem tela, todas', async () => {
  const todas = (await servidor.pedir('GET', '/api/tv')).corpo;
  assert.deepEqual(todas.recepcao.map(({ local }) => local).sort(), ['Guichê 1', 'Guichê 2']);
  assert.equal(todas.tela, null);
  const daRecepcao = (await servidor.pedir('GET', '/api/tv?tela=tv-da-recepcao')).corpo;
  assert.deepEqual(daRecepcao.recepcao.map(({ local }) => local), ['Guichê 1']);
  assert.equal(daRecepcao.recepcao[0].local_id, locais['Guichê 1']);
  assert.deepEqual(daRecepcao.tela, { nome: 'TV da Recepção', som: 'padrao', mostrar_avisos: true, locais: [locais['Guichê 1']], estilo: 'padrao' });
  assert.equal(daRecepcao.tela_desconhecida, false);
});

test('TV que não existe ou está inativa: mostra todas as chamadas e avisa', async () => {
  const desconhecida = (await servidor.pedir('GET', '/api/tv?tela=nao-existe')).corpo;
  assert.equal(desconhecida.tela, null);
  assert.equal(desconhecida.tela_desconhecida, true);
  assert.equal(desconhecida.recepcao.length, 2);
  const { corpo: tvs } = await pedir('GET', '/api/tvs');
  const recepcao = tvs.find(({ endereco }) => endereco === 'tv-da-recepcao');
  await pedir('PUT', `/api/tvs/${recepcao.id}`, { ...recepcao, ativa: false });
  assert.equal((await servidor.pedir('GET', '/api/tv?tela=tv-da-recepcao')).corpo.tela_desconhecida, true);
});

test('renomear não muda o endereço, que a TV já usa', async () => {
  const { corpo: tvs } = await pedir('GET', '/api/tvs');
  const recepcao = tvs.find(({ endereco }) => endereco === 'tv-da-recepcao');
  const alterada = await pedir('PUT', `/api/tvs/${recepcao.id}`, { ...recepcao, nome: 'TV do térreo', ativa: true });
  assert.equal(alterada.corpo.endereco, 'tv-da-recepcao');
  assert.equal(alterada.corpo.nome, 'TV do térreo');
});

test('só gerente e administrador cadastram TVs; cada mudança fica na auditoria', async () => {
  const tokenDaAtendente = await servidor.criarUsuarioPronto(token, { nome: 'Lia', usuario: 'lia', perfil: 'atendente' });
  assert.equal((await pedir('GET', '/api/tvs', undefined, tokenDaAtendente)).status, 403);
  assert.equal((await pedir('POST', '/api/tvs', { nome: 'X' }, tokenDaAtendente)).status, 403);
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=tv_criada')).corpo;
  assert.ok(itens.some(({ detalhe }) => detalhe.includes('TV da Recepção')));
  assert.equal((await pedir('GET', '/api/admin/auditoria?acao=tv_alterada')).corpo.itens.length >= 2, true);
});

test('lista pública das TVs ativas (nome, endereço e nomes dos locais), para a página inicial, sem login', async () => {
  const { status, corpo } = await servidor.pedir('GET', '/api/tvs/publicas');
  assert.equal(status, 200);
  assert.ok(corpo.length >= 1);
  for (const tv of corpo) assert.deepEqual(Object.keys(tv).sort(), ['endereco', 'locais', 'nome']);
  const doTerreo = corpo.find(({ endereco }) => endereco === 'tv-da-recepcao');
  assert.deepEqual(doTerreo.locais, ['Guichê 1'], 'os nomes dos locais, não os ids');
  assert.equal(corpo.find(({ endereco }) => endereco === 'tv-da-recepcao-2').locais, null, 'todos os locais');
  const { corpo: todas } = await pedir('GET', '/api/tvs');
  const inativas = todas.filter(({ ativa }) => !ativa).map(({ endereco }) => endereco);
  assert.ok(corpo.every(({ endereco }) => !inativas.includes(endereco)), 'TV inativa não aparece');
});

test('estilo da tela: padrão, painel de guichês ou recepção serena, e a TV recebe o escolhido', async () => {
  const sem = (await pedir('POST', '/api/tvs', { nome: 'TV sem estilo' })).corpo;
  assert.equal(sem.estilo, 'padrao');
  assert.equal((await pedir('POST', '/api/tvs', { nome: 'TV de estilo ruim', estilo: 'neon' })).status, 400);
  const serena = (await pedir('POST', '/api/tvs', { nome: 'TV serena', estilo: 'serena' })).corpo;
  assert.equal((await servidor.pedir('GET', `/api/tv?tela=${serena.endereco}`)).corpo.tela.estilo, 'serena');
  assert.equal((await servidor.pedir('GET', `/api/tv?tela=${serena.endereco}`)).corpo.postos, undefined, 'só o painel de guichês recebe os locais');
});

test('painel de guichês: cada local da TV com a última chamada do dia, e os que ainda não chamaram', async () => {
  const guiches = (await pedir('POST', '/api/tvs', {
    nome: 'TV dos guichês', estilo: 'guiches', locais: [locais['Guichê 1'], locais['Guichê 2'], locais['Consultório 1']],
  })).corpo;
  const { corpo } = await servidor.pedir('GET', `/api/tv?tela=${guiches.endereco}`);
  assert.equal(corpo.tela.estilo, 'guiches');
  assert.deepEqual(corpo.postos.map(({ nome }) => nome), ['Guichê 1', 'Guichê 2', 'Consultório 1']);
  assert.match(corpo.postos[0].chamada.codigo, /^N\d{3}$/);
  assert.equal(corpo.postos[2].chamada, null, 'o consultório ainda não chamou ninguém');
  // sem TV cadastrada, o endereço ?estilo=guiches mostra todos os locais ativos
  const todos = (await servidor.pedir('GET', '/api/tv?estilo=guiches')).corpo.postos;
  assert.ok(todos.length >= 3);
});

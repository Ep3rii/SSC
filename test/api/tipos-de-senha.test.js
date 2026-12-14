const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4151);
let token = '';
/** @type {number} */
let guicheId;
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
/** O totem limita uma senha a cada 1,5 s por aparelho; os testes emitem pelo painel quando não testam o totem. */
const esperarLimiteDoTotem = () => new Promise((resolve) => { setTimeout(resolve, 1600); });
const tiposNoTotem = async () => (await servidor.pedir('GET', '/api/config')).corpo.tipos_de_senha;

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('primeira instalação: sem guichês, consultórios e profissionais; tipos Normal e Preferencial prontos', async () => {
  assert.deepEqual((await pedir('GET', '/api/locais?todos=1')).corpo, []);
  assert.deepEqual((await pedir('GET', '/api/profissionais?todos=1')).corpo, []);
  const tipos = await tiposNoTotem();
  assert.deepEqual(tipos.map(({ nome, letra, preferencial }) => [nome, letra, preferencial]),
    [['Atendimento Normal', 'N', false], ['Preferencial', 'P', true]]);
  guicheId = (await pedir('POST', '/api/locais', { nome: 'Guichê 1', tipo: 'guiche' })).corpo.id;
});

test('cadastrar um tipo: aparece no totem e numera as senhas com a própria letra', async () => {
  const criado = await pedir('POST', '/api/tipos-de-senha', { nome: 'Exames', letra: 'e', descricao: 'Coleta e resultados', preferencial: false });
  assert.equal(criado.status, 200);
  assert.equal(criado.corpo.letra, 'E');
  const noTotem = await tiposNoTotem();
  assert.equal(noTotem.at(-1).id, criado.corpo.id, 'sem ordem informada, o tipo novo entra no fim do totem');
  assert.equal(noTotem.at(-1).descricao, 'Coleta e resultados');
  const senha = await servidor.pedir('POST', '/api/totem/senha', { corpo: { tipo_id: criado.corpo.id } });
  assert.equal(senha.corpo.codigo, 'E001');
  assert.equal(senha.corpo.tipo_nome, 'Exames');
  const naFila = (await pedir('GET', '/api/senhas?fila=recepcao')).corpo.find(({ codigo }) => codigo === 'E001');
  assert.equal(naFila.tipo_nome, 'Exames');
});

test('prefixo de 2 letras: numeração própria, sem misturar com o de 1 letra que começa igual', async () => {
  const pediatria = await pedir('POST', '/api/tipos-de-senha', { nome: 'Pediatria', letra: 'pd' });
  assert.equal(pediatria.status, 200);
  assert.equal(pediatria.corpo.letra, 'PD');
  const comum = (await tiposNoTotem()).find(({ letra }) => letra === 'P');
  const emitidas = [];
  for (const tipo of [pediatria.corpo, comum, pediatria.corpo, comum]) emitidas.push((await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: tipo.id })).corpo);
  assert.deepEqual(emitidas.map(({ codigo }) => codigo), ['PD001', 'P001', 'PD002', 'P002']);
  // saem da fila: o teste seguinte conta só com as senhas dele
  for (const { id } of emitidas) await pedir('POST', `/api/senhas/${id}/status`, { status: 'cancelada' });
  await pedir('PUT', `/api/tipos-de-senha/${pediatria.corpo.id}`, { ...pediatria.corpo, ativo: false });
});

test('recusa prefixo repetido, o C (consultório), mais de 2 letras, números e dados vazios', async () => {
  const ruins = [{ nome: 'Outro', letra: 'N' }, { nome: 'Consultas', letra: 'C' }, { nome: 'Sem letra', letra: '1' }, { nome: ' ', letra: 'Z' },
    { nome: 'Longo', letra: 'ABC' }, { nome: 'Com número', letra: 'A1' }, { nome: 'Repetido', letra: 'pd' }];
  for (const ruim of ruins) {
    const resposta = await pedir('POST', '/api/tipos-de-senha', ruim);
    assert.ok([400, 409].includes(resposta.status), `${JSON.stringify(ruim)} respondeu ${resposta.status}`);
  }
});

test('tipo preferencial é chamado antes dos comuns, na ordem de chegada', async () => {
  const oitenta = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Prioridade 80+', letra: 'X', preferencial: true })).corpo;
  const normal = (await tiposNoTotem()).find(({ letra }) => letra === 'N');
  await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: normal.id });
  const urgente = await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: oitenta.id });
  assert.equal(urgente.corpo.codigo, 'X001');
  assert.equal(urgente.corpo.prioridade, 1);
  const chamadas = [];
  for (let vez = 0; vez < 3; vez += 1) chamadas.push((await pedir('POST', '/api/senhas/proxima', { local_id: guicheId })).corpo.codigo);
  assert.deepEqual(chamadas, ['X001', 'E001', 'N001']);
});

test('tipo inativo some do totem e não emite; o último tipo ativo não pode ser desligado', async () => {
  const exames = (await tiposNoTotem()).find(({ letra }) => letra === 'E');
  const desligado = await pedir('PUT', `/api/tipos-de-senha/${exames.id}`, { ...exames, ativo: false });
  assert.equal(desligado.corpo.ativo, 0);
  assert.ok(!(await tiposNoTotem()).some(({ letra }) => letra === 'E'));
  await esperarLimiteDoTotem();
  assert.equal((await servidor.pedir('POST', '/api/totem/senha', { corpo: { tipo_id: exames.id } })).status, 404);
  const ativos = await tiposNoTotem();
  for (const tipo of ativos.slice(1)) await pedir('PUT', `/api/tipos-de-senha/${tipo.id}`, { ...tipo, ativo: false });
  const ultimo = await pedir('PUT', `/api/tipos-de-senha/${ativos[0].id}`, { ...ativos[0], ativo: false });
  assert.equal(ultimo.status, 400);
  for (const tipo of ativos.slice(1)) await pedir('PUT', `/api/tipos-de-senha/${tipo.id}`, { ...tipo, ativo: true });
});

test('totem antigo (sem tipo_id) continua emitindo Normal e Preferencial', async () => {
  await esperarLimiteDoTotem();
  assert.match((await servidor.pedir('POST', '/api/totem/senha', { corpo: { prioridade: 'preferencial' } })).corpo.codigo, /^P\d{3}$/);
});

test('só gerente ou administrador cadastram tipos de senha', async () => {
  const tokenDaAtendente = await servidor.criarUsuarioPronto(token, { nome: 'Rita', usuario: 'rita', perfil: 'atendente' });
  const resposta = await servidor.pedir('POST', '/api/tipos-de-senha', { token: tokenDaAtendente, corpo: { nome: 'Retorno', letra: 'R' } });
  assert.equal(resposta.status, 403);
  assert.equal((await servidor.pedir('GET', '/api/tipos-de-senha', { token: tokenDaAtendente })).status, 200);
});

test('cor por tipo: escolhida numa lista de cores legíveis, vai para o totem; vazia é automática', async () => {
  const roxo = await pedir('POST', '/api/tipos-de-senha', { nome: 'Vacinação', letra: 'V', cor: '#6B3FA0' });
  assert.equal(roxo.status, 200);
  assert.equal(roxo.corpo.cor, '#6B3FA0');
  const noTotem = (await tiposNoTotem()).find(({ letra }) => letra === 'V');
  assert.equal(noTotem.cor, '#6B3FA0');
  assert.equal((await tiposNoTotem()).find(({ letra }) => letra === 'N').cor, null);
  for (const ruim of ['#FFFF00', 'red', '#6b3fa0; x']) {
    assert.equal((await pedir('POST', '/api/tipos-de-senha', { nome: 'Ruim', letra: 'Q', cor: ruim })).status, 400, ruim);
  }
  await esperarLimiteDoTotem();
  await servidor.pedir('POST', '/api/totem/senha', { corpo: { tipo_id: roxo.corpo.id } });
  const naFila = (await pedir('GET', '/api/senhas?fila=recepcao')).corpo.find(({ codigo }) => codigo === 'V001');
  assert.equal(naFila.tipo_cor, '#6B3FA0');
});

test('cor automática: cada tipo novo sem cor recebe a próxima cor livre da lista, e ela vale no totem e na fila', async () => {
  const usadas = new Set((await pedir('GET', '/api/tipos-de-senha?todos=1')).corpo.filter(({ ativo }) => ativo).map(({ cor }) => cor).filter(Boolean));
  const [um, dois] = [(await pedir('POST', '/api/tipos-de-senha', { nome: 'Teste 1', letra: 'T' })).corpo, (await pedir('POST', '/api/tipos-de-senha', { nome: 'Teste 2', letra: 'U' })).corpo];
  for (const novo of [um, dois]) {
    assert.match(novo.cor ?? '', /^#[0-9A-F]{6}$/, `${novo.nome} ganhou cor`);
    assert.ok(!usadas.has(novo.cor) && !['#1F5FD6', '#0A7D6B'].includes(novo.cor), `${novo.nome}: ${novo.cor} já estava em uso`);
  }
  assert.notEqual(um.cor, dois.cor);
  assert.equal((await tiposNoTotem()).find(({ id }) => id === dois.id).cor, dois.cor);
  assert.equal((await tiposNoTotem()).find(({ letra }) => letra === 'N').cor, null, 'o Normal continua com o azul da paleta');
});

test('ordem no totem não se repete: a escolhida vira a posição e os outros andam; sem ordem, vai para o fim', async () => {
  const ordens = async () => (await pedir('GET', '/api/tipos-de-senha?todos=1')).corpo.map(({ letra, ordem }) => [letra, ordem]);
  const unicas = (lista) => new Set(lista.map(([, ordem]) => ordem)).size === lista.length;
  const primeiro = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Primeiro lugar', letra: 'A', ordem: 1 })).corpo;
  let lista = await ordens();
  assert.ok(unicas(lista), JSON.stringify(lista));
  assert.equal(primeiro.ordem, 1);
  assert.deepEqual(lista.map(([, ordem]) => ordem), lista.map((_, posicao) => posicao + 1), 'sempre 1, 2, 3… sem buraco');
  const repetida = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Também primeiro', letra: 'B', ordem: 1 })).corpo;
  lista = await ordens();
  assert.ok(unicas(lista), JSON.stringify(lista));
  assert.equal(repetida.ordem, 1);
  assert.equal(lista.find(([letra]) => letra === 'A')[1], 2, 'o que estava em 1 desceu');
  // editar para uma ordem já usada: troca de lugar sem repetir
  await pedir('PUT', `/api/tipos-de-senha/${repetida.id}`, { ...repetida, ordem: 99 });
  lista = await ordens();
  assert.ok(unicas(lista), JSON.stringify(lista));
  assert.equal(lista.at(-1)[0], 'B', 'ordem além do fim: vai para o último lugar');
});

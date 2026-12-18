const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4199);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
const historico = async (entidade) => (await pedir('GET', `/api/cadastros/${entidade}/historico`)).corpo;

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('tipo de senha: ativo não se exclui; inativo sem histórico é excluído e a letra fica livre', async () => {
  const tipo = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Engano', letra: 'K' })).corpo;
  const ativo = await pedir('DELETE', `/api/cadastros/tipos-de-senha/${tipo.id}`);
  assert.equal(ativo.status, 400);
  assert.match(ativo.corpo.erro, /Inative/);
  await pedir('PUT', `/api/tipos-de-senha/${tipo.id}`, { ...tipo, ativo: false });
  assert.equal((await historico('tipos-de-senha'))[tipo.id], 0);
  assert.equal((await pedir('DELETE', `/api/cadastros/tipos-de-senha/${tipo.id}`)).status, 200);
  assert.ok(!(await pedir('GET', '/api/tipos-de-senha?todos=1')).corpo.some(({ id }) => id === tipo.id));
  assert.equal((await pedir('POST', '/api/tipos-de-senha', { nome: 'Outro', letra: 'K' })).status, 200, 'a letra foi liberada');
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=tipo_de_senha_excluido')).corpo;
  assert.match(itens[0].detalhe, /Engano/);
});

test('com histórico: excluir é recusado; arquivar tira das listas e desarquivar devolve como inativo', async () => {
  const tipo = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Exames', letra: 'X' })).corpo;
  await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: tipo.id });
  await pedir('PUT', `/api/tipos-de-senha/${tipo.id}`, { ...tipo, ativo: false });
  assert.equal((await historico('tipos-de-senha'))[tipo.id], 1);
  const recusa = await pedir('DELETE', `/api/cadastros/tipos-de-senha/${tipo.id}`);
  assert.equal(recusa.status, 409);
  assert.match(recusa.corpo.erro, /histórico.*Arquive/);
  assert.equal((await pedir('POST', `/api/cadastros/tipos-de-senha/${tipo.id}/arquivar`, { arquivado: true })).status, 200);
  assert.ok(!(await pedir('GET', '/api/tipos-de-senha?todos=1')).corpo.some(({ id }) => id === tipo.id), 'sai da lista');
  assert.deepEqual((await pedir('GET', '/api/cadastros/tipos-de-senha/arquivados')).corpo.map(({ id }) => id), [tipo.id]);
  assert.equal((await pedir('POST', '/api/tipos-de-senha', { nome: 'Outro X', letra: 'X' })).status, 409, 'a letra continua reservada');
  await pedir('POST', `/api/cadastros/tipos-de-senha/${tipo.id}/arquivar`, { arquivado: false });
  const devolvido = (await pedir('GET', '/api/tipos-de-senha?todos=1')).corpo.find(({ id }) => id === tipo.id);
  assert.equal(devolvido.ativo, 0, 'volta inativo');
});

test('local: consultório sem senhas é excluído, solto do profissional e das TVs; com histórico, só arquiva', async () => {
  const consultorio = (await pedir('POST', '/api/locais', { nome: 'Consultório 9', tipo: 'consultorio' })).corpo;
  const ana = (await pedir('POST', '/api/profissionais', { nome: 'Dra. Ana', consultorio_id: consultorio.id })).corpo;
  const tv = (await pedir('POST', '/api/tvs', { nome: 'TV do andar', locais: [consultorio.id] })).corpo;
  await pedir('PUT', `/api/locais/${consultorio.id}`, { ...consultorio, ativo: false });
  assert.equal((await pedir('DELETE', `/api/cadastros/locais/${consultorio.id}`)).status, 200);
  assert.equal((await pedir('GET', '/api/profissionais')).corpo.find(({ id }) => id === ana.id).consultorio_id, null);
  assert.equal((await pedir('GET', '/api/tvs')).corpo.find(({ id }) => id === tv.id).locais, null, 'sem locais na lista: todos');
  const guiche = (await pedir('POST', '/api/locais', { nome: 'Guichê 9', tipo: 'guiche' })).corpo;
  await pedir('POST', '/api/senhas', { fila: 'recepcao' });
  await pedir('POST', '/api/senhas/proxima', { local_id: guiche.id });
  await pedir('PUT', `/api/locais/${guiche.id}`, { ...guiche, ativo: false });
  assert.equal((await pedir('DELETE', `/api/cadastros/locais/${guiche.id}`)).status, 409);
});

test('profissional com consulta arquiva; TV inativa se exclui', async () => {
  const rui = (await pedir('POST', '/api/profissionais', { nome: 'Dr. Rui' })).corpo;
  await pedir('POST', '/api/agendamentos', { paciente: 'José', profissional_id: rui.id, data: '2099-03-03', hora: '09:00' });
  await pedir('PUT', `/api/profissionais/${rui.id}`, { ...rui, ativo: false });
  assert.equal((await pedir('DELETE', `/api/cadastros/profissionais/${rui.id}`)).status, 409);
  assert.equal((await pedir('POST', `/api/cadastros/profissionais/${rui.id}/arquivar`, { arquivado: true })).status, 200);
  assert.ok(!(await pedir('GET', '/api/profissionais?todos=1')).corpo.some(({ id }) => id === rui.id));
  const tv = (await pedir('POST', '/api/tvs', { nome: 'TV velha' })).corpo;
  await pedir('PUT', `/api/tvs/${tv.id}`, { ...tv, ativa: false });
  assert.equal((await pedir('DELETE', `/api/cadastros/tvs/${tv.id}`)).status, 200);
  assert.equal((await pedir('POST', `/api/cadastros/tvs/${tv.id}/arquivar`, { arquivado: true })).status, 404);
});

test('usuários: só o administrador exclui; nunca a si mesmo; quem nunca entrou some de vez', async () => {
  await pedir('POST', '/api/usuarios', { nome: 'Novo', usuario: 'novo', perfil: 'atendente', senha: 'Provisoria-2026', senha_confirmada: SENHA_DO_ADMIN });
  const novo = (await pedir('GET', '/api/usuarios')).corpo.find(({ usuario }) => usuario === 'novo');
  await pedir('PUT', `/api/usuarios/${novo.id}`, { ...novo, ativo: false });
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gê', usuario: 'gerente1', perfil: 'gerente' });
  assert.equal((await pedir('DELETE', `/api/cadastros/usuarios/${novo.id}`, undefined, gerente)).status, 403);
  assert.equal((await pedir('DELETE', `/api/cadastros/usuarios/${novo.id}`)).status, 200);
  const admin = (await pedir('GET', '/api/usuarios')).corpo.find(({ usuario }) => usuario === 'admin');
  assert.equal((await pedir('DELETE', `/api/cadastros/usuarios/${admin.id}`)).status, 400);
  assert.equal((await pedir('DELETE', '/api/cadastros/cozinha/1')).status, 404);
});

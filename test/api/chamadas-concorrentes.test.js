const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4450);
let token = '';
/** @type {{ guiche1: any, guiche2: any }} */
let locais;
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
/** @param {number} id */
const senha = async (id) => (await pedir('GET', '/api/senhas')).corpo.find((uma) => uma.id === id);

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  const guiches = (await pedir('GET', '/api/locais')).corpo.filter((local) => local.tipo === 'guiche');
  locais = { guiche1: guiches[0], guiche2: guiches[1] };
});
after(() => servidor.parar());

test('clique duplo em "Chamar próxima": a tela que não viu a chamada recebe 409 e o paciente atual não é encerrado', async () => {
  const [n1, n2] = [(await pedir('POST', '/api/senhas', { fila: 'recepcao' })).corpo, (await pedir('POST', '/api/senhas', { fila: 'recepcao' })).corpo];
  const primeira = await pedir('POST', '/api/senhas/proxima', { local_id: locais.guiche1.id, atual_id: null });
  assert.equal(primeira.corpo.id, n1.id);
  // o segundo clique sai da mesma tela, que ainda não mostrava ninguém no guichê
  const segunda = await pedir('POST', '/api/senhas/proxima', { local_id: locais.guiche1.id, atual_id: null });
  assert.equal(segunda.status, 409);
  assert.match(segunda.corpo.erro, /Guichê 1 já está com a senha/);
  assert.equal((await senha(n1.id)).status, 'chamada', 'o paciente chamado continua no guichê');
  assert.equal((await senha(n2.id)).status, 'aguardando');
  // com a tela em dia, chama a seguinte normalmente
  const seguinte = await pedir('POST', '/api/senhas/proxima', { local_id: locais.guiche1.id, atual_id: n1.id });
  assert.equal(seguinte.corpo.id, n2.id);
});

test('senha já chamada em outro guichê: 409 dizendo onde ela está; no mesmo guichê, é rechamada', async () => {
  const atual = (await pedir('GET', '/api/senhas')).corpo.find((uma) => uma.local_id === locais.guiche1.id && uma.status === 'chamada');
  const doOutro = await pedir('POST', `/api/senhas/${atual.id}/chamar`, { local_id: locais.guiche2.id, atual_id: null });
  assert.equal(doOutro.status, 409);
  assert.match(doOutro.corpo.erro, new RegExp(`${atual.codigo} já foi chamada no Guichê 1`));
  assert.equal((await senha(atual.id)).local_id, locais.guiche1.id, 'continua no guichê que a chamou');
  const rechamada = await pedir('POST', `/api/senhas/${atual.id}/chamar`, { local_id: locais.guiche1.id });
  assert.equal(rechamada.status, 200);
  assert.ok(rechamada.corpo.vezes_chamada >= 2);
});

test('chamar uma senha da lista com a tela desatualizada também é recusado', async () => {
  const nova = (await pedir('POST', '/api/senhas', { fila: 'recepcao' })).corpo;
  const resposta = await pedir('POST', `/api/senhas/${nova.id}/chamar`, { local_id: locais.guiche1.id, atual_id: null });
  assert.equal(resposta.status, 409);
  assert.equal((await senha(nova.id)).status, 'aguardando');
});

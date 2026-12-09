const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const DIA = '2099-03-10';
const servidor = new ServidorDeTeste(4121);
let token = '';
/** @type {any} */
let profissional;
/** @type {any[]} */
let consultorios;
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
const consulta = (extra = {}) => ({ paciente: 'José Lima', profissional_id: profissional.id, data: DIA, hora: '09:00', ...extra });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  consultorios = (await pedir('GET', '/api/locais')).corpo.filter((local) => local.tipo === 'consultorio');
  profissional = (await pedir('POST', '/api/profissionais', { nome: 'Dra. Ana', especialidade: 'Clínica', consultorio_id: consultorios[0].id })).corpo;
});
after(() => servidor.parar());

test('marca a consulta com o consultório do profissional e recusa dados ruins', async () => {
  const marcada = await pedir('POST', '/api/agendamentos', consulta());
  assert.equal(marcada.corpo.consultorio_id, consultorios[0].id);
  assert.equal(marcada.corpo.profissional_nome, 'Dra. Ana');
  assert.equal((await pedir('POST', '/api/agendamentos', consulta())).status, 409);
  for (const ruim of [{ data: '10/03/2099' }, { hora: '25:00' }, { data: '2001-01-01' }, { paciente: ' ' }, { profissional_id: 999 }]) {
    assert.equal((await pedir('POST', '/api/agendamentos', consulta({ hora: '10:00', ...ruim }))).status, 400, JSON.stringify(ruim));
  }
});

test('consulta por período e por profissional', async () => {
  const total = async (filtro) => (await pedir('GET', `/api/agendamentos?${filtro}`)).corpo.length;
  assert.equal(await total(`data=${DIA}`), 1);
  assert.equal(await total('de=2099-03-01&ate=2099-03-31'), 1);
  assert.equal(await total(`data=${DIA}&profissional_id=999`), 0);
  assert.equal((await pedir('GET', '/api/agendamentos?de=x&ate=y')).status, 400);
});

test('trocar o consultório do profissional atualiza os agendamentos abertos', async () => {
  await pedir('PUT', `/api/profissionais/${profissional.id}`, { nome: 'Dra. Ana', consultorio_id: consultorios[1].id });
  assert.equal((await pedir('GET', `/api/agendamentos?data=${DIA}`)).corpo[0].consultorio_id, consultorios[1].id);
  assert.equal((await pedir('PUT', '/api/profissionais/999', { nome: 'X' })).status, 404);
});

test('editar, check-in e atendimento', async () => {
  const [agendado] = (await pedir('GET', `/api/agendamentos?data=${DIA}`)).corpo;
  const editado = await pedir('PUT', `/api/agendamentos/${agendado.id}`, consulta({ hora: '11:30' }));
  assert.equal(editado.corpo.hora, '11:30');
  const senha = await pedir('POST', `/api/agendamentos/${agendado.id}/checkin`, {});
  assert.equal(senha.corpo.codigo, 'C001');
  assert.equal(senha.corpo.agenda_profissional, 'Dra. Ana');
  assert.equal((await pedir('POST', `/api/agendamentos/${agendado.id}/checkin`, {})).status, 400);
  await pedir('POST', `/api/senhas/${senha.corpo.id}/status`, { status: 'finalizada' });
  assert.equal((await pedir('GET', `/api/agendamentos?data=${DIA}`)).corpo[0].status, 'atendido');
});

test('status: cancelado libera o horário', async () => {
  const { corpo } = await pedir('POST', '/api/agendamentos', consulta({ hora: '15:00' }));
  assert.equal((await pedir('POST', `/api/agendamentos/${corpo.id}/status`, { status: 'chegou' })).status, 400);
  assert.equal((await pedir('POST', `/api/agendamentos/${corpo.id}/status`, { status: 'cancelado' })).status, 200);
  assert.equal((await pedir('POST', '/api/agendamentos', consulta({ hora: '15:00' }))).status, 200);
  assert.equal((await pedir('POST', '/api/agendamentos/999/status', { status: 'faltou' })).status, 404);
});

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

// 2099-03-02 é segunda-feira; 2099-03-03, terça
const servidor = new ServidorDeTeste(4197);
let token = '';
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('profissional com horário próprio: recusa consulta no dia em que não atende; aceita no dia dele, inclusive encaixe', async () => {
  const criada = await pedir('POST', '/api/profissionais', { nome: 'Dra. Ana', horario: { 2: [['08:00', '12:00']], 4: [['14:00', '18:00']] } });
  assert.equal(criada.status, 200, JSON.stringify(criada.corpo));
  assert.deepEqual(criada.corpo.horario, { 2: [['08:00', '12:00']], 4: [['14:00', '18:00']] });
  assert.deepEqual((await pedir('GET', '/api/profissionais')).corpo[0].horario, criada.corpo.horario);
  const consulta = (data, hora) => pedir('POST', '/api/agendamentos', { paciente: 'José', profissional_id: criada.corpo.id, data, hora });
  const segunda = await consulta('2099-03-02', '09:00');
  assert.equal(segunda.status, 409);
  assert.match(segunda.corpo.erro, /Dra\. Ana não atende às segundas-feiras/);
  assert.equal((await consulta('2099-03-03', '09:00')).status, 200);
  assert.equal((await consulta('2099-03-03', '16:30')).status, 200, 'encaixe fora do intervalo, no dia em que atende');
  const previa = await pedir('POST', '/api/agendamentos/serie/previa', {
    paciente: 'Série', profissional_id: criada.corpo.id, data: '2099-03-02', hora: '10:00', repetir: 'quinzenal', vezes: 2,
  });
  assert.deepEqual(previa.corpo.datas.map(({ situacao }) => situacao), ['fora_do_horario', 'fora_do_horario']);
});

test('sem horário próprio, vale o da clínica; horário inválido é recusado; voltar ao da clínica apaga o próprio', async () => {
  const livre = (await pedir('POST', '/api/profissionais', { nome: 'Dr. Rui' })).corpo;
  assert.equal(livre.horario, null);
  assert.equal((await pedir('POST', '/api/agendamentos', { paciente: 'Maria', profissional_id: livre.id, data: '2099-03-02', hora: '09:00' })).status, 200);
  assert.equal((await pedir('POST', '/api/profissionais', { nome: 'X', horario: { 1: [['12:00', '08:00']] } })).status, 400);
  const comHorario = (await pedir('PUT', `/api/profissionais/${livre.id}`, { nome: 'Dr. Rui', horario: { 5: [['08:00', '12:00']] } })).corpo;
  assert.deepEqual(comHorario.horario, { 5: [['08:00', '12:00']] });
  const deVolta = (await pedir('PUT', `/api/profissionais/${livre.id}`, { nome: 'Dr. Rui', horario: null })).corpo;
  assert.equal(deVolta.horario, null);
});

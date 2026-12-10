const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validarHorario, intervalosDoDia } = require('../../server/profissionais/horario-do-profissional');

// 2027-01-04 é segunda-feira; 2027-01-05, terça
const TERCAS_E_QUINTAS = { 2: [['08:00', '12:00'], ['14:00', '18:00']], 4: [['08:00', '12:00']] };

test('horário próprio: valida dias, intervalos e sobreposição; vazio (null) = o horário da clínica', () => {
  assert.equal(validarHorario(null), null);
  assert.equal(validarHorario(undefined), null);
  assert.deepEqual(validarHorario(TERCAS_E_QUINTAS), { 2: [['08:00', '12:00'], ['14:00', '18:00']], 4: [['08:00', '12:00']] });
  assert.deepEqual(validarHorario({ 1: [['14:00', '18:00'], ['08:00', '12:00']] }), { 1: [['08:00', '12:00'], ['14:00', '18:00']] }, 'em ordem');
  const ruins = [
    [{}, /pelo menos um dia/], [{ 9: [['08:00', '12:00']] }, /dia da semana/], [{ 1: [['12:00', '08:00']] }, /depois/],
    [{ 1: [['08:00', '12:00'], ['11:00', '13:00']] }, /se sobrepõem/], [{ 1: [['8h', '12:00']] }, /Horário inválido/],
    [{ 1: [['07:00', '08:00'], ['09:00', '10:00'], ['11:00', '12:00'], ['13:00', '14:00']] }, /até 3/], ['texto', /formato/],
  ];
  for (const [valor, mensagem] of ruins) assert.throws(() => validarHorario(valor), mensagem, JSON.stringify(valor));
});

test('intervalos do dia: os do dia da semana; [] onde não atende; null sem horário próprio', () => {
  assert.deepEqual(intervalosDoDia(TERCAS_E_QUINTAS, '2027-01-05'), [['08:00', '12:00'], ['14:00', '18:00']]);
  assert.deepEqual(intervalosDoDia(TERCAS_E_QUINTAS, '2027-01-04'), []);
  assert.equal(intervalosDoDia(null, '2027-01-04'), null);
});

test('grade do painel: horários de cada intervalo, no passo da agenda; sem horário próprio, o da clínica', async () => {
  const { horariosDoDia } = await import('../../web/painel/telas/agenda/horarios-da-agenda.js');
  const clinica = { agenda_inicio: '08:00', agenda_fim: '10:00', agenda_intervalo: 30 };
  assert.deepEqual(horariosDoDia(clinica, null, '2027-01-04'), ['08:00', '08:30', '09:00', '09:30']);
  assert.deepEqual(horariosDoDia(clinica, { 2: [['08:00', '09:00'], ['14:00', '15:00']] }, '2027-01-05'), ['08:00', '08:30', '14:00', '14:30']);
  assert.deepEqual(horariosDoDia(clinica, { 2: [['08:00', '09:00']] }, '2027-01-04'), []);
});

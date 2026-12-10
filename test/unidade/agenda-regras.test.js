const assert = require('node:assert/strict');
const { test } = require('node:test');
const { domingoDePascoa, feriadosNacionais } = require('../../server/dias-sem-atendimento/feriados-nacionais');
const { datasDaSerie } = require('../../server/agendamentos/datas-da-serie');
const { bloqueioCobre } = require('../../server/bloqueios-de-agenda/bloqueio-cobre');
const { combinaComOHorario } = require('../../server/lista-de-espera/combina-com-o-horario');

test('Páscoa: conferida em vários anos, incluindo os de datas extremas', () => {
  const conhecidas = {
    2000: '2000-04-23', 2008: '2008-03-23', 2011: '2011-04-24', 2019: '2019-04-21', 2024: '2024-03-31',
    2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2038: '2038-04-25',
  };
  for (const [ano, pascoa] of Object.entries(conhecidas)) assert.equal(domingoDePascoa(Number(ano)), pascoa, ano);
});

test('feriados nacionais de 2026: os fixos (todo ano) e os móveis calculados pela Páscoa', () => {
  const feriados = feriadosNacionais(2026);
  const porData = Object.fromEntries(feriados.map(({ data, descricao, todo_ano: todoAno }) => [data, { descricao, todoAno }]));
  assert.deepEqual(porData['2026-02-16'], { descricao: 'Carnaval (segunda-feira)', todoAno: false });
  assert.deepEqual(porData['2026-02-17'], { descricao: 'Carnaval (terça-feira)', todoAno: false });
  assert.deepEqual(porData['2026-04-03'], { descricao: 'Sexta-feira Santa', todoAno: false });
  assert.deepEqual(porData['2026-06-04'], { descricao: 'Corpus Christi', todoAno: false });
  assert.deepEqual(porData['2026-12-25'], { descricao: 'Natal', todoAno: true });
  assert.deepEqual(porData['2026-11-20'], { descricao: 'Dia Nacional de Zumbi e da Consciência Negra', todoAno: true });
  assert.equal(feriados.length, 13);
  assert.deepEqual(feriados.map(({ data }) => data), [...feriados.map(({ data }) => data)].sort(), 'em ordem de data');
});

test('série: semanal, a cada 2 semanas e mensal (dia 31 vira o último dia dos meses mais curtos)', () => {
  assert.deepEqual(datasDaSerie('2026-12-28', 'semanal', 3), ['2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(datasDaSerie('2026-12-28', 'quinzenal', 3), ['2026-12-28', '2027-01-11', '2027-01-25']);
  assert.deepEqual(datasDaSerie('2027-01-31', 'mensal', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(datasDaSerie('2027-10-31', 'semanal', 2), ['2027-10-31', '2027-11-07'], 'sem pular dia no horário de verão');
});

test('bloqueio: dia inteiro ou intervalo [início, fim) dentro do período de datas', () => {
  const ferias = { data_inicio: '2027-01-04', data_fim: '2027-01-15', hora_inicio: null, hora_fim: null };
  assert.equal(bloqueioCobre(ferias, '2027-01-10', '08:00'), true);
  assert.equal(bloqueioCobre(ferias, '2027-01-16', '08:00'), false);
  const cirurgia = { data_inicio: '2027-01-20', data_fim: '2027-01-20', hora_inicio: '08:00', hora_fim: '10:00' };
  assert.equal(bloqueioCobre(cirurgia, '2027-01-20', '08:00'), true);
  assert.equal(bloqueioCobre(cirurgia, '2027-01-20', '09:30'), true);
  assert.equal(bloqueioCobre(cirurgia, '2027-01-20', '10:00'), false, 'o fim é livre');
  assert.equal(bloqueioCobre(cirurgia, '2027-01-20', null), true, 'o dia, sem hora, tem um bloqueio');
});

test('lista de espera: combina pelo profissional (ou qualquer um), pelo período e pelos dias da semana', () => {
  // 2027-01-04 é uma segunda-feira
  const horario = { profissional_id: 7, data: '2027-01-04', hora: '09:00' };
  const qualquer = { profissional_id: null, periodo: 'qualquer', dias_semana: null };
  assert.equal(combinaComOHorario(qualquer, horario), true);
  assert.equal(combinaComOHorario({ ...qualquer, profissional_id: 8 }, horario), false);
  assert.equal(combinaComOHorario({ ...qualquer, periodo: 'tarde' }, horario), false);
  assert.equal(combinaComOHorario({ ...qualquer, periodo: 'manha' }, horario), true);
  assert.equal(combinaComOHorario({ ...qualquer, periodo: 'tarde' }, { ...horario, hora: '12:00' }), true, 'meio-dia já é tarde');
  assert.equal(combinaComOHorario({ ...qualquer, dias_semana: '2,4' }, horario), false);
  assert.equal(combinaComOHorario({ ...qualquer, dias_semana: '1,3' }, horario), true);
});

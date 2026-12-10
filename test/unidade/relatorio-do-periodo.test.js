const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { gerarRelatorioDoPeriodo, exigirPeriodo } = require('../../server/relatorios/relatorio-do-periodo');
const { abasDoRelatorio } = require('../../server/relatorios/planilha-do-relatorio');
const { gerarCsvDasSenhas, listarSenhasParaExportar } = require('../../server/relatorios/senhas-do-periodo');

/** As linhas do node:sqlite não têm protótipo: viram objetos comuns para comparar. */
const relatorioDoPeriodo = () => JSON.parse(JSON.stringify(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' })));

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-relatorio-'));
const banco = abrirBanco(pasta);

/** @param {object} senha */
function inserirSenha({ codigo, fila, tipo = null, data, criada, chamada = null, finalizada = null, status, consultorio = null, agendamento = null }) {
  banco.executar(`INSERT INTO senhas (codigo, fila, tipo_id, origem, status, data, criada_em, chamada_em, finalizada_em, consultorio_id, agendamento_id)
    VALUES (?, ?, ?, 'totem', ?, ?, ?, ?, ?, ?, ?)`, codigo, fila, tipo, status, data, `${data} ${criada}:00`,
  chamada && `${data} ${chamada}:00`, finalizada && `${data} ${finalizada}:00`, consultorio, agendamento);
}

before(() => {
  banco.executar("INSERT INTO tipos_de_senha (id, nome, letra, preferencial) VALUES (1, 'Atendimento Normal', 'N', 0), (2, 'Preferencial', 'P', 1)");
  banco.executar("INSERT INTO locais (id, nome, tipo) VALUES (1, 'Guichê 1', 'guiche'), (2, 'Consultório 1', 'consultorio')");
  banco.executar("INSERT INTO profissionais (id, nome, consultorio_id) VALUES (1, 'Dra. Ana', 2)");
  banco.executar(`INSERT INTO agendamentos (id, paciente, profissional_id, data, hora, status, senha_id) VALUES
    (1, 'Maria', 1, '2026-12-01', '10:00', 'atendido', 5), (2, 'João', 1, '2026-12-02', '10:00', 'faltou', NULL)`);
  // dia 1: espera 10, 2 e 20 min; atendimento 10, 10 e 30 min
  inserirSenha({ codigo: 'N001', fila: 'recepcao', tipo: 1, data: '2026-12-01', criada: '08:00', chamada: '08:10', finalizada: '08:20', status: 'finalizada' });
  inserirSenha({ codigo: 'P001', fila: 'recepcao', tipo: 2, data: '2026-12-01', criada: '08:05', chamada: '08:07', finalizada: '08:17', status: 'finalizada' });
  // dia 2: uma ausente (esperou 30 min) e uma ainda na fila
  inserirSenha({ codigo: 'N001', fila: 'recepcao', tipo: 1, data: '2026-12-02', criada: '09:00', chamada: '09:30', status: 'ausente' });
  inserirSenha({ codigo: 'N002', fila: 'recepcao', tipo: 1, data: '2026-12-02', criada: '09:10', status: 'aguardando' });
  inserirSenha({
    codigo: 'C001', fila: 'consultorio', data: '2026-12-01', criada: '10:00', chamada: '10:20', finalizada: '10:50', status: 'finalizada', consultorio: 2, agendamento: 1,
  });
  // fora do período: não entra em nada
  inserirSenha({ codigo: 'N009', fila: 'recepcao', tipo: 1, data: '2026-11-30', criada: '08:00', chamada: '09:00', finalizada: '09:30', status: 'finalizada' });
});
after(() => {
  banco.conexao.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('por dia: emitidas, finalizadas, ausentes, espera e atendimento médios', () => {
  const { porDia } = relatorioDoPeriodo();
  assert.deepEqual(porDia, [
    { data: '2026-12-01', emitidas: 3, finalizadas: 3, ausentes: 0, espera_media_min: 10.7, atendimento_medio_min: 16.7 },
    { data: '2026-12-02', emitidas: 2, finalizadas: 0, ausentes: 1, espera_media_min: 30, atendimento_medio_min: null },
  ]);
});

test('por tipo de senha: o tempo de espera de cada botão do totem', () => {
  const { porTipo } = relatorioDoPeriodo();
  assert.deepEqual(porTipo, [
    { tipo: 'Atendimento Normal', letra: 'N', emitidas: 3, chamadas: 2, espera_media_min: 20, espera_max_min: 30, atendimento_medio_min: 10 },
    { tipo: 'Preferencial', letra: 'P', emitidas: 1, chamadas: 1, espera_media_min: 2, espera_max_min: 2, atendimento_medio_min: 10 },
  ]);
});

test('por profissional (agenda) e por consultório', () => {
  const { porProfissional, porConsultorio } = relatorioDoPeriodo();
  assert.deepEqual(porProfissional, [{ profissional: 'Dra. Ana', agendados: 2, atendidos: 1, faltas: 1, cancelados: 0, espera_media_min: 20 }]);
  assert.deepEqual(porConsultorio, [{ local: 'Consultório 1', emitidas: 1, chamadas: 1, espera_media_min: 20, atendimento_medio_min: 30 }]);
});

test('resumo por fila: espera e atendimento médios; o dia de fora do período não conta', () => {
  const { atendimento, espera } = relatorioDoPeriodo();
  assert.deepEqual(atendimento, [{ fila: 'consultorio', atendimento_medio_min: 30 }, { fila: 'recepcao', atendimento_medio_min: 10 }]);
  assert.equal(espera.find(({ fila }) => fila === 'recepcao')?.espera_media_min, 14);
});

test('período: datas válidas, início antes do fim e até 10 anos (o bastante para "Todo o histórico")', () => {
  assert.deepEqual(exigirPeriodo({ de: '2026-01-01', ate: '2026-12-31' }), { de: '2026-01-01', ate: '2026-12-31' });
  assert.deepEqual(exigirPeriodo({ de: '2020-01-01', ate: '2026-12-31' }), { de: '2020-01-01', ate: '2026-12-31' });
  assert.throws(() => exigirPeriodo({ de: '2026-12-02', ate: '2026-12-01' }), /início/);
  assert.throws(() => exigirPeriodo({ de: '2015-01-01', ate: '2026-12-31' }), /10 anos/);
  assert.throws(() => exigirPeriodo({ de: '01/12/2026', ate: '2026-12-31' }), /AAAA-MM-DD/);
});

test('primeiro dia com dados: a senha ou a consulta mais antiga, sem filtros e nunca depois de hoje', () => {
  assert.equal(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' }, undefined, { hoje: '2026-12-10' }).primeiro_dia, '2026-11-30');
  assert.equal(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' }, undefined, { hoje: '2026-11-01' }).primeiro_dia, null);
});

test('planilha do relatório: abas Resumo, Por dia, Por tipo, Por profissional, Por consultório e Atendentes', () => {
  const abas = abasDoRelatorio(relatorioDoPeriodo());
  assert.deepEqual(abas.map(({ nome }) => nome), ['Resumo', 'Por dia', 'Por tipo de senha', 'Por profissional', 'Por consultório', 'Atendentes']);
  const porDia = abas[1];
  assert.deepEqual(porDia.colunas.map(({ titulo }) => titulo), ['Data', 'Emitidas', 'Finalizadas', 'Ausentes', 'Espera média (min)', 'Atendimento médio (min)']);
  assert.deepEqual(porDia.linhas[0], ['2026-12-01', 3, 3, 0, 10.7, 16.7]);
  assert.deepEqual(abas[3].linhas, [['Dra. Ana', 2, 1, 1, 0, 20]]);
});

test('dados para importar: uma linha por senha, sem nome de paciente, num CSV padrão (vírgula, ponto decimal)', () => {
  const linhas = listarSenhasParaExportar(banco, { de: '2026-12-01', ate: '2026-12-02' });
  assert.equal(linhas.length, 5);
  const csv = gerarCsvDasSenhas(linhas);
  const [cabecalho, primeira] = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(cabecalho, 'data,codigo,fila,tipo,preferencial,origem,consultorio,local_da_chamada,situacao,emitida_em,chamada_em,finalizada_em,espera_min,atendimento_min,vezes_chamada,atendente');
  assert.equal(primeira, '2026-12-01,N001,recepcao,Atendimento Normal,0,totem,,,finalizada,2026-12-01 08:00:00,2026-12-01 08:10:00,2026-12-01 08:20:00,10,10,0,');
  assert.doesNotMatch(csv, /Maria|paciente/i);
});

const { lerFiltros, periodoAnterior } = require('../../server/relatorios/filtros-do-relatorio');
/** @param {Record<string, string>} consulta */
const comFiltros = (consulta) => JSON.parse(JSON.stringify(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' }, lerFiltros(consulta))));
const totalDeSenhas = ({ porStatus }) => porStatus.reduce((soma, { total }) => soma + total, 0);

test('filtros: fila, tipo de senha, guichê/consultório e profissional valem para todos os números', () => {
  assert.equal(totalDeSenhas(comFiltros({})), 5);
  assert.equal(totalDeSenhas(comFiltros({ fila: 'consultorio' })), 1);
  const soPreferencial = comFiltros({ tipo_id: '2' });
  assert.equal(totalDeSenhas(soPreferencial), 1);
  assert.deepEqual(soPreferencial.porTipo.map(({ letra }) => letra), ['P']);
  assert.equal(totalDeSenhas(comFiltros({ local_id: '2' })), 1, 'Consultório 1: a senha da fila dele');
  const daAna = comFiltros({ profissional_id: '1' });
  assert.equal(totalDeSenhas(daAna), 1, 'as senhas das consultas da Dra. Ana');
  assert.equal(daAna.agenda.reduce((soma, { total }) => soma + total, 0), 2);
  assert.equal(comFiltros({ profissional_id: '99' }).agenda.length, 0);
  assert.throws(() => lerFiltros({ fila: 'cozinha' }), /Fila/);
  assert.deepEqual(lerFiltros({ tipo_id: 'x', usuario_id: '3' }), { fila: null, tipo_id: null, local_id: null, usuario_id: 3, profissional_id: null });
});

test('período anterior: do mesmo tamanho, logo antes; o relatório traz o resumo dele para comparar', () => {
  assert.deepEqual(periodoAnterior({ de: '2026-12-02', ate: '2026-12-02' }), { de: '2026-12-01', ate: '2026-12-01' });
  assert.deepEqual(periodoAnterior({ de: '2026-12-01', ate: '2026-12-07' }), { de: '2026-11-24', ate: '2026-11-30' });
  const { anterior } = JSON.parse(JSON.stringify(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' }, lerFiltros({}), { comparar: true })));
  assert.deepEqual([anterior.de, anterior.ate], ['2026-11-29', '2026-11-30']);
  assert.equal(totalDeSenhas(anterior), 1, 'a N009 de 30/11');
});

test('dados para importar também seguem os filtros', () => {
  assert.equal(listarSenhasParaExportar(banco, { de: '2026-12-01', ate: '2026-12-02' }, lerFiltros({ fila: 'consultorio' })).length, 1);
});

test('aguardando hoje: só as senhas do dia de hoje (as de dias anteriores ficam no total do período)', () => {
  const relatorio = JSON.parse(JSON.stringify(gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-02' }, lerFiltros({}), { hoje: '2026-12-02' })));
  assert.deepEqual(relatorio.aguardando_hoje, [{ fila: 'recepcao', total: 1 }]);
  const passado = gerarRelatorioDoPeriodo(banco, { de: '2026-12-01', ate: '2026-12-01' }, lerFiltros({}), { hoje: '2026-12-02' });
  assert.deepEqual(passado.aguardando_hoje, [], 'período sem hoje: nada é "agora"');
});

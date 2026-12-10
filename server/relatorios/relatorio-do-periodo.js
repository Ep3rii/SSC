/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { FiltrosDoRelatorio, RelatorioDoPeriodo } from '../tipos' */
const { exigirDataIso } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { SEM_FILTROS, condicaoDaAgenda, condicaoDasSenhas, periodoAnterior } = require('./filtros-do-relatorio');

// Minutos entre dois horários gravados como "AAAA-MM-DD HH:MM:SS".
const ESPERA = '(julianday(s.chamada_em) - julianday(s.criada_em)) * 1440';
// Atendimento: da chamada até finalizar (só as finalizadas têm fim)
const ATENDIMENTO = `CASE WHEN s.status = 'finalizada' AND s.finalizada_em IS NOT NULL
  THEN (julianday(s.finalizada_em) - julianday(s.chamada_em)) * 1440 END`;
/** Dez anos: cobre "Todo o histórico" de uma clínica; somar senhas por dia segue leve no SQLite mesmo assim. */
const DIAS_NO_MAXIMO = 3653;

/** @param {{ de: string, ate: string }} periodo como veio no pedido (ainda não conferido) @returns {{ de: string, ate: string }} */
function exigirPeriodo({ de, ate }) {
  const [inicio, fim] = [exigirDataIso(de), exigirDataIso(ate)];
  if (inicio > fim) throw new ErroHttp(400, `Período inválido: o início (${inicio}) deve ser até o fim (${fim}).`);
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86_400_000 + 1;
  if (dias > DIAS_NO_MAXIMO) throw new ErroHttp(400, `Período longo demais: ${dias} dias, o máximo é 10 anos (${DIAS_NO_MAXIMO} dias).`);
  return { de: inicio, ate: fim };
}

/** @typedef {{ senhas: { sql: string, parametros: (string | number)[] }, agenda: { sql: string, parametros: (string | number)[] } }} Condicoes */

/** @param {BancoDeDados} banco @param {Condicoes} onde */
function tabelasPorDiaETipo(banco, { senhas }) {
  return {
    porDia: banco.buscarTodos(`
      SELECT s.data, COUNT(*) AS emitidas,
             SUM(s.status = 'finalizada') AS finalizadas, SUM(s.status = 'ausente') AS ausentes,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s WHERE ${senhas.sql} GROUP BY s.data ORDER BY s.data`, ...senhas.parametros),
    porTipo: banco.buscarTodos(`
      SELECT t.nome AS tipo, t.letra, COUNT(*) AS emitidas, COUNT(s.chamada_em) AS chamadas,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(MAX(${ESPERA}), 1) AS espera_max_min,
             ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s JOIN tipos_de_senha t ON t.id = s.tipo_id
       WHERE ${senhas.sql} AND s.fila = 'recepcao' GROUP BY t.id ORDER BY t.ordem, t.letra`, ...senhas.parametros),
  };
}

/** @param {BancoDeDados} banco @param {Condicoes} onde */
function tabelasDosConsultorios(banco, { senhas, agenda }) {
  return {
    porProfissional: banco.buscarTodos(`
      SELECT p.nome AS profissional, COUNT(*) AS agendados,
             SUM(a.status = 'atendido') AS atendidos, SUM(a.status = 'faltou') AS faltas, SUM(a.status = 'cancelado') AS cancelados,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min
        FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id LEFT JOIN senhas s ON s.id = a.senha_id
       WHERE ${agenda.sql} GROUP BY p.id ORDER BY agendados DESC, p.nome`, ...agenda.parametros),
    porConsultorio: banco.buscarTodos(`
      SELECT l.nome AS local, COUNT(*) AS emitidas, COUNT(s.chamada_em) AS chamadas,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s JOIN locais l ON l.id = s.consultorio_id
       WHERE ${senhas.sql} AND s.fila = 'consultorio' GROUP BY l.id ORDER BY emitidas DESC, l.nome`, ...senhas.parametros),
  };
}

/** Os números dos indicadores (também os do período anterior, para comparar). @param {BancoDeDados} banco @param {Condicoes} onde */
function indicadoresDoPeriodo(banco, { senhas, agenda }) {
  return {
    porStatus: banco.buscarTodos(`SELECT s.fila, s.status, COUNT(*) AS total FROM senhas s WHERE ${senhas.sql} GROUP BY s.fila, s.status`, ...senhas.parametros),
    espera: banco.buscarTodos(`
      SELECT s.fila, COUNT(*) AS atendidas, ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(MAX(${ESPERA}), 1) AS espera_max_min
        FROM senhas s WHERE ${senhas.sql} AND s.chamada_em IS NOT NULL GROUP BY s.fila`, ...senhas.parametros),
    atendimento: banco.buscarTodos(`
      SELECT s.fila, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s WHERE ${senhas.sql} AND s.status = 'finalizada' AND s.chamada_em IS NOT NULL GROUP BY s.fila ORDER BY s.fila`, ...senhas.parametros),
    agenda: banco.buscarTodos(`SELECT a.status, COUNT(*) AS total FROM agendamentos a WHERE ${agenda.sql} GROUP BY a.status`, ...agenda.parametros),
  };
}

/**
 * Os mesmos números do relatório de um dia, somados no período (indicadores, atendentes, horas).
 * @param {BancoDeDados} banco @param {Condicoes} onde
 */
function resumoDoPeriodo(banco, onde) {
  const { senhas } = onde;
  return {
    ...indicadoresDoPeriodo(banco, onde),
    porUsuario: banco.buscarTodos(`
      SELECT u.nome, s.fila, COUNT(*) AS chamadas
        FROM senhas s JOIN usuarios u ON u.id = s.chamada_por
       WHERE ${senhas.sql} GROUP BY u.id, s.fila ORDER BY chamadas DESC`, ...senhas.parametros),
    porHora: banco.buscarTodos(`
      SELECT substr(s.criada_em, 12, 2) AS hora, s.fila, COUNT(*) AS emitidas
        FROM senhas s WHERE ${senhas.sql} GROUP BY hora, s.fila ORDER BY hora`, ...senhas.parametros),
  };
}

/** @param {BancoDeDados} banco @param {string} hoje @param {FiltrosDoRelatorio} filtros @returns {{ fila: string, total: number }[]} */
function aguardandoHoje(banco, hoje, filtros) {
  const { sql, parametros } = condicaoDasSenhas({ de: hoje, ate: hoje }, filtros);
  return banco.buscarTodos(`SELECT s.fila, COUNT(*) AS total FROM senhas s WHERE ${sql} AND s.status = 'aguardando' GROUP BY s.fila`, ...parametros);
}

/**
 * O dia da senha ou da consulta mais antiga, sem filtros: o início de "Todo o histórico". Consultas marcadas para depois
 * de hoje não contam (o período não pode terminar antes de começar).
 * @param {BancoDeDados} banco @param {string} hoje @returns {string | null}
 */
function primeiroDiaComDados(banco, hoje) {
  const linha = /** @type {{ dia: string | null } | undefined} */ (banco.buscarUm(`
    SELECT MIN(dia) AS dia FROM (SELECT MIN(data) AS dia FROM senhas WHERE data <= ? UNION ALL SELECT MIN(data) FROM agendamentos WHERE data <= ?)`, hoje, hoje));
  return linha?.dia ?? null;
}

/** @param {{ de: string, ate: string }} periodo @param {FiltrosDoRelatorio} filtros @returns {Condicoes} */
const condicoes = (periodo, filtros) => ({ senhas: condicaoDasSenhas(periodo, filtros), agenda: condicaoDaAgenda(periodo, filtros) });

/**
 * Só números: nenhum nome de paciente sai daqui (os relatórios continuam valendo depois da anonimização da LGPD).
 * @param {BancoDeDados} banco
 * @param {{ de: string, ate: string }} periodo já conferido por exigirPeriodo
 * @param {FiltrosDoRelatorio} [filtros]
 * @param {{ comparar?: boolean, hoje?: string }} [opcoes] comparar: traz os indicadores do período anterior do mesmo tamanho;
 *   hoje: separa a fila de agora das senhas de dias anteriores que ficaram aguardando e dá o primeiro dia com dados
 * @returns {RelatorioDoPeriodo}
 */
function gerarRelatorioDoPeriodo(banco, { de, ate }, filtros = SEM_FILTROS, { comparar = false, hoje } = {}) {
  const onde = condicoes({ de, ate }, filtros);
  const antes = periodoAnterior({ de, ate });
  return /** @type {RelatorioDoPeriodo} */ ({
    de, ate, filtros, hoje: hoje ?? null, primeiro_dia: hoje ? primeiroDiaComDados(banco, hoje) : null,
    aguardando_hoje: hoje && hoje >= de && hoje <= ate ? aguardandoHoje(banco, hoje, filtros) : [],
    ...resumoDoPeriodo(banco, onde), ...tabelasPorDiaETipo(banco, onde), ...tabelasDosConsultorios(banco, onde),
    anterior: comparar ? { ...antes, ...indicadoresDoPeriodo(banco, condicoes(antes, filtros)) } : null,
  });
}

module.exports = { gerarRelatorioDoPeriodo, exigirPeriodo };

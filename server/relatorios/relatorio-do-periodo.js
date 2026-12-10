/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { RelatorioDoPeriodo } from '../tipos' */
const { exigirDataIso } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

// Minutos entre dois horários gravados como "AAAA-MM-DD HH:MM:SS".
const ESPERA = '(julianday(s.chamada_em) - julianday(s.criada_em)) * 1440';
// Atendimento: da chamada até finalizar (só as finalizadas têm fim)
const ATENDIMENTO = `CASE WHEN s.status = 'finalizada' AND s.finalizada_em IS NOT NULL
  THEN (julianday(s.finalizada_em) - julianday(s.chamada_em)) * 1440 END`;
const NO_PERIODO = 's.data BETWEEN ? AND ?';
/** Um ano: o bastante para comparar meses, sem consultas pesadas no servidor da clínica. */
const DIAS_NO_MAXIMO = 366;

/** @param {{ de: string, ate: string }} periodo como veio no pedido (ainda não conferido) @returns {{ de: string, ate: string }} */
function exigirPeriodo({ de, ate }) {
  const [inicio, fim] = [exigirDataIso(de), exigirDataIso(ate)];
  if (inicio > fim) throw new ErroHttp(400, `Período inválido: o início (${inicio}) deve ser até o fim (${fim}).`);
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86_400_000 + 1;
  if (dias > DIAS_NO_MAXIMO) throw new ErroHttp(400, `Período longo demais: ${dias} dias, o máximo é 1 ano (${DIAS_NO_MAXIMO} dias).`);
  return { de: inicio, ate: fim };
}

/** @param {BancoDeDados} banco @param {string} de @param {string} ate */
function tabelasPorDiaETipo(banco, de, ate) {
  return {
    porDia: banco.buscarTodos(`
      SELECT s.data, COUNT(*) AS emitidas,
             SUM(s.status = 'finalizada') AS finalizadas, SUM(s.status = 'ausente') AS ausentes,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s WHERE ${NO_PERIODO} GROUP BY s.data ORDER BY s.data`, de, ate),
    porTipo: banco.buscarTodos(`
      SELECT t.nome AS tipo, t.letra, COUNT(*) AS emitidas, COUNT(s.chamada_em) AS chamadas,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(MAX(${ESPERA}), 1) AS espera_max_min,
             ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s JOIN tipos_de_senha t ON t.id = s.tipo_id
       WHERE ${NO_PERIODO} AND s.fila = 'recepcao' GROUP BY t.id ORDER BY t.ordem, t.letra`, de, ate),
  };
}

/** @param {BancoDeDados} banco @param {string} de @param {string} ate */
function tabelasDosConsultorios(banco, de, ate) {
  return {
    porProfissional: banco.buscarTodos(`
      SELECT p.nome AS profissional, COUNT(*) AS agendados,
             SUM(a.status = 'atendido') AS atendidos, SUM(a.status = 'faltou') AS faltas, SUM(a.status = 'cancelado') AS cancelados,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min
        FROM agendamentos a JOIN profissionais p ON p.id = a.profissional_id LEFT JOIN senhas s ON s.id = a.senha_id
       WHERE a.data BETWEEN ? AND ? GROUP BY p.id ORDER BY agendados DESC, p.nome`, de, ate),
    porConsultorio: banco.buscarTodos(`
      SELECT l.nome AS local, COUNT(*) AS emitidas, COUNT(s.chamada_em) AS chamadas,
             ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s JOIN locais l ON l.id = s.consultorio_id
       WHERE ${NO_PERIODO} AND s.fila = 'consultorio' GROUP BY l.id ORDER BY emitidas DESC, l.nome`, de, ate),
  };
}

/**
 * Os mesmos números do relatório de um dia, somados no período (indicadores, atendentes, horas).
 * @param {BancoDeDados} banco @param {string} de @param {string} ate
 */
function resumoDoPeriodo(banco, de, ate) {
  return {
    porStatus: banco.buscarTodos(`SELECT s.fila, s.status, COUNT(*) AS total FROM senhas s WHERE ${NO_PERIODO} GROUP BY s.fila, s.status`, de, ate),
    espera: banco.buscarTodos(`
      SELECT s.fila, COUNT(*) AS atendidas, ROUND(AVG(${ESPERA}), 1) AS espera_media_min, ROUND(MAX(${ESPERA}), 1) AS espera_max_min
        FROM senhas s WHERE ${NO_PERIODO} AND s.chamada_em IS NOT NULL GROUP BY s.fila`, de, ate),
    atendimento: banco.buscarTodos(`
      SELECT s.fila, ROUND(AVG(${ATENDIMENTO}), 1) AS atendimento_medio_min
        FROM senhas s WHERE ${NO_PERIODO} AND s.status = 'finalizada' AND s.chamada_em IS NOT NULL GROUP BY s.fila ORDER BY s.fila`, de, ate),
    porUsuario: banco.buscarTodos(`
      SELECT u.nome, s.fila, COUNT(*) AS chamadas
        FROM senhas s JOIN usuarios u ON u.id = s.chamada_por
       WHERE ${NO_PERIODO} GROUP BY u.id, s.fila ORDER BY chamadas DESC`, de, ate),
    porHora: banco.buscarTodos(`
      SELECT substr(s.criada_em, 12, 2) AS hora, s.fila, COUNT(*) AS emitidas
        FROM senhas s WHERE ${NO_PERIODO} GROUP BY hora, s.fila ORDER BY hora`, de, ate),
    agenda: banco.buscarTodos('SELECT status, COUNT(*) AS total FROM agendamentos WHERE data BETWEEN ? AND ? GROUP BY status', de, ate),
  };
}

/**
 * Só números: nenhum nome de paciente sai daqui (os relatórios continuam valendo depois da anonimização da LGPD).
 * @param {BancoDeDados} banco
 * @param {{ de: string, ate: string }} periodo já conferido por exigirPeriodo
 * @returns {RelatorioDoPeriodo}
 */
function gerarRelatorioDoPeriodo(banco, { de, ate }) {
  return /** @type {RelatorioDoPeriodo} */ ({
    de, ate, ...resumoDoPeriodo(banco, de, ate), ...tabelasPorDiaETipo(banco, de, ate), ...tabelasDosConsultorios(banco, de, ate),
  });
}

module.exports = { gerarRelatorioDoPeriodo, exigirPeriodo };

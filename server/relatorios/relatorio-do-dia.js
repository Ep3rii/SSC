/** @import { BancoDeDados } from '../banco/banco-de-dados' */

const MINUTOS_DE_ESPERA = '(julianday(chamada_em) - julianday(criada_em)) * 1440';

/** @param {BancoDeDados} banco @param {string} data @returns {object} */
function gerarRelatorioDoDia(banco, data) {
  return {
    data,
    porStatus: banco.buscarTodos('SELECT fila, status, COUNT(*) AS total FROM senhas WHERE data = ? GROUP BY fila, status', data),
    espera: banco.buscarTodos(`
      SELECT fila, COUNT(*) AS atendidas, ROUND(AVG(${MINUTOS_DE_ESPERA}), 1) AS espera_media_min, ROUND(MAX(${MINUTOS_DE_ESPERA}), 1) AS espera_max_min
        FROM senhas WHERE data = ? AND chamada_em IS NOT NULL GROUP BY fila`, data),
    porUsuario: banco.buscarTodos(`
      SELECT u.nome, s.fila, COUNT(*) AS chamadas
        FROM senhas s JOIN usuarios u ON u.id = s.chamada_por
       WHERE s.data = ? GROUP BY u.id, s.fila ORDER BY chamadas DESC`, data),
    porHora: banco.buscarTodos(`
      SELECT substr(criada_em, 12, 2) AS hora, fila, COUNT(*) AS emitidas
        FROM senhas WHERE data = ? GROUP BY hora, fila ORDER BY hora`, data),
    agenda: banco.buscarTodos('SELECT status, COUNT(*) AS total FROM agendamentos WHERE data = ? GROUP BY status', data),
  };
}

module.exports = { gerarRelatorioDoDia };

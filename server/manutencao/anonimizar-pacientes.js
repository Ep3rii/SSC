/** @import { BancoDeDados } from '../banco/banco-de-dados' */

/**
 * LGPD: apaga nomes e contatos, mantendo as linhas para os relatórios.
 * @param {BancoDeDados} banco
 * @param {string} dataLimite AAAA-MM-DD; registros anteriores são anonimizados
 * @returns {{ senhas: number, agendamentos: number }}
 */
function anonimizarPacientesAnterioresA(banco, dataLimite) {
  const senhas = banco.executar('UPDATE senhas SET paciente = NULL WHERE data < ? AND paciente IS NOT NULL', dataLimite).alteradas;
  const agendamentos = banco.executar(`UPDATE agendamentos
      SET paciente = 'Anonimizado', telefone = NULL, documento = NULL, observacoes = NULL
    WHERE data < ? AND paciente <> 'Anonimizado'`, dataLimite).alteradas;
  return { senhas, agendamentos };
}

module.exports = { anonimizarPacientesAnterioresA };

/** @import { BancoDeDados } from '../banco/banco-de-dados' */

/**
 * LGPD: apaga nomes e contatos, mantendo as linhas para os relatórios.
 * @param {BancoDeDados} banco
 * @param {string} dataLimite AAAA-MM-DD; registros anteriores são anonimizados
 * @returns {{ senhas: number, agendamentos: number, lista_de_espera: number }}
 */
function anonimizarPacientesAnterioresA(banco, dataLimite) {
  const senhas = banco.executar('UPDATE senhas SET paciente = NULL WHERE data < ? AND paciente IS NOT NULL', dataLimite).alteradas;
  const agendamentos = banco.executar(`UPDATE agendamentos
      SET paciente = 'Anonimizado', telefone = NULL, documento = NULL, observacoes = NULL
    WHERE data < ? AND paciente <> 'Anonimizado'`, dataLimite).alteradas;
  // a lista de espera conta o prazo do encerramento do pedido (encaixado ou desistiu); quem ainda espera continua
  const listaDeEspera = banco.executar(`UPDATE lista_de_espera SET paciente = 'Anonimizado', telefone = NULL, observacoes = NULL
    WHERE situacao <> 'aguardando' AND encerrado_em < ? AND paciente <> 'Anonimizado'`, dataLimite).alteradas;
  return { senhas, agendamentos, lista_de_espera: listaDeEspera };
}

module.exports = { anonimizarPacientesAnterioresA };

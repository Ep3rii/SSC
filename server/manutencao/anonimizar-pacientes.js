/** @import { BancoDeDados } from '../banco/banco-de-dados' */

// O que a anonimização atinge, numa lista só: a contagem da prévia (Configurações, ao reduzir o prazo) usa as mesmas
// condições, e o número mostrado antes é o número apagado depois.
const ALVOS = {
  senhas: { tabela: 'senhas', onde: 'data < ? AND paciente IS NOT NULL', apagar: 'paciente = NULL' },
  agendamentos: {
    tabela: 'agendamentos', onde: "data < ? AND paciente <> 'Anonimizado'",
    apagar: "paciente = 'Anonimizado', telefone = NULL, documento = NULL, observacoes = NULL",
  },
  // a lista de espera conta o prazo do encerramento do pedido (encaixado ou desistiu); quem ainda espera continua
  lista_de_espera: {
    tabela: 'lista_de_espera', onde: "situacao <> 'aguardando' AND encerrado_em < ? AND paciente <> 'Anonimizado'",
    apagar: "paciente = 'Anonimizado', telefone = NULL, observacoes = NULL",
  },
};

/** @typedef {{ senhas: number, agendamentos: number, lista_de_espera: number }} PacientesAtingidos */

/**
 * LGPD: apaga nomes e contatos, mantendo as linhas para os relatórios.
 * @param {BancoDeDados} banco
 * @param {string} dataLimite AAAA-MM-DD; registros anteriores são anonimizados
 * @returns {PacientesAtingidos}
 */
function anonimizarPacientesAnterioresA(banco, dataLimite) {
  const [senhas, agendamentos, listaDeEspera] = Object.values(ALVOS)
    .map(({ tabela, onde, apagar }) => banco.executar(`UPDATE ${tabela} SET ${apagar} WHERE ${onde}`, dataLimite).alteradas);
  return { senhas, agendamentos, lista_de_espera: listaDeEspera };
}

/**
 * Quantos registros a anonimização atingiria com este limite, sem mudar nada.
 * @param {BancoDeDados} banco @param {string} dataLimite AAAA-MM-DD @returns {PacientesAtingidos}
 */
function contarPacientesAnterioresA(banco, dataLimite) {
  const [senhas, agendamentos, listaDeEspera] = Object.values(ALVOS)
    .map(({ tabela, onde }) => banco.contar(`SELECT COUNT(*) AS total FROM ${tabela} WHERE ${onde}`, dataLimite));
  return { senhas, agendamentos, lista_de_espera: listaDeEspera };
}

module.exports = { anonimizarPacientesAnterioresA, contarPacientesAnterioresA };

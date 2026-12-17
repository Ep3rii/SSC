// O que a recepção lê no totem e no painel quando a senha não sai: um texto por motivo, igual no Windows e no Linux.

/**
 * @param {string} motivo nao_encontrada, desligada, sem_papel, com_erro, demorou ou falha
 * @param {string} impressora @param {string} [detalhe] a mensagem técnica, só no motivo "falha"
 * @returns {string}
 */
function textoDoMotivo(motivo, impressora, detalhe = '') {
  const textos = {
    nao_encontrada: `A impressora "${impressora}" não está instalada no computador do totem.`,
    desligada: `A impressora ${impressora} está desligada ou desconectada.`,
    sem_papel: 'A impressora está sem papel.',
    com_erro: `A impressora ${impressora} está com erro: confira a tampa e o papel.`,
    demorou: `A impressora ${impressora} não terminou a impressão. Confira se está ligada.`,
  };
  return textos[/** @type {keyof typeof textos} */ (motivo)] ?? `A impressora ${impressora} não imprimiu: ${detalhe || 'erro desconhecido'}.`.slice(0, 200);
}

module.exports = { textoDoMotivo };

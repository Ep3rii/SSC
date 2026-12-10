// Textos do totem que não dependem da página (testados em unidade).

/** O nome do tipo cadastrado; servidores anteriores à v2.7 não o enviam. @param {{ prioridade: number, tipo_nome?: string | null }} senha @returns {string} */
export const tipoDoAtendimento = ({ prioridade, tipo_nome: nome }) => nome || (prioridade ? 'Atendimento Preferencial' : 'Atendimento Normal');

/** @param {number} pessoas @returns {string} */
export function pessoasAFrente(pessoas) {
  if (pessoas === 0) return 'Você é o próximo!';
  return `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} à sua frente`;
}

/** @param {boolean} comImpressao @returns {string} */
export const tituloDoRodape = (comImpressao) => (comImpressao ? 'Retire sua senha na saída abaixo' : 'Guarde o número da sua senha');

/**
 * Sem impressão, o paciente precisa de mais tempo para memorizar o número; com o QR na tela, para apontar a câmera.
 * @param {boolean} comImpressao @param {boolean} [comQr] @returns {number} segundos
 */
export const segundosNaTelaDaSenha = (comImpressao, comQr = false) => Math.max(comImpressao ? 12 : 20, comQr ? 15 : 0);

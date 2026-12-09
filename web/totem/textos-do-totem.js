// Textos do totem que não dependem da página (testados em unidade).

/** @param {{ prioridade: number }} senha @returns {string} */
export const tipoDoAtendimento = ({ prioridade }) => (prioridade ? 'Atendimento Preferencial' : 'Atendimento Normal');

/** @param {number} pessoas @returns {string} */
export function pessoasAFrente(pessoas) {
  if (pessoas === 0) return 'Você é o próximo!';
  return `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} à sua frente`;
}

/** @param {boolean} comImpressao @returns {string} */
export const tituloDoRodape = (comImpressao) => (comImpressao ? 'Retire sua senha na saída abaixo' : 'Guarde o número da sua senha');

/** Sem impressão, o paciente precisa de mais tempo para memorizar o número. @param {boolean} comImpressao @returns {number} segundos */
export const segundosNaTelaDaSenha = (comImpressao) => (comImpressao ? 12 : 20);

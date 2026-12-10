// Regras dos avisos na TV que não dependem da página (testadas em unidade).

/** Depois de uma chamada, ela fica sozinha na tela por este tempo antes de os avisos voltarem. */
export const INTERVALO_SEM_CHAMADA_MS = 20_000;

/** @param {{ agora: number, ultimaChamadaEm: number, quantos: number }} situacao @returns {boolean} */
export const podeMostrarAvisos = ({ agora, ultimaChamadaEm, quantos }) => quantos > 0 && agora - ultimaChamadaEm >= INTERVALO_SEM_CHAMADA_MS;

/**
 * Qual aviso está na tela, no revezamento que começou há `decorridoMs`: cada um fica a sua duração e,
 * depois do último, volta o primeiro.
 * @param {{ duracao: number }[]} avisos @param {number} decorridoMs @returns {number} a posição do aviso
 */
export function avisoDoMomento(avisos, decorridoMs) {
  const cicloMs = avisos.reduce((soma, { duracao }) => soma + duracao * 1000, 0);
  let restante = decorridoMs % cicloMs;
  for (const [posicao, { duracao }] of avisos.entries()) {
    if (restante < duracao * 1000) return posicao;
    restante -= duracao * 1000;
  }
  return 0;
}

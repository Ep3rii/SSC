// Regras dos avisos na TV que não dependem da página (testadas em unidade).

/** Depois de uma chamada, ela fica sozinha na tela por este tempo antes de os avisos voltarem (o padrão; o gerente muda). */
export const INTERVALO_SEM_CHAMADA_MS = 20_000;
/** Uma rodada passa por todos os avisos; quem tem frequência maior volta nas passadas seguintes. */
const FREQUENCIA_MAXIMA = 3;

/**
 * @param {{ agora: number, ultimaChamadaEm: number, quantos: number, intervaloMs?: number }} situacao
 * @returns {boolean}
 */
export const podeMostrarAvisos = ({ agora, ultimaChamadaEm, quantos, intervaloMs = INTERVALO_SEM_CHAMADA_MS }) => quantos > 0
  && agora - ultimaChamadaEm >= intervaloMs;

/**
 * O aviso vale agora? O fim do horário não entra (das 7h às 12h acaba às 11h59).
 * @param {[string, string][] | null | undefined} horarios null = o dia todo @param {string} horaMinuto HH:MM do relógio da TV
 * @returns {boolean}
 */
export const noHorario = (horarios, horaMinuto) => !horarios || horarios.some(([inicio, fim]) => inicio <= horaMinuto && horaMinuto < fim);

/**
 * A rodada: primeiro todos os avisos, na ordem; depois, de novo, os de frequência 2 ou 3; por fim, os de 3.
 * Assim as repetições ficam espalhadas, e não um aviso grudado no outro.
 * @template {{ frequencia?: number }} T
 * @param {T[]} avisos @returns {T[]}
 */
export function montarRodada(avisos) {
  /** @type {T[]} */
  const rodada = [];
  for (let passada = 1; passada <= FREQUENCIA_MAXIMA; passada += 1) rodada.push(...avisos.filter(({ frequencia = 1 }) => frequencia >= passada));
  return rodada;
}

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

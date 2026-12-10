// Nome da clínica que não cabe: a fonte diminui aos poucos até o texto caber nas linhas que o CSS permite
// (-webkit-line-clamp), sem passar do tamanho mínimo; só daí em diante valem as reticências do CSS.
// Refaz a conta quando a largura muda (janela redimensionada, menu aberto, fonte carregada).

const MAXIMO_DE_PASSOS = 40;
/** @type {WeakSet<HTMLElement>} */
const observados = new WeakSet();

/** @param {HTMLElement} elemento @returns {boolean} */
const transborda = (elemento) => elemento.scrollHeight > elemento.clientHeight + 1 || elemento.scrollWidth > elemento.clientWidth + 1;

/** @param {HTMLElement} elemento @param {number} menor px @returns {void} */
function ajustar(elemento, menor) {
  elemento.style.fontSize = '';
  if (!elemento.clientWidth) return;
  let tamanho = parseFloat(getComputedStyle(elemento).fontSize);
  for (let passo = 0; passo < MAXIMO_DE_PASSOS && tamanho > menor && transborda(elemento); passo += 1) {
    tamanho = Math.max(menor, tamanho - Math.max(0.5, tamanho * 0.05));
    elemento.style.fontSize = `${tamanho}px`;
  }
}

/**
 * Chame depois de trocar o texto do elemento.
 * @param {HTMLElement | null} elemento
 * @param {{ menor?: number }} [opcoes] menor: o menor tamanho de fonte aceito, em px
 * @returns {void}
 */
export function encaixarTexto(elemento, { menor = 12 } = {}) {
  if (!elemento) return;
  ajustar(elemento, menor);
  if (observados.has(elemento)) return;
  observados.add(elemento);
  let largura = elemento.clientWidth;
  // só a largura importa: a altura muda com a própria fonte e não pode reabrir a conta
  new ResizeObserver(() => {
    if (elemento.clientWidth === largura) return;
    largura = elemento.clientWidth;
    ajustar(elemento, menor);
  }).observe(elemento);
  document.fonts?.ready.then(() => ajustar(elemento, menor));
}

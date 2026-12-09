/** @returns {number} tamanho do rem em px: o painel acompanha a escala da tela */
export const tamanhoDoRem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

const MARGEM = 8;
const DISTANCIA_DO_BOTAO = 6;

/**
 * Abre para baixo se couber (ou se houver mais espaço embaixo); senão para cima. Nunca sai da tela.
 * @param {DOMRect} botao
 * @param {HTMLElement} painel
 * @param {{ largura: number, esquerda: number, alturaMinima: number, alturaParaAbrirEmbaixo: number }} medidas
 * @returns {void}
 */
export function posicionarPainelFlutuante(botao, painel, { largura, esquerda, alturaMinima, alturaParaAbrirEmbaixo }) {
  painel.style.width = `${largura}px`;
  painel.style.left = `${Math.max(MARGEM, Math.min(esquerda, window.innerWidth - largura - MARGEM))}px`;
  const abaixo = window.innerHeight - botao.bottom - MARGEM * 2;
  const acima = botao.top - MARGEM * 2;
  const embaixo = abaixo >= alturaParaAbrirEmbaixo || abaixo >= acima;
  painel.style.top = embaixo ? `${botao.bottom + DISTANCIA_DO_BOTAO}px` : '';
  painel.style.bottom = embaixo ? '' : `${window.innerHeight - botao.top + DISTANCIA_DO_BOTAO}px`;
  painel.style.maxHeight = `${Math.max(alturaMinima, embaixo ? abaixo : acima)}px`;
}

/**
 * Tab e setas circulam por uma lista de botões.
 * @param {HTMLElement[]} itens
 * @param {number} passo
 * @returns {void}
 */
export function focarVizinho(itens, passo) {
  const posicao = itens.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  itens[(posicao + passo + itens.length) % itens.length]?.focus();
}

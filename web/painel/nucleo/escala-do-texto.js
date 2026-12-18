// O tamanho-base do painel acompanha o monitor (≈14,5px num notebook 1366x768, 18,5px em Full HD, até 22px em 2K/4K).
// Antes vinha só do tamanho da janela (vw/vh): no zoom de 200% a janela "encolhe" pela metade em pixels CSS, a base
// caía junto e o texto crescia só 1,4 vez. Medido pela tela, em pixels, a base fica igual e o zoom a multiplica por
// inteiro (WCAG 1.4.4); os pontos de quebra do layout, em pixels da janela, continuam trocando para o layout estreito.
// O CSS usa a maior das duas contas (escala-e-login.css): no zoom para menos, vale a da janela, como sempre foi.

/** A barra de abas e de endereço do navegador: a janela maximizada tem cerca de 92% da altura útil da tela. */
const ALTURA_UTIL_DA_JANELA = 0.92;

/**
 * A mesma conta do escala-e-login.css (clamp(13px, min(0.62vw + 7px, 1.25vh + 5px), 22px)), com a tela no lugar da janela.
 * @param {{ largura: number, altura: number }} tela screen.availWidth e availHeight, em pixels CSS sem zoom
 * @returns {number} px
 */
export function baseDoTexto({ largura, altura }) {
  const fluida = Math.min(0.0062 * largura + 7, 0.0125 * altura * ALTURA_UTIL_DA_JANELA + 5);
  return Math.round(Math.min(22, Math.max(13, fluida)) * 100) / 100;
}

/** Aplica na raiz; sem window.screen (testes), fica a regra do CSS. @returns {void} */
export function aplicarEscalaDoTexto() {
  if (!window.screen?.availWidth) return;
  const base = baseDoTexto({ largura: window.screen.availWidth, altura: window.screen.availHeight });
  document.documentElement.style.setProperty('--base-do-texto', `${base}px`);
}

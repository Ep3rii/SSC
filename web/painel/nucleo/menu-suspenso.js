// Botão que abre um painel por cima dele (menu do usuário, modo claro/escuro): fecha com Esc, com um clique
// fora, ao escolher uma opção e quando o menu lateral recolhe.

/**
 * @param {HTMLElement} botao
 * @param {HTMLElement} painel com o atributo hidden enquanto fechado
 * @param {{ aoAbrir?: () => void }} [opcoes] aoAbrir: ex.: abrir o menu lateral recolhido
 * @returns {void}
 */
export function ligarMenuSuspenso(botao, painel, { aoAbrir } = {}) {
  /** @param {boolean} aberto @returns {void} */
  const mostrar = (aberto) => {
    painel.hidden = !aberto;
    botao.setAttribute('aria-expanded', String(aberto));
    if (!aberto) return;
    aoAbrir?.();
    /** @type {HTMLElement | null} */ (painel.querySelector('[aria-checked="true"]') ?? painel.querySelector('button'))?.focus();
  };
  botao.addEventListener('click', () => mostrar(painel.hidden));
  // a ação do item é feita pelo clique delegado (acoes-de-clique.js); aqui o painel só se fecha. O foco volta ao
  // botão: o item escondido levaria o foco para fora, e o menu lateral entenderia que deve recolher
  painel.addEventListener('click', (evento) => {
    if (!(/** @type {HTMLElement} */ (evento.target).closest('button'))) return;
    mostrar(false);
    botao.focus({ preventScroll: true });
  });
  document.addEventListener('click', (evento) => {
    const alvo = /** @type {Node} */ (evento.target);
    if (!painel.hidden && !painel.contains(alvo) && !botao.contains(alvo)) mostrar(false);
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || painel.hidden) return;
    mostrar(false);
    botao.focus();
  });
  botao.closest('.lateral')?.addEventListener('mouseleave', () => mostrar(false));
}

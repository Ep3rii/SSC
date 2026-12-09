/** @import { AcaoDeClique } from '../tipos-do-painel' */

/** @type {Map<string, AcaoDeClique>} */
const acoesRegistradas = new Map();

/**
 * Botões e links com data-acao="nome" chamam a ação registrada com esse nome.
 * @param {Record<string, AcaoDeClique>} acoes
 * @returns {void}
 */
export function registrarAcoes(acoes) {
  for (const [nome, acao] of Object.entries(acoes)) acoesRegistradas.set(nome, acao);
}

/** Um único ouvinte de clique para a página toda, inclusive conteúdo redesenhado. @returns {void} */
export function iniciarAcoesDeClique() {
  document.addEventListener('click', (evento) => {
    const alvo = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-acao]'));
    if (!alvo || /** @type {HTMLButtonElement} */ (alvo).disabled) return;
    const acao = acoesRegistradas.get(alvo.dataset.acao ?? '');
    if (!acao) return;
    evento.preventDefault();
    acao(alvo.dataset, alvo);
  });
}

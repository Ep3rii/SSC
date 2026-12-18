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

/** Ações que ainda esperam o servidor: um segundo clique (duplo clique, mouse com defeito) é ignorado até terminar. */
/** @type {Set<string>} */
const acoesEmAndamento = new Set();

/** Um único ouvinte de clique para a página toda, inclusive conteúdo redesenhado. @returns {void} */
export function iniciarAcoesDeClique() {
  document.addEventListener('click', (evento) => {
    const alvo = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-acao]'));
    if (!alvo || /** @type {HTMLButtonElement} */ (alvo).disabled) return;
    const nome = alvo.dataset.acao ?? '';
    const acao = acoesRegistradas.get(nome);
    if (!acao) return;
    evento.preventDefault();
    if (acoesEmAndamento.has(nome)) return;
    const resultado = acao(alvo.dataset, alvo);
    if (!(resultado instanceof Promise)) return;
    acoesEmAndamento.add(nome);
    alvo.setAttribute('aria-busy', 'true');
    resultado.finally(() => {
      acoesEmAndamento.delete(nome);
      alvo.removeAttribute('aria-busy');
    });
  });
}

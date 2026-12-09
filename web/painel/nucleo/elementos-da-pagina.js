/**
 * Elementos fixos do index.html: faltar um deles é erro de programação, não de uso.
 * @template {HTMLElement} [T=HTMLElement]
 * @param {string} seletor
 * @param {ParentNode} [raiz]
 * @returns {T}
 */
export function elemento(seletor, raiz = document) {
  const encontrado = raiz.querySelector(seletor);
  if (!encontrado) throw new Error(`Elemento não encontrado na página: ${seletor}`);
  return /** @type {T} */ (encontrado);
}

/** @returns {HTMLElement} onde as telas são desenhadas */
export const areaDeConteudo = () => elemento('#conteudo');

/** @param {string} seletor @returns {HTMLInputElement} */
export const campoDeTexto = (seletor) => elemento(seletor);

/** @param {EventTarget | null} alvo @returns {HTMLInputElement} */
export const campoDoEvento = (alvo) => /** @type {HTMLInputElement} */ (alvo);

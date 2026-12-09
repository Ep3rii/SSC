const DADOS_QUE_IDENTIFICAM = ['id', 'data', 'status', 'delta'];

/**
 * Seletor que reencontra o elemento focado depois que a tela é redesenhada.
 * @param {HTMLElement} area
 * @returns {string | null}
 */
export function chaveDoFoco(area) {
  const focado = /** @type {HTMLElement | null} */ (document.activeElement);
  if (!focado || focado === document.body || !area.contains(focado)) return null;
  if (focado.id) return `#${CSS.escape(focado.id)}`;
  if (focado.dataset.para) return `[data-para="${CSS.escape(focado.dataset.para)}"]`;
  if (!focado.dataset.acao) return null;
  const extras = DADOS_QUE_IDENTIFICAM.filter((dado) => focado.dataset[dado] !== undefined)
    .map((dado) => `[data-${dado}="${CSS.escape(focado.dataset[dado] ?? '')}"]`).join('');
  return `[data-acao="${CSS.escape(focado.dataset.acao)}"]${extras}`;
}

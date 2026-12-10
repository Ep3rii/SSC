// Modo claro ou escuro. As cores dos dois modos vêm de /aparencia.css: html[data-tema="escuro"] escurece;
// sem data-tema, a tela segue o sistema (prefers-color-scheme). TV e totem recebem o modo das Configurações;
// no painel, cada pessoa escolhe e a escolha fica guardada no computador.

const CHAVE_DO_PAINEL = 'ssc_tema';
const MODOS = ['automatico', 'claro', 'escuro'];

/** @param {string} modo 'automatico' | 'claro' | 'escuro' @returns {void} */
export function aplicarModo(modo) {
  if (modo === 'claro' || modo === 'escuro') document.documentElement.dataset.tema = modo;
  else delete document.documentElement.dataset.tema;
}

/** @returns {string} a escolha guardada neste computador (padrão: automático) */
export function modoDoPainel() {
  const guardado = localStorage.getItem(CHAVE_DO_PAINEL) ?? '';
  return MODOS.includes(guardado) ? guardado : 'automatico';
}

/** @param {string} modo @returns {void} */
export function escolherModoDoPainel(modo) {
  const valido = MODOS.includes(modo) ? modo : 'automatico';
  localStorage.setItem(CHAVE_DO_PAINEL, valido);
  aplicarModo(valido);
}

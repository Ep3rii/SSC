// Cor escolhida para o tipo de senha (painel, totem e TV). O servidor já limita às cores da lista
// (server/tipos-de-senha/cores-dos-tipos.js); aqui só #RRGGBB entra num atributo style.
const COR_VALIDA = /^#[0-9A-F]{6}$/i;

/** @param {string | null | undefined} cor @returns {string} a própria cor, se for #RRGGBB; senão vazio */
export const corDoTipoValida = (cor) => (cor && COR_VALIDA.test(cor) ? cor : '');

/**
 * Sem cor escolhida, vale a classe do elemento (azul nos comuns, destaque nos preferenciais).
 * @param {string | null | undefined} cor
 * @param {string} [propriedade] ex.: background, color ou uma variável CSS
 * @returns {string} atributo style pronto (com espaço antes) ou vazio
 */
export const estiloDaCorDoTipo = (cor, propriedade = 'background') => (corDoTipoValida(cor) ? ` style="${propriedade}:${cor}"` : '');

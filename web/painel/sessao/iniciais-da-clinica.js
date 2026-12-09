/**
 * Selo do menu recolhido quando a clínica tem logo: um logo largo ficaria ilegível no espaço de um ícone.
 * Artigos e preposições ("de", "da") e sinais ficam de fora.
 * @param {string} nome
 * @returns {string} até duas letras maiúsculas
 */
export function iniciaisDaClinica(nome) {
  const palavras = nome.split(/[^\p{L}]+/u).filter((palavra) => palavra.length > 2);
  if (!palavras.length) return 'SSC';
  return palavras.slice(0, 2).map((palavra) => palavra[0]).join('').toUpperCase();
}

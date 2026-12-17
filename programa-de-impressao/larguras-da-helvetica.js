// Larguras das letras da Helvetica e da Helvetica Bold (fontes padrão do PDF, sem embutir arquivo de fonte), em
// milésimos do tamanho da fonte, para os caracteres de 32 (espaço) a 126 (~). Fonte: as métricas AFM da Adobe.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const NEGRITO = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

/**
 * Largura de um texto em milésimos do tamanho da fonte. Letras acentuadas medem como a letra sem acento.
 * @param {string} texto @param {boolean} negrito @returns {number}
 */
function larguraNaHelvetica(texto, negrito) {
  const tabela = negrito ? NEGRITO : REGULAR;
  let total = 0;
  for (const letra of texto.normalize('NFD').replace(/[̀-ͯ]/g, '')) {
    const codigo = letra.codePointAt(0) ?? 32;
    total += codigo >= 32 && codigo <= 126 ? tabela[codigo - 32] : 556;
  }
  return total;
}

module.exports = { larguraNaHelvetica };

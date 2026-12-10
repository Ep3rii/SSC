// Cor automática dos tipos de senha: o primeiro tipo comum e o primeiro preferencial sem cor continuam com as
// cores da paleta da clínica (azul e destaque). Os outros sem cor recebem, em ordem, a próxima cor da lista
// que nenhum tipo ativo usa; com a lista toda em uso, ela recomeça, sem repetir a do tipo anterior.
const { CORES_DOS_TIPOS } = require('./cores-dos-tipos');

const LISTA = CORES_DOS_TIPOS.map(({ cor }) => cor);
/** As cores da lista que equivalem às da paleta padrão: ficam "em uso" pelo Normal e pelo Preferencial. */
const [AZUL, VERDE] = LISTA;

/**
 * @param {{ id: number, preferencial: number | boolean, cor: string | null }[]} tipos ativos, na ordem do totem
 * @returns {Map<number, string>} id → cor a gravar, só dos que estão sem cor e não são o padrão do seu grupo
 */
function coresAutomaticas(tipos) {
  const usadas = new Set(tipos.map(({ cor }) => cor).filter(Boolean));
  const padroes = { comum: false, preferencial: false };
  /** @type {Map<number, string>} */
  const escolhidas = new Map();
  let anterior = '';
  let volta = 0;
  for (const { id, preferencial, cor } of tipos) {
    if (cor) continue;
    const grupo = preferencial ? 'preferencial' : 'comum';
    if (!padroes[grupo]) {
      padroes[grupo] = true;
      usadas.add(preferencial ? VERDE : AZUL);
      continue;
    }
    const livre = LISTA.find((opcao) => !usadas.has(opcao));
    const escolhida = livre ?? proximaDaVolta(volta++, anterior);
    usadas.add(escolhida);
    escolhidas.set(id, escolhida);
    anterior = escolhida;
  }
  return escolhidas;
}

/** @param {number} posicao @param {string} anterior @returns {string} a cor da lista na posição, ou a seguinte se repetir a anterior */
function proximaDaVolta(posicao, anterior) {
  const cor = LISTA[posicao % LISTA.length];
  return cor === anterior ? LISTA[(posicao + 1) % LISTA.length] : cor;
}

module.exports = { coresAutomaticas };

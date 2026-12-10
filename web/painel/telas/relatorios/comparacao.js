// Comparação de cada indicador com o período anterior do mesmo tamanho (o servidor manda os dois).

/** @typedef {'menor' | 'maior' | null} MelhorQuando menor: espera, faltas; maior: finalizadas; null: só informa */
/** @typedef {{ texto: string, sentido: 'melhor' | 'pior' | 'neutra', titulo: string }} Variacao */

/**
 * @param {number | null} atual @param {number | null} anterior @param {MelhorQuando} melhorQuando
 * @returns {Variacao | null} null sem base para comparar (antes era zero ou não havia o número)
 */
export function variacao(atual, anterior, melhorQuando) {
  if (atual === null || anterior === null || anterior === undefined || anterior === 0) return null;
  const percentual = Math.round(((atual - anterior) / anterior) * 100);
  const titulo = `antes: ${String(anterior).replace('.', ',')}`;
  if (percentual === 0) return { texto: '= igual', sentido: 'neutra', titulo };
  const subiu = percentual > 0;
  const sentido = !melhorQuando ? 'neutra' : (subiu === (melhorQuando === 'maior') ? 'melhor' : 'pior');
  return { texto: `${subiu ? '▲' : '▼'} ${Math.abs(percentual)}%`, sentido, titulo };
}

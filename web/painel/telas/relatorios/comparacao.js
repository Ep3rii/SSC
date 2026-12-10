// Comparação de cada número com o período anterior do mesmo tamanho, em palavras e sem julgamento ("7 a mais que
// ontem", "Espera 5 min menor que ontem"): a tela resume o que aconteceu, não avalia desempenho.
import { formatarTempo } from './tempos.js';

/** @typedef {'minutos' | 'porcento' | undefined} FormatoDoNumero */
/** @typedef {{ que: string, de: string, legenda: string }} ReferenciaDaComparacao "que ontem", "de ontem" */

/** @param {number} valor @param {FormatoDoNumero} formato @returns {string} */
export const numeroFormatado = (valor, formato) => {
  if (formato === 'minutos') return formatarTempo(valor);
  if (formato === 'porcento') return `${valor}%`;
  return String(valor).replace('.', ',');
};

/**
 * @param {{ de: string, ate: string }} periodo o escolhido @param {string} hoje AAAA-MM-DD
 * @returns {ReferenciaDaComparacao}
 */
export function referenciaDaComparacao({ de, ate }, hoje) {
  if (de === ate) {
    const ehHoje = de === hoje;
    return {
      que: ehHoje ? 'que ontem' : 'que o dia anterior', de: ehHoje ? 'de ontem' : 'do dia anterior',
      legenda: 'Comparação com o dia anterior, usando os mesmos filtros.',
    };
  }
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000) + 1;
  return { que: 'que o período anterior', de: 'do período anterior', legenda: `Comparação com os ${dias} dias anteriores, usando os mesmos filtros.` };
}

/**
 * @param {number | null} atual @param {number | null | undefined} anterior
 * @param {{ formato?: FormatoDoNumero, curto?: string }} medida curto: o nome no texto do tempo ("Espera")
 * @param {ReferenciaDaComparacao} referencia
 * @returns {string}
 */
export function textoDaComparacao(atual, anterior, { formato, curto }, referencia) {
  if (atual === null || anterior === null || anterior === undefined) return 'Sem dados anteriores';
  const diferenca = Math.round((atual - anterior) * 10) / 10;
  if (formato === 'minutos') return comparacaoDeTempo(diferenca, curto ?? 'Tempo', referencia);
  const mais = diferenca > 0;
  if (diferenca === 0) return `Mesmo número ${referencia.de}`;
  const quanto = formato === 'porcento' ? `${Math.abs(diferenca)} pontos` : String(Math.abs(diferenca)).replace('.', ',');
  return `${quanto} a ${mais ? 'mais' : 'menos'} ${referencia.que}`;
}

/** @param {number} diferenca em minutos @param {string} curto ex.: "Espera" @param {ReferenciaDaComparacao} referencia @returns {string} */
function comparacaoDeTempo(diferenca, curto, referencia) {
  if (Math.abs(diferenca) < 1 / 60) return `Mesmo tempo ${referencia.de}`;
  return `${curto} ${formatarTempo(Math.abs(diferenca))} ${diferenca > 0 ? 'maior' : 'menor'} ${referencia.que}`;
}

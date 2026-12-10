// Comparação de cada indicador com o período anterior do mesmo tamanho (o servidor manda os dois), e a meta da
// clínica: a cor de alerta só aparece quando há meta e o número passa dela.
import { formatarTempo } from './tempos.js';

/** @typedef {'menor' | 'maior' | null} MelhorQuando menor: espera, faltas; maior: finalizadas; null: só informa */
/** @typedef {'minutos' | 'porcento' | undefined} FormatoDoNumero */
/** @typedef {{ texto: string, sentido: 'melhor' | 'pior' | 'neutra', titulo: string }} Variacao */

/** @param {number} valor @param {FormatoDoNumero} formato @returns {string} */
export const numeroFormatado = (valor, formato) => {
  if (formato === 'minutos') return formatarTempo(valor);
  if (formato === 'porcento') return `${valor}%`;
  return String(valor).replace('.', ',');
};

/** @param {number} diferenca @param {FormatoDoNumero} formato @returns {string} ex.: "+6 min", "−2" */
const diferencaFormatada = (diferenca, formato) => `${diferenca > 0 ? '+' : '−'}${numeroFormatado(Math.abs(diferenca), formato)}`;

/** @param {boolean} subiu @param {MelhorQuando} melhorQuando @returns {Variacao['sentido']} */
const sentidoDa = (subiu, melhorQuando) => (!melhorQuando ? 'neutra' : (subiu === (melhorQuando === 'maior') ? 'melhor' : 'pior'));

/**
 * @param {number | null} atual @param {number | null | undefined} anterior @param {MelhorQuando} melhorQuando @param {FormatoDoNumero} [formato]
 * @returns {Variacao | null} null sem base para comparar (não havia o número antes, ou não há agora)
 */
export function variacao(atual, anterior, melhorQuando, formato) {
  if (atual === null || anterior === null || anterior === undefined) return null;
  const titulo = `antes: ${numeroFormatado(anterior, formato)}`;
  const diferenca = Math.round((atual - anterior) * 10) / 10;
  if (diferenca === 0) return { texto: '= igual ao anterior', sentido: 'neutra', titulo };
  const subiu = diferenca > 0;
  const seta = subiu ? '▲' : '▼';
  // taxa (%) compara em pontos; de zero não há percentual
  if (formato === 'porcento') return { texto: `${seta} ${Math.abs(diferenca)} pontos`, sentido: sentidoDa(subiu, melhorQuando), titulo };
  if (anterior === 0) return { texto: `${seta} ${diferencaFormatada(diferenca, formato)} (antes: 0)`, sentido: sentidoDa(subiu, melhorQuando), titulo };
  const percentual = Math.abs(Math.round((diferenca / anterior) * 100));
  return { texto: `${seta} ${percentual}% (${diferencaFormatada(diferenca, formato)})`, sentido: sentidoDa(subiu, melhorQuando), titulo };
}

/**
 * @param {number | null} valor @param {number | null} meta @param {FormatoDoNumero} formato
 * @returns {{ situacao: 'acima' | 'dentro', texto: string } | null} null sem meta definida (ou sem número)
 */
export function avaliarMeta(valor, meta, formato) {
  if (valor === null || meta === null) return null;
  const alvo = formato === 'minutos' ? `${meta} min` : numeroFormatado(meta, formato);
  return valor > meta ? { situacao: 'acima', texto: `Acima da meta (${alvo})` } : { situacao: 'dentro', texto: `Dentro da meta (${alvo})` };
}

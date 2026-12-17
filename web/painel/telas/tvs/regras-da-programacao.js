// Programação dos avisos das TVs, sem depender da página (testadas em unidade): o resumo de cada aviso,
// os avisos de uma TV e o tempo da rodada de hoje.
/** @import { AvisoDaTv } from '../../tipos-do-painel' */

export const NOMES_DOS_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_UTEIS = [1, 2, 3, 4, 5];

/** @param {string} hora HH:MM @returns {string} ex.: "7h", "7h30" */
const horaCurta = (hora) => {
  const [horas, minutos] = hora.split(':');
  return `${Number(horas)}h${minutos === '00' ? '' : minutos}`;
};

/** @param {number[] | null} dias @returns {string} ex.: "Todos os dias", "Seg a sex", "Seg, qua e sex" */
export function textoDosDias(dias) {
  if (!dias) return 'Todos os dias';
  if (dias.length === DIAS_UTEIS.length && DIAS_UTEIS.every((dia) => dias.includes(dia))) return 'Seg a sex';
  const nomes = dias.map((dia) => NOMES_DOS_DIAS[dia]);
  return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
}

/** @param {[string, string][] | null} horarios @returns {string} ex.: "o dia todo", "7h–12h e 13h–17h" */
export function textoDosHorarios(horarios) {
  if (!horarios) return 'o dia todo';
  const faixas = horarios.map(([inicio, fim]) => `${horaCurta(inicio)}–${horaCurta(fim)}`);
  return faixas.length === 1 ? faixas[0] : `${faixas.slice(0, -1).join(', ')} e ${faixas.at(-1)}`;
}

/** @param {Pick<AvisoDaTv, 'dias' | 'horarios' | 'frequencia'>} aviso @returns {string} ex.: "Seg a sex, 7h–12h · 2× por rodada" */
export function resumoDaProgramacao({ dias, horarios, frequencia }) {
  const vezes = frequencia > 1 ? ` · ${frequencia}× por rodada` : '';
  return `${textoDosDias(dias)}, ${textoDosHorarios(horarios)}${vezes}`;
}

/** @param {AvisoDaTv[]} avisos @param {number | null} tvId null = a lista inteira @returns {AvisoDaTv[]} os que aparecem naquela TV */
export const avisosDaTv = (avisos, tvId) => (tvId === null ? avisos : avisos.filter(({ tvs }) => !tvs || tvs.includes(tvId)));

/**
 * No ar hoje: ativo, no período e no dia da semana (o horário muda ao longo do dia e fica no resumo).
 * @param {AvisoDaTv} aviso @param {string} hoje AAAA-MM-DD @param {number} diaDaSemana 0 = domingo @returns {boolean}
 */
export const noArHoje = ({ ativo, inicio, fim, dias }, hoje, diaDaSemana) => Boolean(ativo)
  && (!inicio || inicio <= hoje) && (!fim || fim >= hoje) && (!dias || dias.includes(diaDaSemana));

/**
 * A rodada de hoje: cada aviso no ar conta a sua duração tantas vezes quanto a frequência.
 * @param {AvisoDaTv[]} avisos @param {string} hoje @param {number} diaDaSemana @returns {{ quantos: number, segundos: number }}
 */
export function rodadaDeHoje(avisos, hoje, diaDaSemana) {
  const noAr = avisos.filter((aviso) => noArHoje(aviso, hoje, diaDaSemana));
  return { quantos: noAr.length, segundos: noAr.reduce((soma, { duracao, frequencia }) => soma + duracao * frequencia, 0) };
}

/** @param {number} segundos @returns {string} ex.: "45 s", "2 min 30 s" */
export function duracaoPorExtenso(segundos) {
  if (segundos < 60) return `${segundos} s`;
  const resto = segundos % 60;
  return `${Math.floor(segundos / 60)} min${resto ? ` ${resto} s` : ''}`;
}

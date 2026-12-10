// Tempos dos Relatórios por extenso: "58 min 6 s" em vez de "58,1 min" (que pede uma conta para entender).

// Espaço fixo entre o número e a unidade: num cartão estreito, "26 min 30 s" quebra em "26 min / 30 s", nunca com o "s" sozinho.
/** @param {number} numero @param {string} unidade @returns {string} */
const parte = (numero, unidade) => `${numero}\u00a0${unidade}`;

/** @param {number} minutos @returns {string} ex.: "45 s", "58 min 6 s", "1 h 5 min" */
export function formatarTempo(minutos) {
  const segundos = Math.round(minutos * 60);
  if (segundos < 60) return parte(segundos, 's');
  const [horas, restoEmMinutos, restoEmSegundos] = [Math.floor(segundos / 3600), Math.floor((segundos % 3600) / 60), segundos % 60];
  if (horas) return restoEmMinutos ? `${parte(horas, 'h')} ${parte(restoEmMinutos, 'min')}` : parte(horas, 'h');
  return restoEmSegundos ? `${parte(restoEmMinutos, 'min')} ${parte(restoEmSegundos, 's')}` : parte(restoEmMinutos, 'min');
}

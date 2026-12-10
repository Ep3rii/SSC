// Tempos dos Relatórios por extenso: "58 min 6 s" em vez de "58,1 min" (que pede uma conta para entender).

/** @param {number} minutos @returns {string} ex.: "45 s", "58 min 6 s", "1 h 5 min" */
export function formatarTempo(minutos) {
  const segundos = Math.round(minutos * 60);
  if (segundos < 60) return `${segundos} s`;
  const [horas, restoEmMinutos, restoEmSegundos] = [Math.floor(segundos / 3600), Math.floor((segundos % 3600) / 60), segundos % 60];
  if (horas) return restoEmMinutos ? `${horas} h ${restoEmMinutos} min` : `${horas} h`;
  return restoEmSegundos ? `${restoEmMinutos} min ${restoEmSegundos} s` : `${restoEmMinutos} min`;
}

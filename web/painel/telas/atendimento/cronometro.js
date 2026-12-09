import { instanteDe } from '../../../shared/formatos-de-data.js';

/** Tempo desde a chamada da senha atual, atualizado a cada segundo. @returns {void} */
export function atualizarCronometro() {
  const mostrador = document.getElementById('cronometro');
  if (!mostrador?.dataset.desde) return;
  const segundos = Math.max(0, Math.floor((Date.now() - instanteDe(mostrador.dataset.desde)) / 1000));
  const horas = Math.floor(segundos / 3600);
  const minutosESegundos = `${String(Math.floor((segundos % 3600) / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
  mostrador.textContent = horas ? `${horas}:${minutosESegundos}` : minutosESegundos;
}

// Faixa no topo do painel, só para o administrador: a cópia do backup falhou ou está atrasada, ou um disco está
// quase cheio. Confere ao entrar e a cada hora (o painel fica aberto o dia todo).
/** @import { AlertaDoBackup } from '../tipos-do-painel' */
import { chamarApi } from '../../shared/cliente-da-api.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { usuarioTemPerfil } from '../nucleo/estado-do-painel.js';

const CONFERIR_A_CADA_MS = 60 * 60 * 1000;
/** @type {ReturnType<typeof setInterval> | undefined} */
let conferencia;

/** @param {AlertaDoBackup[]} [alertas] já buscados (ex.: pela seção Backups) @returns {Promise<void>} */
export async function mostrarAvisoDeBackup(alertas) {
  const faixa = elemento('#faixa-backup');
  const lista = alertas ?? (usuarioTemPerfil('admin') ? await /** @type {Promise<AlertaDoBackup[]>} */ (chamarApi('/admin/backups/alertas')).catch(() => []) : []);
  faixa.classList.toggle('oculto', !lista.length);
  if (!lista.length) return;
  faixa.innerHTML = `<p><strong>Backup:</strong> ${lista.map(({ mensagem }) => escaparHtml(mensagem)).join(' ')}</p>
    <div class="acoes-da-faixa"><button class="btn pequeno secundario" data-acao="aba" data-id="config">Ver backups</button></div>`;
}

/** @returns {void} */
export function vigiarBackup() {
  clearInterval(conferencia);
  mostrarAvisoDeBackup();
  if (usuarioTemPerfil('admin')) conferencia = setInterval(() => mostrarAvisoDeBackup(), CONFERIR_A_CADA_MS);
}

/** @returns {void} */
export function esconderAvisoDeBackup() {
  clearInterval(conferencia);
  elemento('#faixa-backup').classList.add('oculto');
}

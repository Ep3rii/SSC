/** @import { ConsultaEmConflito } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';

/** @param {ConsultaEmConflito[]} conflitos @returns {string} */
export const listaDeConflitos = (conflitos) => `
      <ul class="lista-de-conflitos">${conflitos.map(({ data, hora, profissional_nome: profissional, paciente }) => `
        <li><strong>${escaparHtml(dataBrasileira(data))} às ${escaparHtml(hora)}</strong> · ${escaparHtml(profissional || 'Sem profissional')} · ${escaparHtml(paciente)}</li>`).join('')}
      </ul>`;

/**
 * Feriado ou bloqueio novo sobre consultas já marcadas: a clínica remarca; nada é desmarcado sozinho.
 * Abre depois que a janela atual fecha (ela fecha ao terminar a confirmação).
 * @param {ConsultaEmConflito[]} conflitos @param {string} motivo ex.: "Este bloqueio"
 * @returns {void}
 */
export function avisarConflitos(conflitos, motivo) {
  if (!conflitos.length) return;
  setTimeout(() => abrirJanela({
    titulo: conflitos.length === 1 ? 'Uma consulta precisa ser remarcada' : `${conflitos.length} consultas precisam ser remarcadas`,
    ok: 'Entendi', semCancelar: true, largo: true,
    corpo: `<p>${escaparHtml(motivo)} atinge consultas já marcadas. Elas continuam na agenda: avise os pacientes e remarque.</p>${listaDeConflitos(conflitos)}`,
    aoConfirmar: async () => {},
  }));
}

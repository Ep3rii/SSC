// Cadastro do profissional › Horário de atendimento: o da clínica (padrão) ou um próprio, com os dias da semana
// e até dois intervalos por dia (ex.: 08:00 às 12:00 e 14:00 às 18:00). O servidor confere e guarda.
/** @import { ConfiguracaoPublica, DadosDoFormulario, Profissional } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';

/** Segunda primeiro, como a clínica pensa a semana. [dia da semana, nome, abreviação] */
/** @type {[number, string, string][]} */
const DIAS = [[1, 'Segunda', 'seg'], [2, 'Terça', 'ter'], [3, 'Quarta', 'qua'], [4, 'Quinta', 'qui'], [5, 'Sexta', 'sex'], [6, 'Sábado', 'sáb'], [0, 'Domingo', 'dom']];
const INTERVALOS_NA_TELA = 2;

/** @typedef {Record<string, [string, string][]>} HorarioProprio */

/** @param {HorarioProprio | null | undefined} horario @returns {string} ex.: "ter, qui" ou "Horário da clínica" */
export function resumoDoHorario(horario) {
  if (!horario) return 'Horário da clínica';
  return DIAS.filter(([dia]) => horario[String(dia)]).map(([, , abreviacao]) => abreviacao).join(', ');
}

/** @param {number} dia @param {[string, string][] | undefined} intervalos @param {ConfiguracaoPublica} clinica @returns {string} */
function linhaDoDia(dia, intervalos, clinica) {
  const [nome] = DIAS.filter(([cada]) => cada === dia).map(([, nomeDoDia]) => nomeDoDia);
  const campo = (/** @type {number} */ posicao, /** @type {0 | 1} */ ponta) => {
    const padrao = posicao === 0 && !intervalos ? [clinica.agenda_inicio ?? '08:00', clinica.agenda_fim ?? '18:00'][ponta] : '';
    const valor = intervalos?.[posicao]?.[ponta] ?? padrao;
    return `<input type="time" step="300" name="${ponta ? 'fim' : 'ini'}_${dia}_${posicao}" value="${escaparHtml(valor)}" aria-label="${nome}, ${ponta ? 'até' : 'das'} (intervalo ${posicao + 1})">`;
  };
  const pares = Array.from({ length: INTERVALOS_NA_TELA }, (_, posicao) => `<span class="intervalo">${campo(posicao, 0)}<span>às</span>${campo(posicao, 1)}</span>`);
  return `
        <div class="dia-do-horario${intervalos ? '' : ' desligado'}" data-dia="${dia}">
          <label class="linha-check"><input type="checkbox" name="dia_${dia}" ${intervalos ? 'checked' : ''}> ${nome}</label>
          ${pares.join('<span class="e-tambem">e</span>')}
        </div>`;
}

/** @param {Profissional | null} profissional @param {ConfiguracaoPublica} clinica @returns {string} */
export function camposDoHorario(profissional, clinica) {
  const horario = profissional?.horario ?? null;
  const daClinica = `${clinica.agenda_inicio ?? '07:00'} às ${clinica.agenda_fim ?? '18:00'}`;
  return `
      <fieldset class="horario-do-profissional"><legend>Horário de atendimento</legend>
        <label class="linha-check"><input type="radio" name="tipo_horario" value="clinica" ${horario ? '' : 'checked'}> O da clínica (${escaparHtml(daClinica)}, todos os dias)</label>
        <label class="linha-check"><input type="radio" name="tipo_horario" value="proprio" ${horario ? 'checked' : ''}> Horário próprio</label>
        <div class="dias-do-horario" ${horario ? '' : 'hidden'}>
          ${DIAS.map(([dia]) => linhaDoDia(dia, horario?.[String(dia)], clinica)).join('')}
          <p class="dica">A agenda oferece os horários dos intervalos marcados. Nos dias desmarcados, o profissional não atende;
            no dia em que atende, ainda é possível marcar um encaixe fora dos intervalos. O segundo intervalo é opcional.</p>
        </div>
      </fieldset>`;
}

/** @param {DadosDoFormulario} dados os da janela @returns {HorarioProprio | null} null = o da clínica */
export function lerHorario(dados) {
  if (dados.tipo_horario !== 'proprio') return null;
  /** @type {HorarioProprio} */
  const horario = {};
  for (const [dia] of DIAS) {
    if (dados[`dia_${dia}`] !== true) continue;
    const intervalos = Array.from({ length: INTERVALOS_NA_TELA }, (_, posicao) => [String(dados[`ini_${dia}_${posicao}`] ?? ''), String(dados[`fim_${dia}_${posicao}`] ?? '')])
      .filter(([inicio, fim]) => inicio && fim);
    if (intervalos.length) horario[String(dia)] = /** @type {[string, string][]} */ (intervalos);
  }
  return horario;
}

/** O horário próprio aparece só quando escolhido; o dia desmarcado fica apagado. @returns {void} */
export function ligarCamposDoHorario() {
  const fieldset = /** @type {HTMLElement | null} */ (document.querySelector('#modal .horario-do-profissional'));
  if (!fieldset) return;
  fieldset.addEventListener('change', (evento) => {
    const campo = /** @type {HTMLInputElement} */ (evento.target);
    if (campo.name === 'tipo_horario') /** @type {HTMLElement} */ (fieldset.querySelector('.dias-do-horario')).hidden = campo.value !== 'proprio';
    if (campo.name.startsWith('dia_')) campo.closest('.dia-do-horario')?.classList.toggle('desligado', !campo.checked);
  });
}

// Janela do aviso: quando ele aparece (dias da semana e horários) e quantas vezes por rodada.
/** @import { AvisoDaTv, DadosDoFormulario } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { NOMES_DOS_DIAS } from './regras-da-programacao.js';

const HORARIOS_POR_AVISO = 3;

/** @param {AvisoDaTv | null} aviso @returns {string} */
function camposDosDias(aviso) {
  const marcados = aviso?.dias ?? [0, 1, 2, 3, 4, 5, 6];
  return `
      <fieldset class="dias-do-aviso">
        <legend>Dias da semana</legend>
        <div class="escolha-de-dias">${NOMES_DOS_DIAS.map((nome, dia) => `
          <label class="linha-check"><input type="checkbox" name="dia_${dia}" ${marcados.includes(dia) ? 'checked' : ''}> ${nome}</label>`).join('')}
        </div>
      </fieldset>`;
}

/** @param {[string, string] | undefined} faixa @param {number} posicao @returns {string} */
const linhaDoHorario = (faixa, posicao) => `
          <div class="linha-do-horario">
            <label>Das <input type="time" name="horario_${posicao}_inicio" value="${escaparHtml(faixa?.[0] ?? '')}"></label>
            <label>às <input type="time" name="horario_${posicao}_fim" value="${escaparHtml(faixa?.[1] ?? '')}"></label>
          </div>`;

/** @param {AvisoDaTv | null} aviso @returns {string} */
function camposDosHorarios(aviso) {
  const comHorario = Boolean(aviso?.horarios);
  return `
      <fieldset class="horarios-do-aviso">
        <legend>Horário</legend>
        <label class="linha-check"><input type="radio" name="quando" value="dia_todo" ${comHorario ? '' : 'checked'}> O dia todo</label>
        <label class="linha-check"><input type="radio" name="quando" value="horarios" ${comHorario ? 'checked' : ''}> Só nestes horários (até ${HORARIOS_POR_AVISO}):</label>
        <div class="lista-de-horarios">${Array.from({ length: HORARIOS_POR_AVISO }, (_, posicao) => linhaDoHorario(aviso?.horarios?.[posicao], posicao)).join('')}
        </div>
      </fieldset>`;
}

/** @param {AvisoDaTv | null} aviso @returns {string} */
const campoDaFrequencia = (aviso) => `
      <label>Quantas vezes por rodada
        <select name="frequencia">${[1, 2, 3].map((vezes) => `<option value="${vezes}" ${(aviso?.frequencia ?? 1) === vezes ? 'selected' : ''}>${vezes === 1 ? '1 vez' : `${vezes} vezes`}</option>`).join('')}</select>
        <span class="dica">Na rodada, todos aparecem uma vez; os de 2 ou 3 voltam depois, espalhados.</span>
      </label>`;

/** @param {AvisoDaTv | null} aviso @returns {string} */
export const camposDaProgramacao = (aviso) => `${camposDosDias(aviso)}${camposDosHorarios(aviso)}${campoDaFrequencia(aviso)}`;

/** @param {DadosDoFormulario} dados @returns {[string, string][] | null} */
function horariosEscolhidos(dados) {
  if (dados.quando !== 'horarios') return null;
  const faixas = Array.from({ length: HORARIOS_POR_AVISO }, (_, posicao) => [dados[`horario_${posicao}_inicio`], dados[`horario_${posicao}_fim`]])
    .filter(([inicio, fim]) => inicio || fim)
    .map(([inicio, fim]) => /** @type {[string, string]} */ ([String(inicio ?? ''), String(fim ?? '')]));
  if (!faixas.length) throw new Error('Preencha pelo menos um horário, ou marque "O dia todo".');
  return faixas;
}

/**
 * @param {DadosDoFormulario} dados os campos da janela
 * @returns {{ dias: number[], horarios: [string, string][] | null, frequencia: number }} todos os dias marcados viram "todos" no servidor
 */
export function lerProgramacao(dados) {
  const dias = NOMES_DOS_DIAS.map((_, dia) => dia).filter((dia) => dados[`dia_${dia}`] === true);
  if (!dias.length) throw new Error('Marque pelo menos um dia da semana.');
  return { dias, horarios: horariosEscolhidos(dados), frequencia: Number(dados.frequencia) || 1 };
}

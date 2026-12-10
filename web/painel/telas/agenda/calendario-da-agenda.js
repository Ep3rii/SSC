/** @import { Agendamento, DiaSemAtendimentoNoPeriodo, Profissional } from '../../tipos-do-painel' */
import { DIAS_DA_SEMANA, MESES, deIso, diasDaGrade, mesmoDiaEm, paraIso, somarDias, ultimoDiaDoMes } from '../../componentes/datas-iso.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { desenharIcone } from '../../nucleo/icones.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { descricaoDoDiaSemAtendimento } from './indisponibilidades-da-agenda.js';

const ANOS_ANTES_NO_SELETOR = 4;
const ANOS_NO_SELETOR = 12;

/** @param {string} iso @returns {string} ex.: "sexta-feira, 4 de dezembro" */
export const diaPorExtenso = (iso) => (/** @type {Date} */ (deIso(iso))).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * @param {Date} dia @param {Date} mesVisivel
 * @param {{ hoje: boolean, escolhido: boolean, semAtendimento: boolean, foraDoHorario: boolean }} marcas
 * @returns {string}
 */
function classesDoDia(dia, mesVisivel, { hoje, escolhido, semAtendimento, foraDoHorario }) {
  return ['dia', dia.getMonth() !== mesVisivel.getMonth() && 'fora', hoje && 'hoje', escolhido && 'selecionado', dia.getDay() === 0 && 'domingo',
    semAtendimento && 'sem-atendimento', foraDoHorario && 'fora-do-horario'].filter(Boolean).join(' ');
}

/**
 * Com um profissional filtrado que tem horário próprio, os dias da semana em que ele não atende.
 * @param {Profissional | null} profissional @param {Date} dia @returns {boolean}
 */
const profissionalNaoAtende = (profissional, dia) => Boolean(profissional?.horario && !profissional.horario[String(dia.getDay())]);

/** @param {string | null} feriado @param {Profissional | null} profissionalQueNaoAtende @returns {string} complemento do rótulo do dia */
function motivoSemAtendimento(feriado, profissionalQueNaoAtende) {
  if (feriado) return `, sem atendimento: ${escaparHtml(feriado)}`;
  return profissionalQueNaoAtende ? `, ${escaparHtml(profissionalQueNaoAtende.nome)} não atende` : '';
}

/**
 * @param {Date} dia @param {Date} mesVisivel @param {Record<string, number>} quantidades @param {DiaSemAtendimentoNoPeriodo[]} diasSemAtendimento
 * @param {Profissional | null} profissional o filtrado na agenda
 * @returns {string}
 */
function botaoDoDia(dia, mesVisivel, quantidades, diasSemAtendimento, profissional) {
  const iso = paraIso(dia);
  const hoje = paraIso(new Date());
  const escolhido = iso === estadoDoPainel.dataDaAgenda;
  const quantidade = quantidades[iso] || 0;
  const feriado = descricaoDoDiaSemAtendimento(diasSemAtendimento, iso);
  const foraDoHorario = profissionalNaoAtende(profissional, dia);
  const classes = classesDoDia(dia, mesVisivel, { hoje: iso === hoje, escolhido, semAtendimento: Boolean(feriado), foraDoHorario });
  const consultas = quantidade ? `, ${quantidade} ${quantidade === 1 ? 'consulta' : 'consultas'}` : '';
  const semAtendimento = motivoSemAtendimento(feriado, foraDoHorario ? profissional : null);
  return `<button class="${classes}" data-acao="diaCalendario" data-data="${iso}" tabindex="${escolhido ? 0 : -1}" ${feriado ? `title="${escaparHtml(feriado)}"` : ''}
      aria-label="${diaPorExtenso(iso)} de ${dia.getFullYear()}${iso === hoje ? ', hoje' : ''}${consultas}${semAtendimento}" ${escolhido ? 'aria-current="date"' : ''}>
      <span class="num">${dia.getDate()}</span>${quantidade ? `<span class="qtd">${quantidade}</span>` : ''}</button>`;
}

/** @param {Date} escolhida @returns {string} seletores de mês e ano; o atual leva a marca "hoje" */
function seletoresDeMesEAno(escolhida) {
  const agora = new Date();
  const meses = MESES.map((nome, posicao) => {
    const atual = posicao === agora.getMonth() && escolhida.getFullYear() === agora.getFullYear() ? 'data-marca="hoje"' : '';
    return `<option value="${posicao}" ${posicao === escolhida.getMonth() ? 'selected' : ''} ${atual}>${nome[0].toUpperCase()}${nome.slice(1)}</option>`;
  }).join('');
  const anos = Array.from({ length: ANOS_NO_SELETOR }, (_, posicao) => escolhida.getFullYear() - ANOS_ANTES_NO_SELETOR + posicao).map((ano) => (
    `<option value="${ano}" ${ano === escolhida.getFullYear() ? 'selected' : ''} ${ano === agora.getFullYear() ? 'data-marca="hoje"' : ''}>${ano}</option>`)).join('');
  return `<select id="cal-mes" aria-label="Mês" data-tipo="mes">${meses}</select>
            <select id="cal-ano" aria-label="Ano" data-tipo="ano">${anos}</select>`;
}

/** @returns {{ de: string, ate: string, primeiroDoMes: Date }} as 6 semanas visíveis */
export function periodoDoCalendario() {
  const escolhida = /** @type {Date} */ (deIso(estadoDoPainel.dataDaAgenda));
  const primeiroDoMes = new Date(escolhida.getFullYear(), escolhida.getMonth(), 1, 12);
  const dias = diasDaGrade(primeiroDoMes);
  return { de: paraIso(dias[0]), ate: paraIso(dias[dias.length - 1]), primeiroDoMes };
}

/**
 * @param {Agendamento[]} consultas do período visível @param {DiaSemAtendimentoNoPeriodo[]} diasSemAtendimento
 * @param {Profissional | null} [profissional] o filtrado na agenda: os dias em que ele não atende ficam apagados
 * @returns {string}
 */
export function cartaoDoCalendario(consultas, diasSemAtendimento, profissional = null) {
  const { primeiroDoMes } = periodoDoCalendario();
  /** @type {Record<string, number>} */
  const quantidades = {};
  consultas.filter(({ status }) => status !== 'cancelado').forEach(({ data }) => { quantidades[data] = (quantidades[data] || 0) + 1; });
  const hoje = paraIso(new Date());
  return `
      <section class="cartao calendario">
        <div class="cal-topo">
          <button class="btn secundario icone-btn" data-acao="mesAgenda" data-delta="-1" aria-label="Mês anterior">${desenharIcone('anterior')}</button>
          <div class="cal-escolha">
            ${seletoresDeMesEAno(primeiroDoMes)}
          </div>
          <button class="btn secundario icone-btn" data-acao="mesAgenda" data-delta="1" aria-label="Próximo mês">${desenharIcone('proximo')}</button>
        </div>
        <div class="cal-grade" role="group" aria-label="${MESES[primeiroDoMes.getMonth()]} de ${primeiroDoMes.getFullYear()}">
          ${DIAS_DA_SEMANA.map((dia) => `<span class="sem" aria-hidden="true">${dia}</span>`).join('')}
          ${diasDaGrade(primeiroDoMes).map((dia) => botaoDoDia(dia, primeiroDoMes, quantidades, diasSemAtendimento, profissional)).join('')}
        </div>
        <button class="btn claro cal-hoje" data-acao="diaCalendario" data-data="${hoje}" ${estadoDoPainel.dataDaAgenda === hoje ? 'disabled' : ''}>Ir para hoje</button>
      </section>`;
}

/** @param {string} iso @param {string} tecla @returns {string | null} */
function destinoDaTecla(iso, tecla) {
  /** @type {Record<string, number>} */
  const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (passos[tecla]) return somarDias(iso, passos[tecla]);
  const dia = /** @type {Date} */ (deIso(iso));
  if (tecla === 'PageUp' || tecla === 'PageDown') {
    const mes = new Date(dia.getFullYear(), dia.getMonth() + (tecla === 'PageUp' ? -1 : 1), 1, 12);
    return mesmoDiaEm(iso, mes.getFullYear(), mes.getMonth());
  }
  if (tecla === 'Home') return somarDias(iso, -dia.getDay());
  return tecla === 'End' ? somarDias(iso, 6 - dia.getDay()) : null;
}

/** Setas: ±1 dia e ±1 semana; PageUp/PageDown: mês; Home/End: semana. @param {KeyboardEvent} evento @returns {void} */
function navegarPeloTeclado(evento) {
  const atual = /** @type {HTMLElement} */ (evento.target).dataset?.data;
  const destino = atual ? destinoDaTecla(atual, evento.key) : null;
  if (!destino) return;
  evento.preventDefault();
  const area = areaDeConteudo();
  const alvo = /** @type {HTMLElement | null} */ (area.querySelector(`.cal-grade [data-data="${destino}"]`));
  if (!alvo || destino.slice(0, 7) !== estadoDoPainel.dataDaAgenda.slice(0, 7)) {
    // outro mês: navega e devolve o foco ao dia
    estadoDoPainel.dataDaAgenda = destino;
    renderizar().then(() => /** @type {HTMLElement | null} */ (area.querySelector(`.cal-grade [data-data="${destino}"]`))?.focus());
    return;
  }
  area.querySelectorAll('.cal-grade .dia').forEach((dia) => { /** @type {HTMLElement} */ (dia).tabIndex = -1; });
  alvo.tabIndex = 0;
  alvo.focus();
}

/** Trocar mês ou ano mantém o dia (limitado ao fim do mês); o outro valor vem do estado, não da tela redesenhada. @returns {void} */
export function ligarCalendarioDaAgenda() {
  const area = areaDeConteudo();
  /** @param {'mes' | 'ano'} parte @returns {(evento: Event) => void} */
  const irPara = (parte) => (evento) => {
    const atual = /** @type {Date} */ (deIso(estadoDoPainel.dataDaAgenda));
    const valor = Number(/** @type {HTMLSelectElement} */ (evento.target).value);
    estadoDoPainel.dataDaAgenda = mesmoDiaEm(estadoDoPainel.dataDaAgenda, parte === 'ano' ? valor : atual.getFullYear(), parte === 'mes' ? valor : atual.getMonth());
    renderizar();
  };
  area.querySelector('#cal-mes')?.addEventListener('change', irPara('mes'));
  area.querySelector('#cal-ano')?.addEventListener('change', irPara('ano'));
  area.querySelector('.cal-grade')?.addEventListener('keydown', (evento) => navegarPeloTeclado(/** @type {KeyboardEvent} */ (evento)));
}

/** @param {number} meses @returns {void} */
export function mudarMesDaAgenda(meses) {
  const atual = /** @type {Date} */ (deIso(estadoDoPainel.dataDaAgenda));
  const destino = new Date(atual.getFullYear(), atual.getMonth() + meses, 1, 12);
  estadoDoPainel.dataDaAgenda = mesmoDiaEm(estadoDoPainel.dataDaAgenda, destino.getFullYear(), destino.getMonth());
}

export { ultimoDiaDoMes };

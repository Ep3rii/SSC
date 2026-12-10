/** @import { Agendamento, BloqueioDeAgenda } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { seloDeStatus } from '../../../shared/selo-de-status.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { diaPorExtenso } from './calendario-da-agenda.js';
import { comPlural } from '../../../shared/plural.js';
import { horasDoBloqueio } from './indisponibilidades-da-agenda.js';

/** @typedef {Agendamento & { ehHoje: boolean, horarioPassou: boolean }} SituacaoDaConsulta */
/** @type {{ quando: (consulta: SituacaoDaConsulta) => boolean, classes: string, atributos: string, rotulo: string, texto: string }[]} */
const ACOES_POSSIVEIS = [
  {
    quando: ({ ehHoje, senha_id: senha, status }) => ehHoje && !senha && ['agendado', 'faltou'].includes(status),
    classes: 'claro', atributos: 'data-acao="checkin"', rotulo: 'Check-in de', texto: 'Check-in',
  },
  {
    quando: ({ senha_id: senha, status }) => !senha && status === 'agendado',
    classes: 'link', atributos: 'data-acao="editarAgendamento"', rotulo: 'Editar consulta de', texto: 'Editar',
  },
  {
    quando: ({ status, horarioPassou }) => status === 'agendado' && horarioPassou,
    classes: 'link', atributos: 'data-acao="statusAgendamento" data-status="faltou"', rotulo: 'Marcar falta de', texto: 'Faltou',
  },
  {
    quando: ({ status }) => status === 'agendado',
    classes: 'link perigo-texto', atributos: 'data-acao="statusAgendamento" data-status="cancelado"', rotulo: 'Desmarcar consulta de', texto: 'Desmarcar',
  },
  {
    quando: ({ status }) => ['faltou', 'cancelado'].includes(status),
    classes: 'link', atributos: 'data-acao="statusAgendamento" data-status="agendado"', rotulo: 'Reabrir consulta de', texto: 'Reabrir',
  },
];

/**
 * Check-in em destaque leve; Editar, Faltou, Desmarcar e Reabrir como texto.
 * @param {Agendamento} consulta
 * @returns {string}
 */
export function acoesDaConsulta(consulta) {
  const hoje = dataIsoLocal();
  const situacao = {
    ...consulta, ehHoje: consulta.data === hoje,
    horarioPassou: consulta.data < hoje || (consulta.data === hoje && consulta.hora < horaMinutoLocal()),
  };
  const quem = `${escaparHtml(consulta.paciente)} às ${escaparHtml(consulta.hora)}`;
  return ACOES_POSSIVEIS.filter(({ quando }) => quando(situacao)).map(({ classes, atributos, rotulo, texto }) => (
    `<button class="btn pequeno ${classes}" ${atributos} data-id="${consulta.id}" aria-label="${rotulo} ${quem}">${texto}</button>`)).join('');
}

/** @param {Agendamento} consulta @returns {string} */
function linhaDaConsulta(consulta) {
  const extra = (/** @type {string | null} */ texto, titulo = false) => (texto ? `<div class="dica"${titulo ? ` title="${escaparHtml(texto)}"` : ''}>${escaparHtml(texto)}</div>` : '');
  const senha = consulta.senha_codigo ? `<span class="codigo">${escaparHtml(consulta.senha_codigo)}</span><div>${seloDeStatus(consulta.senha_status)}</div>` : '';
  return `
            <tr class="${consulta.status === 'cancelado' ? 'riscado' : ''}">
              <td data-rotulo="Hora"><strong>${escaparHtml(consulta.hora)}</strong></td>
              <td data-rotulo="Paciente">${escaparHtml(consulta.paciente)}${extra(consulta.telefone)}${extra(consulta.observacoes, true)}</td>
              <td data-rotulo="Profissional">${escaparHtml(consulta.profissional_nome || '—')}${extra(consulta.consultorio_nome)}</td>
              <td data-rotulo="Status">${seloDeStatus(consulta.status)}</td>
              <td data-rotulo="Senha">${senha || '<span class="dica">—</span>'}</td>
              <td class="celula-acoes"><div class="acoes">${acoesDaConsulta(consulta)}</div></td>
            </tr>`;
}

/** @param {string | null} feriado @param {BloqueioDeAgenda[]} bloqueios os do dia @returns {string} */
function indisponibilidadesDoDia(feriado, bloqueios) {
  const aviso = feriado ? `<p class="aviso-tema sem-atendimento-no-dia" role="note">Dia sem atendimento: ${escaparHtml(feriado)}. A agenda não oferece horários.</p>` : '';
  if (!bloqueios.length) return aviso;
  const itens = bloqueios.map((bloqueio) => `
          <li><span><strong>${escaparHtml(bloqueio.profissional_nome || 'Profissional')}</strong> · ${horasDoBloqueio(bloqueio)} · ${escaparHtml(bloqueio.motivo)}</span>
            <button class="btn pequeno link perigo-texto" data-acao="removerBloqueio" data-id="${bloqueio.id}"
              aria-label="Remover bloqueio ${escaparHtml(bloqueio.motivo)}">Remover</button></li>`).join('');
  return `${aviso}<ul class="bloqueios-do-dia" aria-label="Horários bloqueados">${itens}</ul>`;
}

/**
 * @param {Agendamento[]} consultasDoDia
 * @param {{ feriado: string | null, bloqueios: BloqueioDeAgenda[] }} indisponiveis do dia escolhido
 * @returns {string}
 */
export function cartaoDoDia(consultasDoDia, { feriado, bloqueios }) {
  const ativas = consultasDoDia.filter(({ status }) => status !== 'cancelado').length;
  const tabela = consultasDoDia.length ? `
        <div class="tabela-rolagem"><table class="tabela em-cartoes">
          <thead><tr><th>Hora</th><th>Paciente</th><th>Profissional</th><th>Status</th><th>Senha</th><th><span class="sr-only">Ações</span></th></tr></thead>
          <tbody>${consultasDoDia.map(linhaDaConsulta).join('')}
          </tbody>
        </table></div>` : '<div class="vazio-msg">Nenhuma consulta neste dia.<br><button class="btn claro vazio-acao" data-acao="novoAgendamento">+ Agendar neste dia</button></div>';
  return `
      <section class="cartao dia-agenda">
        <h2><span class="dia-titulo">${diaPorExtenso(estadoDoPainel.dataDaAgenda)}</span><span class="contador">${comPlural(ativas, 'consulta', 'consultas')}</span></h2>
        ${indisponibilidadesDoDia(feriado, bloqueios)}
        ${tabela}
      </section>`;
}

// Tabelas do relatório por período: por dia, tipo de senha, profissional, consultório e atendente.
/** @import { RelatorioDoPeriodo } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { formatarTempo } from './tempos.js';

/** @param {number | null} valor @returns {string} "12 min 30 s", ou "—" sem atendimentos */
export const minutos = (valor) => (valor === null || valor === undefined ? '—' : formatarTempo(valor));

/**
 * Tabela que vira cartões no celular (cada célula com o rótulo da coluna).
 * @param {string} titulo @param {string} dica @param {string[]} colunas @param {(string | number)[][]} linhas
 * @returns {string}
 */
function cartaoComTabela(titulo, dica, colunas, linhas) {
  const corpo = linhas.length ? `
        <div class="tabela-rolagem"><table class="tabela em-cartoes tabela-relatorio">
          <thead><tr>${colunas.map((coluna) => `<th>${coluna}</th>`).join('')}</tr></thead>
          <tbody>${linhas.map((linha) => `<tr>${linha.map((valor, indice) => `<td data-rotulo="${colunas[indice]}">${valor}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>` : '<p class="vazio-msg">Sem dados no período.</p>';
  return `<section class="cartao">
        <h2>${titulo}</h2>
        ${dica ? `<p class="dica">${dica}</p>` : ''}
        ${corpo}
      </section>`;
}

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export const tabelaPorTipo = ({ porTipo }) => cartaoComTabela('Por tipo de senha', 'Senhas do totem, por botão.',
  ['Tipo', 'Emitidas', 'Chamadas', 'Espera média', 'Espera máxima', 'Atendimento médio'],
  // um só elemento na célula: no celular, a célula vira grade (rótulo | valor) e texto solto cairia na coluna do rótulo
  porTipo.map((linha) => [`<span><strong>${escaparHtml(linha.letra)}</strong> ${escaparHtml(linha.tipo)}</span>`, linha.emitidas, linha.chamadas,
    minutos(linha.espera_media_min), minutos(linha.espera_max_min), minutos(linha.atendimento_medio_min)]));

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export const tabelaPorDia = ({ porDia }) => cartaoComTabela('Por dia', '',
  ['Data', 'Emitidas', 'Finalizadas', 'Ausentes', 'Espera média', 'Atendimento médio'],
  porDia.map((dia) => [`<strong>${dataBrasileira(dia.data)}</strong>`, dia.emitidas, dia.finalizadas, dia.ausentes,
    minutos(dia.espera_media_min), minutos(dia.atendimento_medio_min)]));

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export const tabelaPorProfissional = ({ porProfissional }) => cartaoComTabela('Por profissional', 'Consultas marcadas na agenda.',
  ['Profissional', 'Agendados', 'Atendidos', 'Faltas', 'Cancelados', 'Espera média'],
  porProfissional.map((linha) => [`<strong>${escaparHtml(linha.profissional)}</strong>`, linha.agendados, linha.atendidos, linha.faltas, linha.cancelados,
    minutos(linha.espera_media_min)]));

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export const tabelaPorConsultorio = ({ porConsultorio }) => cartaoComTabela('Por consultório', 'Senhas de consultório (agendadas e emitidas no painel).',
  ['Consultório', 'Emitidas', 'Chamadas', 'Espera média', 'Atendimento médio'],
  porConsultorio.map((linha) => [`<strong>${escaparHtml(linha.local)}</strong>`, linha.emitidas, linha.chamadas,
    minutos(linha.espera_media_min), minutos(linha.atendimento_medio_min)]));

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export const tabelaPorAtendente = ({ porUsuario }) => cartaoComTabela('Chamadas por atendente', '',
  ['Atendente', 'Fila', 'Chamadas'],
  porUsuario.map(({ nome, fila, chamadas }) => [escaparHtml(nome), fila === 'recepcao' ? 'Recepção' : 'Consultório', chamadas]));

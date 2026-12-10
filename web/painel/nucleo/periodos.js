// Períodos rápidos dos filtros (Auditoria e Relatórios), sempre no fuso do computador.
import { dataIsoLocal } from '../../shared/formatos-de-data.js';

/** [atalho, texto do botão] */
export const ATALHOS_DE_PERIODO = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['mes-passado', 'Mês passado']];
/** Os dos Relatórios: também Ontem e Este ano. */
export const ATALHOS_DO_RELATORIO = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'],
  ['mes', 'Este mês'], ['mes-passado', 'Mês passado'], ['ano', 'Este ano']];

/** @param {number} dias 1 = só hoje @param {Date} [agora] @returns {string} primeiro dia do período */
export function inicioDoPeriodo(dias, agora = new Date()) {
  const inicio = new Date(agora);
  inicio.setDate(inicio.getDate() - (dias - 1));
  return dataIsoLocal(inicio);
}

/**
 * @param {string} atalho 'hoje' | 'ontem' | '7' | '30' | 'mes' | 'mes-passado' | 'ano'
 * @param {Date} [agora]
 * @returns {{ de: string, ate: string }}
 */
export function periodoDoAtalho(atalho, agora = new Date()) {
  const hoje = dataIsoLocal(agora);
  if (atalho === 'ontem') return { de: inicioDoPeriodo(2, agora), ate: inicioDoPeriodo(2, agora) };
  if (atalho === 'ano') return { de: dataIsoLocal(new Date(agora.getFullYear(), 0, 1)), ate: hoje };
  if (atalho === 'mes') return { de: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth(), 1)), ate: hoje };
  if (atalho === 'mes-passado') {
    // dia 0 do mês atual = último dia do mês anterior
    return { de: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth() - 1, 1)), ate: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth(), 0)) };
  }
  return { de: inicioDoPeriodo(atalho === 'hoje' ? 1 : Number(atalho), agora), ate: hoje };
}

/** @param {{ de: string, ate: string }} periodo @param {Date} [agora] @returns {string} o atalho dos Relatórios que dá este período, ou 'personalizado' */
export function atalhoDoPeriodo({ de, ate }, agora = new Date()) {
  const atalho = ATALHOS_DO_RELATORIO.find(([codigo]) => {
    const periodo = periodoDoAtalho(codigo, agora);
    return periodo.de === de && periodo.ate === ate;
  });
  return atalho?.[0] ?? 'personalizado';
}

/** Os do seletor "Período" da Auditoria e dos Relatórios: os dos Relatórios, "Todo o histórico" e "Personalizado". */
export const ATALHOS_COM_HISTORICO = [...ATALHOS_DO_RELATORIO, ['tudo', 'Todo o histórico'], ['personalizado', 'Personalizado']];

/**
 * O período de um atalho do seletor; "tudo" vai do primeiro dia com dados até hoje (sem dados: só hoje).
 * @param {string} atalho @param {string | null} primeiro @param {Date} [agora] @returns {{ de: string, ate: string }}
 */
export function periodoDoSeletor(atalho, primeiro, agora = new Date()) {
  if (atalho !== 'tudo') return periodoDoAtalho(atalho, agora);
  const hoje = dataIsoLocal(agora);
  return { de: primeiro && primeiro < hoje ? primeiro : hoje, ate: hoje };
}

/**
 * O atalho do seletor que dá este período, contando "Todo o histórico". Os atalhos comuns vêm antes: numa instalação
 * nova, o histórico começa hoje, e "Hoje" continua aparecendo como "Hoje".
 * @param {{ de: string, ate: string }} periodo @param {string | null} primeiro @param {Date} [agora] @returns {string}
 */
export function atalhoComHistorico(periodo, primeiro, agora = new Date()) {
  const comum = atalhoDoPeriodo(periodo, agora);
  if (comum !== 'personalizado') return comum;
  return primeiro && periodo.de === primeiro && periodo.ate === dataIsoLocal(agora) ? 'tudo' : comum;
}

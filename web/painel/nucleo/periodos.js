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

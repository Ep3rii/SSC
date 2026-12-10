// Períodos rápidos dos filtros (Auditoria e Relatórios), sempre no fuso do computador.
import { dataIsoLocal } from '../../shared/formatos-de-data.js';

/** [atalho, texto do botão] */
export const ATALHOS_DE_PERIODO = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['mes-passado', 'Mês passado']];

/** @param {number} dias 1 = só hoje @param {Date} [agora] @returns {string} primeiro dia do período */
export function inicioDoPeriodo(dias, agora = new Date()) {
  const inicio = new Date(agora);
  inicio.setDate(inicio.getDate() - (dias - 1));
  return dataIsoLocal(inicio);
}

/**
 * @param {string} atalho 'hoje' | '7' | '30' | 'mes' | 'mes-passado'
 * @param {Date} [agora]
 * @returns {{ de: string, ate: string }}
 */
export function periodoDoAtalho(atalho, agora = new Date()) {
  const hoje = dataIsoLocal(agora);
  if (atalho === 'mes') return { de: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth(), 1)), ate: hoje };
  if (atalho === 'mes-passado') {
    // dia 0 do mês atual = último dia do mês anterior
    return { de: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth() - 1, 1)), ate: dataIsoLocal(new Date(agora.getFullYear(), agora.getMonth(), 0)) };
  }
  return { de: inicioDoPeriodo(atalho === 'hoje' ? 1 : Number(atalho), agora), ate: hoje };
}

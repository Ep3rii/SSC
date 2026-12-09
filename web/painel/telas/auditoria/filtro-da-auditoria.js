/** @import { FiltroDaAuditoria } from '../../tipos-do-painel' */
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';

/** @returns {FiltroDaAuditoria} só o dia de hoje */
export const filtroPadraoDaAuditoria = () => ({ de: dataIsoLocal(), ate: dataIsoLocal(), usuario: '', categoria: '', q: '', pagina: 1 });

/** Campos vazios ficam fora da consulta. @param {Partial<Record<keyof FiltroDaAuditoria, string | number>>} filtro @returns {string} */
export function consultaDoFiltro(filtro) {
  const preenchidos = Object.entries(filtro).filter(([, valor]) => valor !== '' && valor !== null && valor !== undefined).map(([campo, valor]) => [campo, String(valor)]);
  return new URLSearchParams(preenchidos).toString();
}

/** @param {number} dias 1 = só hoje @param {Date} [agora] @returns {string} primeiro dia do período */
export function inicioDoPeriodo(dias, agora = new Date()) {
  const inicio = new Date(agora);
  inicio.setDate(inicio.getDate() - (dias - 1));
  return dataIsoLocal(inicio);
}

/**
 * Datas invertidas: a outra ponta acompanha a que acabou de mudar.
 * @param {FiltroDaAuditoria} filtro
 * @param {keyof FiltroDaAuditoria} campo
 * @param {string} valor
 * @returns {FiltroDaAuditoria}
 */
export function mudarFiltro(filtro, campo, valor) {
  const novo = { ...filtro, [campo]: valor, pagina: 1 };
  if (novo.de > novo.ate) Object.assign(novo, campo === 'de' ? { ate: valor } : { de: valor });
  return novo;
}

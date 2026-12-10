// Filtros dos relatórios: fila, tipo de senha, guichê/consultório, atendente e profissional. Valem para os
// números, a planilha e o CSV. Viram trechos de SQL com parâmetros (nada do pedido entra no texto do SQL).
/** @import { Request } from 'express' */
/** @import { FiltrosDoRelatorio } from '../tipos' */
const { exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { somarDiasAoIso } = require('../comum/datas-iso');

const FILAS = /** @type {const} */ (['recepcao', 'consultorio']);

/** @type {FiltrosDoRelatorio} */
const SEM_FILTROS = { fila: null, tipo_id: null, local_id: null, usuario_id: null, profissional_id: null };

/** @param {Request['query'] | Record<string, unknown>} consulta @returns {FiltrosDoRelatorio} */
function lerFiltros(consulta) {
  const fila = consulta.fila ? exigirOpcao(consulta.fila, FILAS, 'Fila') : null;
  return {
    fila, tipo_id: inteiroOuNulo(consulta.tipo_id), local_id: inteiroOuNulo(consulta.local_id),
    usuario_id: inteiroOuNulo(consulta.usuario_id), profissional_id: inteiroOuNulo(consulta.profissional_id),
  };
}

/**
 * As senhas do período que passam nos filtros (tabela com o apelido s). Guichê ou consultório: as chamadas
 * nele e as senhas da fila dele. Profissional: as senhas das consultas dele.
 * @param {{ de: string, ate: string }} periodo @param {FiltrosDoRelatorio} filtros
 * @returns {{ sql: string, parametros: (string | number)[] }}
 */
function condicaoDasSenhas({ de, ate }, filtros) {
  /** @type {[string, (string | number)[]][]} */
  const partes = [['s.data BETWEEN ? AND ?', [de, ate]]];
  if (filtros.fila) partes.push(['s.fila = ?', [filtros.fila]]);
  if (filtros.tipo_id) partes.push(['s.tipo_id = ?', [filtros.tipo_id]]);
  if (filtros.local_id) partes.push(['(s.local_id = ? OR s.consultorio_id = ?)', [filtros.local_id, filtros.local_id]]);
  if (filtros.usuario_id) partes.push(['s.chamada_por = ?', [filtros.usuario_id]]);
  if (filtros.profissional_id) partes.push(['s.agendamento_id IN (SELECT id FROM agendamentos WHERE profissional_id = ?)', [filtros.profissional_id]]);
  return { sql: partes.map(([sql]) => sql).join(' AND '), parametros: partes.flatMap(([, parametros]) => parametros) };
}

/** A agenda segue o período e o profissional (apelido a). @param {{ de: string, ate: string }} periodo @param {FiltrosDoRelatorio} filtros */
function condicaoDaAgenda({ de, ate }, filtros) {
  if (!filtros.profissional_id) return { sql: 'a.data BETWEEN ? AND ?', parametros: [de, ate] };
  return { sql: 'a.data BETWEEN ? AND ? AND a.profissional_id = ?', parametros: [de, ate, filtros.profissional_id] };
}

/** O período do mesmo tamanho logo antes (hoje → ontem; 7 dias → os 7 de antes). @param {{ de: string, ate: string }} periodo */
function periodoAnterior({ de, ate }) {
  const dias = (Date.parse(ate) - Date.parse(de)) / 86_400_000 + 1;
  return { de: somarDiasAoIso(de, -dias), ate: somarDiasAoIso(de, -1) };
}

module.exports = { SEM_FILTROS, condicaoDaAgenda, condicaoDasSenhas, lerFiltros, periodoAnterior };

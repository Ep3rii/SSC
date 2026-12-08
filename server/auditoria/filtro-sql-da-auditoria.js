/** @import { FiltroDeAuditoria } from '../tipos' */
const { CATEGORIAS_DE_AUDITORIA } = require('./categorias-de-auditoria');

const USUARIO_SISTEMA = '(sistema)';

/** @typedef {{ sql: string, parametros: string[] }} CondicaoSql */

/** @param {string | null} usuario @returns {CondicaoSql[]} */
function condicaoDeUsuario(usuario) {
  if (!usuario) return [];
  if (usuario === USUARIO_SISTEMA) return [{ sql: 'usuario IS NULL', parametros: [] }];
  return [{ sql: 'usuario = ?', parametros: [usuario] }];
}

/** @param {FiltroDeAuditoria} filtro @returns {CondicaoSql[]} */
function condicaoDeAcao({ acao, categoria }) {
  const acoes = acao ? [acao] : CATEGORIAS_DE_AUDITORIA[categoria ?? ''];
  return acoes ? [{ sql: `acao IN (${acoes.map(() => '?').join(',')})`, parametros: acoes }] : [];
}

/** @param {string | null} busca @returns {CondicaoSql[]} */
function condicaoDeBusca(busca) {
  if (!busca) return [];
  const termo = `%${busca.replace(/[!%_]/g, (coringa) => `!${coringa}`)}%`;
  return [{ sql: "(detalhe LIKE ? ESCAPE '!' OR usuario LIKE ? ESCAPE '!' OR ip LIKE ? ESCAPE '!')", parametros: [termo, termo, termo] }];
}

/** @param {{ de: string, ate: string }} periodo @returns {CondicaoSql} */
function condicaoDePeriodo({ de, ate }) {
  return { sql: 'quando BETWEEN ? AND ?', parametros: [`${de} 00:00:00`, `${ate} 23:59:59`] };
}

/** @param {FiltroDeAuditoria} filtro @returns {CondicaoSql} */
function montarFiltroDaAuditoria(filtro) {
  const condicoes = [
    condicaoDePeriodo(filtro), ...condicaoDeUsuario(filtro.usuario), ...condicaoDeAcao(filtro), ...condicaoDeBusca(filtro.busca),
  ];
  return { sql: condicoes.map(({ sql }) => sql).join(' AND '), parametros: condicoes.flatMap(({ parametros }) => parametros) };
}

module.exports = { USUARIO_SISTEMA, condicaoDePeriodo, montarFiltroDaAuditoria };

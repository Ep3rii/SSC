/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { FiltroDeAuditoria, RegistroDeAuditoria } from '../tipos' */
const { ACOES_ADMINISTRATIVAS, categoriaDaAcao } = require('./categorias-de-auditoria');
const { condicaoDePeriodo, montarFiltroDaAuditoria } = require('./filtro-sql-da-auditoria');

const REGISTROS_POR_PAGINA = 100;
const LIMITE_DA_EXPORTACAO = 100_000;

class ConsultaDeAuditoria {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {FiltroDeAuditoria} filtro @returns {object} página, resumo e usuários do período */
  consultar(filtro) {
    const { sql, parametros } = montarFiltroDaAuditoria(filtro);
    const total = this.banco.contar(`SELECT COUNT(*) AS total FROM auditoria WHERE ${sql}`, ...parametros);
    const paginas = Math.max(1, Math.ceil(total / REGISTROS_POR_PAGINA));
    const pagina = Math.min(Math.max(1, filtro.pagina), paginas);
    /** @type {RegistroDeAuditoria[]} */
    const registros = this.banco.buscarTodos(
      `SELECT id, quando, usuario, acao, detalhe, ip FROM auditoria WHERE ${sql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      ...parametros, REGISTROS_POR_PAGINA, (pagina - 1) * REGISTROS_POR_PAGINA,
    );
    const itens = registros.map((registro) => ({ ...registro, categoria: categoriaDaAcao(registro.acao) }));
    // o dia do registro mais antigo: o atalho "Todo o histórico" do painel começa nele
    const primeiro = /** @type {{ dia: string | null } | undefined} */ (this.banco.buscarUm('SELECT MIN(substr(quando, 1, 10)) AS dia FROM auditoria'))?.dia ?? null;
    return { itens, total, pagina, paginas, usuarios: this.usuariosDoPeriodo(filtro), resumo: { total, ...this.resumir(sql, parametros) }, primeiro };
  }

  /** @param {string} condicao @param {string[]} parametros @returns {Record<string, number>} */
  resumir(condicao, parametros) {
    /** @type {{ acao: string, total: number }[]} */
    const linhas = this.banco.buscarTodos(`SELECT acao, COUNT(*) AS total FROM auditoria WHERE ${condicao} GROUP BY acao`, ...parametros);
    /** @param {string[]} acoes @returns {number} */
    const somar = (acoes) => linhas.filter(({ acao }) => acoes.includes(acao)).reduce((soma, { total }) => soma + total, 0);
    return {
      logins: somar(['login']), falhas: somar(['login_falhou']), bloqueios: somar(['login_bloqueado']), administrativas: somar(ACOES_ADMINISTRATIVAS),
    };
  }

  /** Só o período importa: alimenta a lista de usuários da tela. @param {FiltroDeAuditoria} filtro @returns {string[]} */
  usuariosDoPeriodo(filtro) {
    const { sql, parametros } = condicaoDePeriodo(filtro);
    /** @type {{ usuario: string }[]} */
    const linhas = this.banco.buscarTodos(`SELECT DISTINCT usuario FROM auditoria WHERE ${sql} AND usuario IS NOT NULL ORDER BY usuario`, ...parametros);
    return linhas.map(({ usuario }) => usuario);
  }

  /** @param {FiltroDeAuditoria} filtro @returns {RegistroDeAuditoria[]} em ordem cronológica */
  listarParaExportar(filtro) {
    const { sql, parametros } = montarFiltroDaAuditoria(filtro);
    return this.banco.buscarTodos(`SELECT * FROM auditoria WHERE ${sql} ORDER BY id LIMIT ?`, ...parametros, LIMITE_DA_EXPORTACAO);
  }
}

module.exports = { ConsultaDeAuditoria };

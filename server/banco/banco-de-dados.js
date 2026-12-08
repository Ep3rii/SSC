/** @import { DatabaseSync } from 'node:sqlite' */
/** @import { ValorSql } from '../tipos' */

/** Acesso ao SQLite com consultas sempre parametrizadas. */
class BancoDeDados {
  /** @param {DatabaseSync} conexao */
  constructor(conexao) {
    this.conexao = conexao;
  }

  /**
   * @template T
   * @param {string} sql
   * @param {...ValorSql} parametros
   * @returns {T | undefined}
   */
  buscarUm(sql, ...parametros) {
    return /** @type {T | undefined} */ (this.conexao.prepare(sql).get(...parametros));
  }

  /**
   * @template T
   * @param {string} sql
   * @param {...ValorSql} parametros
   * @returns {T[]}
   */
  buscarTodos(sql, ...parametros) {
    return /** @type {T[]} */ (this.conexao.prepare(sql).all(...parametros));
  }

  /**
   * Lê linha a linha, sem carregar a tabela inteira na memória.
   * @template T
   * @param {string} sql
   * @returns {Iterable<T>}
   */
  percorrer(sql) {
    return /** @type {Iterable<T>} */ (this.conexao.prepare(sql).iterate());
  }

  /** @param {string} sql deve devolver a coluna `total` @param {...ValorSql} parametros @returns {number} */
  contar(sql, ...parametros) {
    /** @type {{ total: number } | undefined} */
    const linha = this.buscarUm(sql, ...parametros);
    return linha?.total ?? 0;
  }

  /** @param {string} sql @param {...ValorSql} parametros @returns {{ alteradas: number, idInserido: number }} */
  executar(sql, ...parametros) {
    const { changes, lastInsertRowid } = this.conexao.prepare(sql).run(...parametros);
    return { alteradas: Number(changes), idInserido: Number(lastInsertRowid) };
  }

  /** @param {string} sql @returns {void} */
  executarScript(sql) {
    this.conexao.exec(sql);
  }
}

module.exports = { BancoDeDados };

/** @import { DatabaseSync } from 'node:sqlite' */
/** @import { ValorSql } from '../tipos' */

/** Acesso ao SQLite com consultas sempre parametrizadas. */
class BancoDeDados {
  /** @param {DatabaseSync} conexao */
  constructor(conexao) {
    this.conexao = conexao;
    /** transações abertas uma dentro da outra: só a de fora abre e fecha no SQLite */
    this.transacoesAbertas = 0;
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
   * @param {...ValorSql} parametros
   * @returns {Iterable<T>}
   */
  percorrer(sql, ...parametros) {
    return /** @type {Iterable<T>} */ (this.conexao.prepare(sql).iterate(...parametros));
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

  /**
   * Tudo ou nada: uma série de consultas nunca fica salva pela metade. Dentro de outra transação (as migrações
   * inteiras rodam numa só), faz parte dela.
   * @template T @param {() => T} operacao @returns {T}
   */
  emTransacao(operacao) {
    if (this.transacoesAbertas > 0) return this.dentroDaTransacao(operacao);
    this.conexao.exec('BEGIN');
    try {
      const resultado = this.dentroDaTransacao(operacao);
      this.conexao.exec('COMMIT');
      return resultado;
    } catch (erro) {
      this.conexao.exec('ROLLBACK');
      throw erro;
    }
  }

  /** @template T @param {() => T} operacao @returns {T} */
  dentroDaTransacao(operacao) {
    this.transacoesAbertas += 1;
    try {
      return operacao();
    } finally {
      this.transacoesAbertas -= 1;
    }
  }

  /**
   * Restauração de backup: os repositórios guardam este objeto, então o arquivo do banco é trocado
   * por baixo dele (cada consulta prepara o comando na hora, sem nada preso à conexão antiga).
   * @param {DatabaseSync} conexao já aberta e preparada
   * @returns {void}
   */
  trocarConexao(conexao) {
    this.conexao = conexao;
  }
}

module.exports = { BancoDeDados };

/** @import { Request } from 'express' */
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { AutorDaAcao, EventoDeAuditoria, Logger, RegistroDeAuditoria, Relogio } from '../tipos' */
const { dataHoraLocal } = require('../comum/data-hora-local');
const { hashDoRegistro } = require('./hash-do-registro');

const TAMANHO_MAXIMO_DO_DETALHE = 500;

/**
 * Cada registro guarda o hash do anterior: alterar ou apagar um deles direto no banco quebra a cadeia.
 * NUNCA grave dados de pacientes: só códigos de senha, ids, datas e nomes de usuários do sistema.
 */
class TrilhaDeAuditoria {
  /** @param {{ banco: BancoDeDados, relogio: Relogio, logger: Logger }} dependencias */
  constructor({ banco, relogio, logger }) {
    this.banco = banco;
    this.relogio = relogio;
    this.logger = logger;
  }

  /** Falha na auditoria não pode impedir o atendimento. @param {EventoDeAuditoria} evento @returns {void} */
  registrar(evento) {
    try {
      this.gravar(evento);
    } catch (erro) {
      this.logger.erro('auditoria_falhou', erro, { acao: evento.acao });
    }
  }

  /**
   * @param {Request} requisicao
   * @param {string} acao
   * @param {string} [detalhe]
   * @param {AutorDaAcao | null} [autor] quando a requisição ainda não tem usuário autenticado
   * @returns {void}
   */
  registrarDaRequisicao(requisicao, acao, detalhe = '', autor = requisicao.usuario) {
    this.registrar({ acao, detalhe, autor, ip: requisicao.ip?.replace(/^::ffff:/, '') });
  }

  /** @param {EventoDeAuditoria} evento @returns {void} */
  gravar({ acao, detalhe, autor, ip }) {
    const registro = {
      quando: dataHoraLocal(this.relogio()), usuario_id: autor?.id ?? null, usuario: autor?.usuario ?? null, acao,
      detalhe: detalhe?.slice(0, TAMANHO_MAXIMO_DO_DETALHE) || null, ip: ip ?? null, hash_anterior: this.ultimoHash(),
    };
    this.banco.executar(
      'INSERT INTO auditoria (quando, usuario_id, usuario, acao, detalhe, ip, hash_anterior, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      registro.quando, registro.usuario_id, registro.usuario, acao, registro.detalhe, registro.ip, registro.hash_anterior, hashDoRegistro(registro),
    );
  }

  /** @returns {string} */
  ultimoHash() {
    /** @type {{ hash: string } | undefined} */
    const ultimo = this.banco.buscarUm('SELECT hash FROM auditoria WHERE hash IS NOT NULL ORDER BY id DESC LIMIT 1');
    return ultimo?.hash ?? '';
  }

  /** Registros anteriores à v2.4 não tinham hash: entram na cadeia uma única vez. @returns {void} */
  encadearRegistrosAntigos() {
    /** @type {RegistroDeAuditoria[]} */
    const semHash = this.banco.buscarTodos('SELECT * FROM auditoria WHERE hash IS NULL ORDER BY id');
    let hashAnterior = this.ultimoHash();
    for (const registro of semHash) {
      const hash = hashDoRegistro({ ...registro, hash_anterior: hashAnterior });
      this.banco.executar('UPDATE auditoria SET hash_anterior = ?, hash = ? WHERE id = ?', hashAnterior, hash, registro.id);
      hashAnterior = hash;
    }
  }

  /** @param {string} dataLimite AAAA-MM-DD @returns {void} */
  apagarAnterioresA(dataLimite) {
    this.banco.executar('DELETE FROM auditoria WHERE quando < ?', `${dataLimite} 00:00:00`);
  }
}

module.exports = { TrilhaDeAuditoria };

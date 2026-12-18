/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDaImpressora, ImpressoraDoTotem } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/**
 * As impressoras do totem: térmicas de rede e impressoras dos computadores do totem. Sempre há uma padrão quando há
 * alguma: a primeira cadastrada, ou a escolhida.
 */
class RepositorioDeImpressoras {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {ImpressoraDoTotem[]} a padrão primeiro */
  listar() {
    return this.banco.buscarTodos('SELECT * FROM impressoras ORDER BY padrao DESC, nome, id');
  }

  /**
   * As do SSC ligadas a um computador ou tablet do totem: o app Android abre o totem com a dele (?impressora=<id>).
   * @param {string} programaId @returns {{ id: number, nome: string, padrao: boolean }[]}
   */
  doPrograma(programaId) {
    /** @type {{ id: number, nome: string, padrao: number }[]} */
    const linhas = this.banco.buscarTodos('SELECT id, nome, padrao FROM impressoras WHERE programa_id = ? ORDER BY id', programaId);
    return linhas.map(({ id, nome, padrao }) => ({ id, nome, padrao: padrao === 1 }));
  }

  /** @param {number | null} id @returns {ImpressoraDoTotem} */
  exigirPorId(id) {
    /** @type {ImpressoraDoTotem | undefined} */
    const impressora = this.banco.buscarUm('SELECT * FROM impressoras WHERE id = ?', id);
    if (!impressora) throw new ErroHttp(404, `Impressora não encontrada (id ${id}).`);
    return impressora;
  }

  /**
   * A do totem que escolheu uma (?impressora=<id>) ou a padrão; null sem nenhuma cadastrada.
   * @param {number | null} id @returns {ImpressoraDoTotem | null}
   */
  daVez(id) {
    /** @type {ImpressoraDoTotem | undefined} */
    const escolhida = id ? this.banco.buscarUm('SELECT * FROM impressoras WHERE id = ?', id) : undefined;
    return escolhida ?? this.listar()[0] ?? null;
  }

  /** @param {DadosDaImpressora} dados @returns {ImpressoraDoTotem} */
  criar({ nome, endereco, porta, largura, padrao, programa_id: programaId, impressora_local: impressoraLocal, linguagem }) {
    const primeira = this.banco.contar('SELECT COUNT(*) AS total FROM impressoras') === 0;
    const { idInserido } = this.banco.executar(
      'INSERT INTO impressoras (nome, endereco, porta, largura, programa_id, impressora_local, linguagem) VALUES (?, ?, ?, ?, ?, ?, ?)',
      nome, endereco, porta, largura, programaId, impressoraLocal, linguagem);
    if (padrao || primeira) this.tornarPadrao(idInserido);
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @param {DadosDaImpressora} dados @returns {ImpressoraDoTotem} */
  alterar(id, { nome, endereco, porta, largura, padrao, programa_id: programaId, impressora_local: impressoraLocal, linguagem }) {
    const existente = this.exigirPorId(id);
    this.banco.executar('UPDATE impressoras SET nome = ?, endereco = ?, porta = ?, largura = ?, programa_id = ?, impressora_local = ?, linguagem = ? WHERE id = ?',
      nome, endereco, porta, largura, programaId, impressoraLocal, linguagem, existente.id);
    if (padrao) this.tornarPadrao(existente.id);
    return this.exigirPorId(existente.id);
  }

  /** @param {number | null} id @returns {ImpressoraDoTotem} a excluída; se era a padrão, a próxima assume */
  excluir(id) {
    const impressora = this.exigirPorId(id);
    this.banco.executar('DELETE FROM impressoras WHERE id = ?', impressora.id);
    const proxima = this.listar()[0];
    if (impressora.padrao && proxima) this.tornarPadrao(proxima.id);
    return impressora;
  }

  /** @param {number} id @returns {void} */
  tornarPadrao(id) {
    this.banco.emTransacao(() => {
      this.banco.executar('UPDATE impressoras SET padrao = 0');
      this.banco.executar('UPDATE impressoras SET padrao = 1 WHERE id = ?', id);
    });
  }

  /** @param {number} id @param {{ situacao: string, erro: string | null, em: string }} resultado @returns {void} */
  registrarResultado(id, { situacao, erro, em }) {
    this.banco.executar('UPDATE impressoras SET ultima_situacao = ?, ultimo_erro = ?, ultima_em = ? WHERE id = ?', situacao, erro, em, id);
  }
}

module.exports = { RepositorioDeImpressoras };

/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { AvisoDaTv, AvisoNaTv, DadosDoAviso } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** Mais que isso, o revezamento fica longo demais para quem espera. */
const MAXIMO_DE_AVISOS = 30;

/** @typedef {Omit<AvisoDaTv, 'tvs'> & { tvs: string | null }} LinhaDoAviso */

/** Na ordem das colunas do INSERT e do UPDATE. @param {DadosDoAviso} dados @returns {(string | number | null)[]} */
const valoresDoAviso = ({ tipo, titulo, mensagem, imagem, duracao, inicio, fim, tvs, ativo }) => [
  tipo, titulo, mensagem, imagem, duracao, inicio, fim, tvs && JSON.stringify(tvs), ativo,
];

/** @param {LinhaDoAviso} linha @returns {AvisoDaTv} */
const avisoDaLinha = (linha) => ({ ...linha, tvs: linha.tvs ? JSON.parse(linha.tvs) : null });

class RepositorioDeAvisosDaTv {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {AvisoDaTv[]} na ordem de exibição */
  listar() {
    /** @type {LinhaDoAviso[]} */
    const linhas = this.banco.buscarTodos('SELECT * FROM avisos_da_tv ORDER BY ordem, id');
    return linhas.map(avisoDaLinha);
  }

  /** @param {number | null} id @returns {AvisoDaTv} */
  exigirPorId(id) {
    /** @type {LinhaDoAviso | undefined} */
    const linha = this.banco.buscarUm('SELECT * FROM avisos_da_tv WHERE id = ?', id);
    if (!linha) throw new ErroHttp(404, `Aviso da TV não encontrado (id ${id}).`);
    return avisoDaLinha(linha);
  }

  /** @param {DadosDoAviso} dados @returns {AvisoDaTv} o aviso novo vai para o fim do revezamento */
  criar(dados) {
    if (this.banco.contar('SELECT COUNT(*) AS total FROM avisos_da_tv') >= MAXIMO_DE_AVISOS) {
      throw new ErroHttp(400, `Limite de ${MAXIMO_DE_AVISOS} avisos: exclua os que não usa mais.`);
    }
    const ordem = this.banco.contar('SELECT COALESCE(MAX(ordem), 0) + 1 AS total FROM avisos_da_tv');
    const { idInserido } = this.banco.executar(
      'INSERT INTO avisos_da_tv (tipo, titulo, mensagem, imagem, duracao, inicio, fim, tvs, ativo, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...valoresDoAviso(dados), ordem,
    );
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @param {DadosDoAviso} dados @returns {AvisoDaTv} */
  alterar(id, dados) {
    const { id: existente } = this.exigirPorId(id);
    this.banco.executar(
      'UPDATE avisos_da_tv SET tipo = ?, titulo = ?, mensagem = ?, imagem = ?, duracao = ?, inicio = ?, fim = ?, tvs = ?, ativo = ? WHERE id = ?',
      ...valoresDoAviso(dados), existente,
    );
    return this.exigirPorId(existente);
  }

  /** @param {number | null} id @returns {AvisoDaTv} o excluído */
  excluir(id) {
    const aviso = this.exigirPorId(id);
    this.banco.executar('DELETE FROM avisos_da_tv WHERE id = ?', aviso.id);
    return aviso;
  }

  /**
   * Troca de lugar com o vizinho; no começo ou no fim da lista, fica onde está.
   * @param {number | null} id @param {'cima' | 'baixo'} direcao @returns {AvisoDaTv}
   */
  mover(id, direcao) {
    const lista = this.listar();
    const posicao = lista.findIndex((aviso) => aviso.id === id);
    if (posicao < 0) throw new ErroHttp(404, `Aviso da TV não encontrado (id ${id}).`);
    const vizinho = lista[direcao === 'cima' ? posicao - 1 : posicao + 1];
    if (vizinho) {
      // renumera tudo na ordem atual antes de trocar: avisos antigos podem ter ordem repetida
      const reordenada = lista.map(({ id: idDaLista }) => idDaLista);
      [reordenada[posicao], reordenada[lista.indexOf(vizinho)]] = [vizinho.id, lista[posicao].id];
      reordenada.forEach((idDaLista, ordem) => this.banco.executar('UPDATE avisos_da_tv SET ordem = ? WHERE id = ?', ordem + 1, idDaLista));
    }
    return this.exigirPorId(id);
  }

  /**
   * Os avisos que uma TV mostra hoje: ativos, no período e daquela TV (ou de todas).
   * @param {string} hoje AAAA-MM-DD @param {number | null} tvId null = TV sem cadastro, só os avisos de todas
   * @returns {AvisoNaTv[]}
   */
  vigentes(hoje, tvId) {
    return this.listar()
      .filter(({ ativo, inicio, fim }) => ativo && (!inicio || inicio <= hoje) && (!fim || fim >= hoje))
      .filter(({ tvs }) => !tvs || (tvId !== null && tvs.includes(tvId)))
      .map(({ id, tipo, titulo, mensagem, imagem, duracao }) => ({ id, tipo, titulo, mensagem, imagem, duracao }));
  }
}

module.exports = { RepositorioDeAvisosDaTv };

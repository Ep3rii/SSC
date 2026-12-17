/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { AvisoDaTv, AvisoNaTv, DadosDoAviso } from '../tipos' */
const { diaDaSemanaDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');

/** Mais que isso, o revezamento fica longo demais para quem espera. */
const MAXIMO_DE_AVISOS = 30;

/** @typedef {Omit<AvisoDaTv, 'tvs' | 'dias' | 'horarios'> & { tvs: string | null, dias: string | null, horarios: string | null }} LinhaDoAviso */

const COLUNAS = ['tipo', 'titulo', 'mensagem', 'imagem', 'video', 'duracao', 'inicio', 'fim', 'tvs', 'dias', 'horarios', 'frequencia', 'ativo'];

/** @param {unknown} valor @returns {string | null} */
const comoJson = (valor) => (valor ? JSON.stringify(valor) : null);

/** Na ordem de COLUNAS. @param {DadosDoAviso} dados @returns {(string | number | null)[]} */
const valoresDoAviso = ({ tipo, titulo, mensagem, imagem, video, duracao, inicio, fim, tvs, dias, horarios, frequencia, ativo }) => [
  tipo, titulo, mensagem, imagem, video, duracao, inicio, fim, comoJson(tvs), comoJson(dias), comoJson(horarios), frequencia, ativo,
];

/** @param {string | null} texto @returns {unknown} */
const doJson = (texto) => (texto ? JSON.parse(texto) : null);

/** @param {LinhaDoAviso} linha @returns {AvisoDaTv} */
const avisoDaLinha = (linha) => ({
  ...linha,
  tvs: /** @type {number[] | null} */ (doJson(linha.tvs)),
  dias: /** @type {number[] | null} */ (doJson(linha.dias)),
  horarios: /** @type {[string, string][] | null} */ (doJson(linha.horarios)),
});

/** O que vai para a TV. @param {AvisoDaTv} aviso @returns {AvisoNaTv} */
const avisoNaTv = ({ id, tipo, titulo, mensagem, imagem, video, duracao, horarios, frequencia }) => ({
  id, tipo, titulo, mensagem, imagem, video, duracao, horarios, frequencia,
});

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
      `INSERT INTO avisos_da_tv (${COLUNAS.join(', ')}, ordem) VALUES (${COLUNAS.map(() => '?').join(', ')}, ?)`,
      ...valoresDoAviso(dados), ordem,
    );
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @param {DadosDoAviso} dados @returns {AvisoDaTv} */
  alterar(id, dados) {
    const { id: existente } = this.exigirPorId(id);
    this.banco.executar(`UPDATE avisos_da_tv SET ${COLUNAS.map((coluna) => `${coluna} = ?`).join(', ')} WHERE id = ?`, ...valoresDoAviso(dados), existente);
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
   * Lista de reprodução: os ids na ordem nova ocupam, entre si, as posições que já tinham. Assim a ordem
   * vista numa TV (só parte dos avisos) muda sem mexer nos avisos das outras TVs.
   * @param {number[]} ids @returns {AvisoDaTv[]} a lista inteira, na ordem nova
   */
  ordenar(ids) {
    const lista = this.listar();
    const desconhecido = ids.find((id) => !lista.some((aviso) => aviso.id === id));
    if (desconhecido !== undefined || new Set(ids).size !== ids.length) throw new ErroHttp(400, `Ordem dos avisos inválida: aviso desconhecido ou repetido (id ${desconhecido ?? 'repetido'}).`);
    const vagas = lista.map(({ id }, posicao) => (ids.includes(id) ? posicao : -1)).filter((posicao) => posicao >= 0);
    const nova = lista.map(({ id }) => id);
    vagas.forEach((posicao, indice) => { nova[posicao] = ids[indice]; });
    this.banco.emTransacao(() => nova.forEach((id, ordem) => this.banco.executar('UPDATE avisos_da_tv SET ordem = ? WHERE id = ?', ordem + 1, id)));
    return this.listar();
  }

  /**
   * Os avisos que uma TV mostra hoje: ativos, no período, no dia da semana e daquela TV (ou de todas).
   * O horário fica com a TV, que confere pelo relógio dela ao longo do dia.
   * @param {string} hoje AAAA-MM-DD @param {number | null} tvId null = TV sem cadastro, só os avisos de todas
   * @returns {AvisoNaTv[]}
   */
  vigentes(hoje, tvId) {
    const diaDaSemana = diaDaSemanaDoIso(hoje);
    return this.listar()
      .filter(({ ativo, inicio, fim }) => ativo && (!inicio || inicio <= hoje) && (!fim || fim >= hoje))
      .filter(({ dias }) => !dias || dias.includes(diaDaSemana))
      .filter(({ tvs }) => !tvs || (tvId !== null && tvs.includes(tvId)))
      .map(avisoNaTv);
  }
}

module.exports = { RepositorioDeAvisosDaTv };

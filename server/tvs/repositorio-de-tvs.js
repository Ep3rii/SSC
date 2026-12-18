/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDaTv, TvCadastrada } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { enderecoDoNome } = require('./validar-tv');

/** Mais que isso é um cadastro difícil de administrar numa clínica. */
const MAXIMO_DE_TVS = 20;

/** @typedef {Omit<TvCadastrada, 'locais'> & { locais: string | null }} LinhaDaTv */

/** A linha do node:sqlite vira objeto comum, com a lista de locais. @param {LinhaDaTv} linha @returns {TvCadastrada} */
const tvDaLinha = ({ id, nome, endereco, locais, som, mostrar_avisos: mostrarAvisos, ativa, estilo }) => ({
  id, nome, endereco, locais: locais ? JSON.parse(locais) : null, som, mostrar_avisos: mostrarAvisos, ativa, estilo,
});

class RepositorioDeTvs {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {TvCadastrada[]} */
  listar() {
    /** @type {LinhaDaTv[]} */
    const linhas = this.banco.buscarTodos('SELECT * FROM tvs ORDER BY nome COLLATE NOCASE');
    return linhas.map(tvDaLinha);
  }

  /** @param {number | null} id @returns {TvCadastrada} */
  exigirPorId(id) {
    /** @type {LinhaDaTv | undefined} */
    const linha = this.banco.buscarUm('SELECT * FROM tvs WHERE id = ?', id);
    if (!linha) throw new ErroHttp(404, `TV não encontrada (id ${id}).`);
    return tvDaLinha(linha);
  }

  /** @param {string} endereco @returns {TvCadastrada | null} só as ativas */
  ativaPeloEndereco(endereco) {
    /** @type {LinhaDaTv | undefined} */
    const linha = this.banco.buscarUm('SELECT * FROM tvs WHERE endereco = ? AND ativa = 1', endereco);
    return linha ? tvDaLinha(linha) : null;
  }

  /** @param {string} nome @param {number | null} idPermitido @returns {void} */
  exigirNomeLivre(nome, idPermitido) {
    /** @type {{ id: number } | undefined} */
    const outra = this.banco.buscarUm('SELECT id FROM tvs WHERE nome = ? COLLATE NOCASE', nome);
    if (outra && outra.id !== idPermitido) throw new ErroHttp(400, `Já existe uma TV chamada "${nome}": escolha outro nome.`);
  }

  /** @param {string} endereco @param {number | null} idPermitido @returns {boolean} */
  enderecoLivre(endereco, idPermitido) {
    /** @type {{ id: number } | undefined} */
    const outra = this.banco.buscarUm('SELECT id FROM tvs WHERE endereco = ?', endereco);
    return !outra || outra.id === idPermitido;
  }

  /** Sem endereço pedido, vem do nome; se já existir, ganha -2, -3... @param {DadosDaTv} dados @returns {string} */
  enderecoParaNova(dados) {
    if (dados.endereco) {
      if (!this.enderecoLivre(dados.endereco, null)) throw new ErroHttp(400, `O endereço "${dados.endereco}" já é de outra TV.`);
      return dados.endereco;
    }
    const base = enderecoDoNome(dados.nome);
    let endereco = base;
    for (let numero = 2; !this.enderecoLivre(endereco, null); numero += 1) endereco = `${base.slice(0, 36)}-${numero}`;
    return endereco;
  }

  /** @param {DadosDaTv} dados @returns {TvCadastrada} */
  criar(dados) {
    this.exigirNomeLivre(dados.nome, null);
    const total = this.banco.contar('SELECT COUNT(*) AS total FROM tvs');
    if (total >= MAXIMO_DE_TVS) throw new ErroHttp(400, `Limite de ${MAXIMO_DE_TVS} TVs: desative ou reaproveite uma que não use mais.`);
    const { idInserido } = this.banco.executar(
      'INSERT INTO tvs (nome, endereco, locais, som, mostrar_avisos, ativa, estilo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      dados.nome, this.enderecoParaNova(dados), dados.locais ? JSON.stringify(dados.locais) : null, dados.som, dados.mostrar_avisos, dados.ativa, dados.estilo,
    );
    return this.exigirPorId(idInserido);
  }

  /** Renomear não muda o endereço, que a TV já usa; trocá-lo só se pedido. @param {number | null} id @param {DadosDaTv} dados @returns {TvCadastrada} */
  alterar(id, dados) {
    const atual = this.exigirPorId(id);
    this.exigirNomeLivre(dados.nome, atual.id);
    const endereco = dados.endereco ?? atual.endereco;
    if (!this.enderecoLivre(endereco, atual.id)) throw new ErroHttp(400, `O endereço "${endereco}" já é de outra TV.`);
    this.banco.executar(
      'UPDATE tvs SET nome = ?, endereco = ?, locais = ?, som = ?, mostrar_avisos = ?, ativa = ?, estilo = ? WHERE id = ?',
      dados.nome, endereco, dados.locais ? JSON.stringify(dados.locais) : null, dados.som, dados.mostrar_avisos, dados.ativa, dados.estilo, atual.id,
    );
    return this.exigirPorId(atual.id);
  }
}

module.exports = { RepositorioDeTvs };

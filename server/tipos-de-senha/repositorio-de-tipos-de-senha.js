/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoTipoDeSenha, TipoDeSenha } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { coresAutomaticas } = require('./cores-automaticas');

/** Quem toda clínica já tinha antes dos tipos cadastráveis; também é o começo de uma instalação nova. */
const TIPOS_DE_SENHA_INICIAIS = [
  { nome: 'Atendimento Normal', letra: 'N', descricao: 'Consultas, retornos e informações', preferencial: 0, ativo: 1, ordem: 1, cor: null },
  {
    nome: 'Preferencial', letra: 'P', descricao: 'Idosos 60+, gestantes, lactantes, PcD, autistas e pessoas com criança de colo',
    preferencial: 1, ativo: 1, ordem: 2, cor: null,
  },
];

class RepositorioDeTiposDeSenha {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {{ incluirInativos: boolean }} opcoes @returns {TipoDeSenha[]} */
  listar({ incluirInativos }) {
    return this.banco.buscarTodos(`SELECT * FROM tipos_de_senha ${incluirInativos ? '' : 'WHERE ativo = 1'} ORDER BY ordem, id`);
  }

  /** @returns {number} */
  contar() {
    return this.banco.contar('SELECT COUNT(*) AS total FROM tipos_de_senha');
  }

  /** @returns {void} */
  criarIniciais() {
    for (const tipo of TIPOS_DE_SENHA_INICIAIS) this.criar(tipo);
  }

  /** @param {number | null} id @returns {TipoDeSenha} */
  exigirPorId(id) {
    /** @type {TipoDeSenha | undefined} */
    const tipo = this.banco.buscarUm('SELECT * FROM tipos_de_senha WHERE id = ?', id);
    if (!tipo) throw new ErroHttp(404, `Tipo de senha não encontrado (id ${id}).`);
    return tipo;
  }

  /** @param {number | null} id @returns {TipoDeSenha} */
  exigirAtivo(id) {
    const tipo = this.exigirPorId(id);
    if (!tipo.ativo) throw new ErroHttp(404, `O tipo de senha ${tipo.nome} está desativado.`);
    return tipo;
  }

  /** Totem e painel antigos só sabem pedir "normal" ou "preferencial". @param {boolean} preferencial @returns {TipoDeSenha} */
  exigirAtivoPorPreferencia(preferencial) {
    const ativos = this.listar({ incluirInativos: false });
    const escolhido = ativos.find((tipo) => Boolean(tipo.preferencial) === preferencial) ?? ativos[0];
    if (!escolhido) throw new ErroHttp(404, 'Nenhum tipo de senha ativo: cadastre um em Cadastros › Tipos de senha.');
    return escolhido;
  }

  /** Ordem 0 (não informada): o botão novo vai para o fim do totem. @param {DadosDoTipoDeSenha} dados @returns {TipoDeSenha} */
  criar(dados) {
    this.exigirLetraLivre(dados.letra, null);
    const ordem = dados.ordem || this.banco.contar('SELECT COALESCE(MAX(ordem), 0) + 1 AS total FROM tipos_de_senha');
    const { idInserido } = this.banco.executar(
      'INSERT INTO tipos_de_senha (nome, letra, descricao, preferencial, ativo, ordem, cor) VALUES (?, ?, ?, ?, ?, ?, ?)',
      dados.nome, dados.letra, dados.descricao, dados.preferencial, dados.ativo, ordem, dados.cor,
    );
    this.aplicarCoresAutomaticas();
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @param {DadosDoTipoDeSenha} dados @returns {TipoDeSenha} */
  alterar(id, dados) {
    const atual = this.exigirPorId(id);
    this.exigirLetraLivre(dados.letra, atual.id);
    if (atual.ativo && !dados.ativo && this.contarAtivos() === 1) {
      throw new ErroHttp(400, `${atual.nome} é o único tipo de senha ativo: o totem ficaria sem opções. Ative outro antes.`);
    }
    this.banco.executar('UPDATE tipos_de_senha SET nome = ?, letra = ?, descricao = ?, preferencial = ?, ativo = ?, ordem = ?, cor = ? WHERE id = ?',
      dados.nome, dados.letra, dados.descricao, dados.preferencial, dados.ativo, dados.ordem, dados.cor, atual.id);
    this.aplicarCoresAutomaticas();
    return this.exigirPorId(atual.id);
  }

  /**
   * Grava a cor dos tipos ativos sem cor (fora o Normal e o Preferencial da paleta): totem, painel e TV usam a mesma.
   * Roda ao salvar um tipo e ao iniciar o servidor (tipos criados antes da v2.22).
   * @returns {void}
   */
  aplicarCoresAutomaticas() {
    for (const [id, cor] of coresAutomaticas(this.listar({ incluirInativos: false }))) {
      this.banco.executar('UPDATE tipos_de_senha SET cor = ? WHERE id = ?', cor, id);
    }
  }

  /** @returns {number} */
  contarAtivos() {
    return this.banco.contar('SELECT COUNT(*) AS total FROM tipos_de_senha WHERE ativo = 1');
  }

  /** A letra abre o código da senha (E001): repetida, dois tipos dividiriam a numeração. @param {string} letra @param {number | null} idPermitido */
  exigirLetraLivre(letra, idPermitido) {
    /** @type {TipoDeSenha | undefined} */
    const dono = this.banco.buscarUm('SELECT * FROM tipos_de_senha WHERE letra = ? AND id IS NOT ?', letra, idPermitido);
    if (dono) throw new ErroHttp(409, `A letra ${letra} já é do tipo ${dono.nome}${dono.ativo ? '' : ' (desativado)'}: escolha outra.`);
  }
}

module.exports = { RepositorioDeTiposDeSenha };

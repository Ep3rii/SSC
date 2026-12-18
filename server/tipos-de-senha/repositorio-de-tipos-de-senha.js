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
    return this.banco.buscarTodos(`SELECT * FROM tipos_de_senha ${incluirInativos ? 'WHERE arquivado = 0' : 'WHERE ativo = 1'} ORDER BY ordem, id`);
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
    if (!escolhido) throw new ErroHttp(404, 'Nenhum tipo de senha ativo: cadastre ou ative um em Gestão › Tipos de senha.');
    return escolhido;
  }

  /** Ordem 0 (não informada): o botão novo vai para o fim do totem. @param {DadosDoTipoDeSenha} dados @returns {TipoDeSenha} */
  criar(dados) {
    this.exigirLetraLivre(dados.letra, null);
    const { idInserido } = this.banco.executar(
      'INSERT INTO tipos_de_senha (nome, letra, descricao, preferencial, ativo, ordem, cor) VALUES (?, ?, ?, ?, ?, ?, ?)',
      dados.nome, dados.letra, dados.descricao, dados.preferencial, dados.ativo, Number.MAX_SAFE_INTEGER, dados.cor,
    );
    this.posicionar(idInserido, dados.ordem);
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
    this.banco.executar('UPDATE tipos_de_senha SET nome = ?, letra = ?, descricao = ?, preferencial = ?, ativo = ?, cor = ? WHERE id = ?',
      dados.nome, dados.letra, dados.descricao, dados.preferencial, dados.ativo, dados.cor, atual.id);
    this.posicionar(atual.id, dados.ordem || atual.ordem);
    this.aplicarCoresAutomaticas();
    return this.exigirPorId(atual.id);
  }

  /**
   * A ordem é a posição do botão no totem: a escolhida fica com o tipo, e os outros andam uma casa. As ordens ficam
   * sempre 1, 2, 3… sem repetir nem pular. 0 ou além do fim: o último lugar.
   * @param {number} id @param {number} ordemDesejada
   * @returns {void}
   */
  posicionar(id, ordemDesejada) {
    /** @type {{ id: number }[]} */
    const outros = this.banco.buscarTodos('SELECT id FROM tipos_de_senha WHERE id <> ? ORDER BY ordem, id', id);
    const posicao = ordemDesejada >= 1 ? Math.min(ordemDesejada, outros.length + 1) - 1 : outros.length;
    const emOrdem = [...outros.slice(0, posicao).map((tipo) => tipo.id), id, ...outros.slice(posicao).map((tipo) => tipo.id)];
    this.banco.emTransacao(() => emOrdem.forEach((cada, indice) => this.banco.executar('UPDATE tipos_de_senha SET ordem = ? WHERE id = ?', indice + 1, cada)));
  }

  /** Ordens repetidas de versões anteriores viram 1, 2, 3… (na ordem em que já apareciam). Roda ao iniciar o servidor. @returns {void} */
  normalizarOrdens() {
    /** @type {{ id: number }[]} */
    const todos = this.banco.buscarTodos('SELECT id FROM tipos_de_senha ORDER BY ordem, id');
    this.banco.emTransacao(() => todos.forEach(({ id }, indice) => this.banco.executar('UPDATE tipos_de_senha SET ordem = ? WHERE id = ?', indice + 1, id)));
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

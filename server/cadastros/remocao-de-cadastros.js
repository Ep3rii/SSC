// Excluir ou arquivar cadastros inativos (profissionais, guichês e consultórios, tipos de senha, usuários, TVs).
// Sem histórico, sai do banco de vez; com histórico (senhas, consultas, auditoria), só arquiva: some das listas e
// dos filtros, mas continua com o nome nos relatórios e na auditoria antigos, e pode voltar.
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
const { ErroHttp } = require('../comum/erro-http');

/**
 * @typedef {{ tabela: string, acao: string, rotulo: string, perfil: 'gerente' | 'admin', campoAtivo: string, arquivavel: boolean,
 *   referencias: [string, string][], soltar?: (banco: BancoDeDados, id: number) => void }} EntidadeRemovivel
 * referencias: [tabela, coluna] onde o cadastro aparece no histórico; soltar: o que não é histórico (configuração) e se ajusta
 */

/** @param {BancoDeDados} banco @param {string} tabela @param {string} coluna @param {number} id @returns {void} tira o id de uma lista JSON */
function tirarDaListaJson(banco, tabela, coluna, id) {
  /** @type {{ id: number, lista: string }[]} */
  const linhas = banco.buscarTodos(`SELECT id, ${coluna} AS lista FROM ${tabela} WHERE ${coluna} IS NOT NULL`);
  for (const linha of linhas) {
    const ids = /** @type {number[]} */ (JSON.parse(linha.lista));
    if (!ids.includes(id)) continue;
    const restantes = ids.filter((cada) => cada !== id);
    banco.executar(`UPDATE ${tabela} SET ${coluna} = ? WHERE id = ?`, restantes.length ? JSON.stringify(restantes) : null, linha.id);
  }
}

/** @type {Record<string, EntidadeRemovivel>} chave: como aparece no endereço (/api/cadastros/<chave>) */
const ENTIDADES = {
  profissionais: {
    tabela: 'profissionais', acao: 'profissional', rotulo: 'Profissional', perfil: 'gerente', campoAtivo: 'ativo', arquivavel: true,
    referencias: [['agendamentos', 'profissional_id'], ['bloqueios_de_agenda', 'profissional_id'], ['lista_de_espera', 'profissional_id']],
  },
  locais: {
    tabela: 'locais', acao: 'local', rotulo: 'Local', perfil: 'gerente', campoAtivo: 'ativo', arquivavel: true,
    referencias: [['senhas', 'local_id'], ['senhas', 'consultorio_id'], ['agendamentos', 'consultorio_id']],
    // o profissional fica sem consultório fixo, e a TV que só mostrava este local passa a mostrar todos
    soltar: (banco, id) => {
      banco.executar('UPDATE profissionais SET consultorio_id = NULL WHERE consultorio_id = ?', id);
      tirarDaListaJson(banco, 'tvs', 'locais', id);
    },
  },
  'tipos-de-senha': {
    tabela: 'tipos_de_senha', acao: 'tipo_de_senha', rotulo: 'Tipo de senha', perfil: 'gerente', campoAtivo: 'ativo', arquivavel: true,
    referencias: [['senhas', 'tipo_id']],
  },
  usuarios: {
    tabela: 'usuarios', acao: 'usuario', rotulo: 'Usuário', perfil: 'admin', campoAtivo: 'ativo', arquivavel: true,
    referencias: [
      ['senhas', 'criada_por'], ['senhas', 'chamada_por'], ['agendamentos', 'criado_por'], ['bloqueios_de_agenda', 'criado_por'],
      ['lista_de_espera', 'criado_por'], ['auditoria', 'usuario_id'],
    ],
  },
  tvs: {
    tabela: 'tvs', acao: 'tv', rotulo: 'TV', perfil: 'gerente', campoAtivo: 'ativa', arquivavel: false, referencias: [],
    // o aviso que só aparecia nesta TV passa a não aparecer em nenhuma (desligado), e não em todas
    soltar: (banco, id) => {
      /** @type {{ id: number, tvs: string }[]} */
      const avisos = banco.buscarTodos('SELECT id, tvs FROM avisos_da_tv WHERE tvs IS NOT NULL');
      for (const aviso of avisos.filter(({ tvs }) => JSON.parse(tvs).includes(id))) {
        const restantes = JSON.parse(aviso.tvs).filter((/** @type {number} */ cada) => cada !== id);
        banco.executar('UPDATE avisos_da_tv SET tvs = ?, ativo = ? WHERE id = ?', JSON.stringify(restantes), restantes.length ? 1 : 0, aviso.id);
      }
    },
  },
};

/** @typedef {{ id: number, nome: string, ativo: number }} CadastroRemovivel */

class RemocaoDeCadastros {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {string} chave @returns {EntidadeRemovivel} */
  exigirEntidade(chave) {
    const entidade = ENTIDADES[chave];
    if (!entidade) throw new ErroHttp(404, `Cadastro desconhecido: "${chave.slice(0, 30)}".`);
    return entidade;
  }

  /** @param {EntidadeRemovivel} entidade @param {number | null} id @returns {CadastroRemovivel} */
  exigirCadastro(entidade, id) {
    /** @type {CadastroRemovivel | undefined} */
    const cadastro = this.banco.buscarUm(`SELECT id, nome, ${entidade.campoAtivo} AS ativo FROM ${entidade.tabela} WHERE id = ?`, id);
    if (!cadastro) throw new ErroHttp(404, `${entidade.rotulo} não encontrado (id ${id}).`);
    return cadastro;
  }

  /** @param {EntidadeRemovivel} entidade @param {number} id @returns {number} quantos registros do histórico apontam para ele */
  contarHistorico(entidade, id) {
    return entidade.referencias.reduce((soma, [tabela, coluna]) => soma + this.banco.contar(`SELECT COUNT(*) AS total FROM ${tabela} WHERE ${coluna} = ?`, id), 0);
  }

  /** Para o painel escolher entre Excluir e Arquivar. @param {string} chave @returns {Record<number, number>} id → histórico, dos inativos */
  historicoDosInativos(chave) {
    const entidade = this.exigirEntidade(chave);
    /** @type {{ id: number }[]} */
    const inativos = this.banco.buscarTodos(`SELECT id FROM ${entidade.tabela} WHERE ${entidade.campoAtivo} = 0`);
    return Object.fromEntries(inativos.map(({ id }) => [id, this.contarHistorico(entidade, id)]));
  }

  /** @param {string} chave @returns {{ id: number, nome: string, historico: number }[]} */
  arquivados(chave) {
    const entidade = this.exigirEntidade(chave);
    if (!entidade.arquivavel) return [];
    /** @type {{ id: number, nome: string }[]} */
    const linhas = this.banco.buscarTodos(`SELECT id, nome FROM ${entidade.tabela} WHERE arquivado = 1 ORDER BY nome COLLATE NOCASE`);
    return linhas.map(({ id, nome }) => ({ id, nome, historico: this.contarHistorico(entidade, id) }));
  }

  /**
   * @param {string} chave @param {number | null} id @param {number} quemPede o usuário logado (não se exclui)
   * @returns {{ entidade: EntidadeRemovivel, cadastro: CadastroRemovivel }}
   */
  excluir(chave, id, quemPede) {
    const entidade = this.exigirEntidade(chave);
    const cadastro = this.exigirCadastro(entidade, id);
    if (entidade.tabela === 'usuarios' && cadastro.id === quemPede) throw new ErroHttp(400, 'Você não pode excluir o seu próprio usuário.');
    if (cadastro.ativo) throw new ErroHttp(400, `${entidade.rotulo} "${cadastro.nome}" está ativo. Inative antes de excluir.`);
    const historico = this.contarHistorico(entidade, cadastro.id);
    if (historico) {
      throw new ErroHttp(409, `${entidade.rotulo} "${cadastro.nome}" tem ${historico} registro(s) no histórico (senhas, consultas ou auditoria). Arquive em vez de excluir.`);
    }
    this.banco.emTransacao(() => {
      entidade.soltar?.(this.banco, cadastro.id);
      this.banco.executar(`DELETE FROM ${entidade.tabela} WHERE id = ?`, cadastro.id);
    });
    return { entidade, cadastro };
  }

  /**
   * Só inativos: o arquivado some das listas e dos filtros; desarquivar o devolve como inativo.
   * @param {string} chave @param {number | null} id @param {boolean} arquivado
   * @returns {{ entidade: EntidadeRemovivel, cadastro: CadastroRemovivel }}
   */
  arquivar(chave, id, arquivado) {
    const entidade = this.exigirEntidade(chave);
    if (!entidade.arquivavel) throw new ErroHttp(404, `${entidade.rotulo} não se arquiva: sem histórico, pode ser excluído.`);
    const cadastro = this.exigirCadastro(entidade, id);
    if (cadastro.ativo) throw new ErroHttp(400, `${entidade.rotulo} "${cadastro.nome}" está ativo. Inative antes de arquivar.`);
    this.banco.executar(`UPDATE ${entidade.tabela} SET arquivado = ? WHERE id = ?`, arquivado ? 1 : 0, cadastro.id);
    return { entidade, cadastro };
  }
}

module.exports = { ENTIDADES, RemocaoDeCadastros };

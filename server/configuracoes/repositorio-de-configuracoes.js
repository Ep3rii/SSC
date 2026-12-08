/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Configuracoes } from '../tipos' */
const { CONFIGURACOES_PADRAO, INATIVIDADES_MIN } = require('./configuracoes-padrao');

class RepositorioDeConfiguracoes {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {Configuracoes} */
  ler() {
    /** @type {{ chave: string, valor: string }[]} */
    const linhas = this.banco.buscarTodos('SELECT chave, valor FROM config');
    const salvas = Object.fromEntries(linhas.map(({ chave, valor }) => [chave, valor]));
    return { ...CONFIGURACOES_PADRAO, ...salvas };
  }

  /** Ignora chaves desconhecidas. @param {Record<string, unknown>} valores @returns {void} */
  salvar(valores) {
    const informadas = Object.keys(CONFIGURACOES_PADRAO).filter((chave) => valores[chave] !== undefined);
    for (const chave of informadas) this.salvarValor(chave, String(valores[chave]));
  }

  /** @param {string} chave @returns {string | null} */
  lerValor(chave) {
    /** @type {{ valor: string } | undefined} */
    const linha = this.banco.buscarUm('SELECT valor FROM config WHERE chave = ?', chave);
    return linha?.valor ?? null;
  }

  /** @param {string} chave @param {string} valor @returns {void} */
  salvarValor(chave, valor) {
    this.banco.executar('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', chave, valor);
  }

  /** @returns {number} */
  minutosDeInatividade() {
    const salvos = Number(this.ler().inatividade_min);
    return INATIVIDADES_MIN.includes(salvos) ? salvos : Number(CONFIGURACOES_PADRAO.inatividade_min);
  }
}

module.exports = { RepositorioDeConfiguracoes };

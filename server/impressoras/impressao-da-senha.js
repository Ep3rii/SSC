/** @import { Logger, Relogio, ResultadoDaImpressao, ImpressoraDoTotem } from '../tipos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { RepositorioDeImpressoras } from './repositorio-de-impressoras' */
/** @import { ImpressoraDeRede } from './impressora-de-rede' */
const { nomesDasTelas } = require('../aparencia/nomes-das-telas');
const { cupomDaSenha } = require('./cupom-da-senha');

const SEM_IMPRESSORA = 'Nenhuma impressora de rede cadastrada: cadastre em Configurações › Impressoras do totem.';

/**
 * A senha do totem na térmica de rede, pelo servidor. Uma falha nunca impede a senha: o totem mostra o código
 * na tela, com o motivo, e a situação fica na impressora para a recepção ver.
 */
class ImpressaoDaSenha {
  /**
   * @param {{ impressoras: RepositorioDeImpressoras, impressora: Pick<ImpressoraDeRede, 'imprimir'>,
   *   configuracoes: Pick<RepositorioDeConfiguracoes, 'ler'>, relogio: Relogio, logger: Pick<Logger, 'info'> }} dependencias
   */
  constructor({ impressoras, impressora, configuracoes, relogio, logger }) {
    this.impressoras = impressoras;
    this.impressora = impressora;
    this.configuracoes = configuracoes;
    this.relogio = relogio;
    this.logger = logger;
  }

  /**
   * @param {{ codigo: string, tipo: string, aFrente: number, linkDoCelular: string | null, impressoraId: number | null }} senha
   * @returns {Promise<ResultadoDaImpressao>}
   */
  async imprimirDoTotem({ codigo, tipo, aFrente, linkDoCelular, impressoraId }) {
    const alvo = this.impressoras.daVez(impressoraId);
    if (!alvo) return { ok: false, erro: SEM_IMPRESSORA };
    return this.enviar(alvo, { codigo, tipo, aFrente, linkDoCelular });
  }

  /** "Imprimir teste" em Configurações. @param {number | null} id @returns {Promise<ResultadoDaImpressao>} */
  imprimirTeste(id) {
    return this.enviar(this.impressoras.exigirPorId(id), { codigo: 'TESTE', tipo: 'Impressão de teste do SSC', aFrente: null, linkDoCelular: null });
  }

  /**
   * @param {ImpressoraDoTotem} alvo
   * @param {{ codigo: string, tipo: string, aFrente: number | null, linkDoCelular: string | null }} conteudo
   * @returns {Promise<ResultadoDaImpressao>}
   */
  async enviar(alvo, conteudo) {
    const quando = this.relogio();
    const cupom = cupomDaSenha({ ...conteudo, clinica: nomesDasTelas(this.configuracoes.ler()).impressao ?? '', quando, largura: alvo.largura });
    try {
      const papel = await this.impressora.imprimir(alvo.endereco, alvo.porta, cupom);
      this.impressoras.registrarResultado(alvo.id, { situacao: papel === 'pouco_papel' ? 'pouco_papel' : 'ok', erro: null, em: quando.toISOString() });
      return { ok: true, erro: null };
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      this.impressoras.registrarResultado(alvo.id, { situacao: 'erro', erro: motivo, em: quando.toISOString() });
      this.logger.info('impressao_falhou', { impressora: alvo.nome, motivo });
      return { ok: false, erro: motivo };
    }
  }
}

module.exports = { ImpressaoDaSenha };

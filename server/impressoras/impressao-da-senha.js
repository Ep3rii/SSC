/** @import { Logger, Relogio, ResultadoDaImpressao, ImpressoraDoTotem } from '../tipos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { RepositorioDeImpressoras } from './repositorio-de-impressoras' */
/** @import { ImpressoraDeRede } from './impressora-de-rede' */
/** @import { RepositorioDeProgramas } from './repositorio-de-programas' */
/** @import { FilaDosProgramas } from './fila-dos-programas' */
/** @import { DadosDoCupom } from './cupom-da-senha' */
/** @import { LogoImpresso } from '../aparencia/logo-impresso' */
const { nomesDasTelas } = require('../aparencia/nomes-das-telas');
const { cupomDaSenha } = require('./cupom-da-senha');
const { NOMES_DAS_LINGUAGENS } = require('./linguagens-de-impressao');
const { paraAVersao, senhaDesenhada } = require('./senha-desenhada');

const SEM_IMPRESSORA = 'Nenhuma impressora cadastrada: cadastre em Configurações › Impressoras do totem.';

/**
 * A senha do totem pelo servidor: na térmica de rede, ou na impressora de um computador do totem, pelo programa de
 * impressão instalado nele. Uma falha nunca impede a senha: o totem mostra o código
 * na tela, com o motivo, e a situação fica na impressora para a recepção ver.
 */
class ImpressaoDaSenha {
  /**
   * @param {{ impressoras: RepositorioDeImpressoras, impressora: Pick<ImpressoraDeRede, 'imprimir'>,
   *   programas: Pick<RepositorioDeProgramas, 'exigirPorId'>, fila: Pick<FilaDosProgramas, 'enviar'>,
   *   configuracoes: Pick<RepositorioDeConfiguracoes, 'ler'>, logoImpresso: Pick<LogoImpresso, 'ler'>, relogio: Relogio,
   *   logger: Pick<Logger, 'info'> }} dependencias
   */
  constructor({ impressoras, impressora, programas, fila, configuracoes, logoImpresso, relogio, logger }) {
    this.logoImpresso = logoImpresso;
    this.impressoras = impressoras;
    this.impressora = impressora;
    this.programas = programas;
    this.fila = fila;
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

  /**
   * "Imprimir teste" em Configurações: a senha de teste diz como saiu (linguagem e papel), para a recepção conferir a escolha.
   * @param {number | null} id @returns {Promise<ResultadoDaImpressao>}
   */
  imprimirTeste(id) {
    const alvo = this.impressoras.exigirPorId(id);
    const como = alvo.programa_id ? NOMES_DAS_LINGUAGENS[alvo.linguagem] ?? alvo.linguagem : 'ESC/POS';
    return this.enviar(alvo, { codigo: 'TESTE', tipo: `Teste do SSC · ${como} · papel de ${alvo.largura} mm`, aFrente: null, linkDoCelular: null });
  }

  /**
   * @param {ImpressoraDoTotem} alvo
   * @param {{ codigo: string, tipo: string, aFrente: number | null, linkDoCelular: string | null }} conteudo
   * @returns {Promise<ResultadoDaImpressao>}
   */
  async enviar(alvo, conteudo) {
    const quando = this.relogio();
    const dados = { ...conteudo, clinica: nomesDasTelas(this.configuracoes.ler()).impressao ?? '', quando, largura: alvo.largura, logo: this.logoImpresso.ler() };
    try {
      const papel = alvo.programa_id
        ? await this.imprimirPeloPrograma(alvo.programa_id, alvo, dados)
        : await this.impressora.imprimir(alvo.endereco, alvo.porta, cupomDaSenha(dados));
      this.impressoras.registrarResultado(alvo.id, { situacao: papel === 'pouco_papel' ? 'pouco_papel' : 'ok', erro: null, em: quando.toISOString() });
      return { ok: true, erro: null };
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      this.impressoras.registrarResultado(alvo.id, { situacao: 'erro', erro: motivo, em: quando.toISOString() });
      this.logger.info('impressao_falhou', { impressora: alvo.nome, motivo });
      return { ok: false, erro: motivo };
    }
  }

  /**
   * Pelo programa de impressão do computador do totem, que desenha a senha pelo driver da impressora.
   * @param {string} programaId @param {ImpressoraDoTotem} alvo @param {DadosDoCupom} dados
   * @returns {Promise<string>} a situação do papel: ok ou pouco_papel
   */
  async imprimirPeloPrograma(programaId, alvo, dados) {
    const { computador, versao } = this.programas.exigirPorId(programaId);
    const resultado = await this.fila.enviar(programaId, {
      impressora: alvo.impressora_local ?? '', senha: paraAVersao(senhaDesenhada(dados), versao), computador, linguagem: alvo.linguagem ?? 'automatico',
    });
    if (!resultado.ok) throw new Error(resultado.erro || `A impressora do computador ${computador} não imprimiu.`);
    return resultado.situacao ?? 'ok';
  }
}

module.exports = { ImpressaoDaSenha };

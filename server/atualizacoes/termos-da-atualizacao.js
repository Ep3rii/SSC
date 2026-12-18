/** @import { ArquivoDaVersao, PacoteDaVersao, Relogio, SituacaoDaAtualizacao, TermosDaVersaoNova } from '../tipos' */
const fs = require('node:fs');
const { blocoDoAceite, ultimaVersaoAceita, versaoDosTermos } = require('../instalacao/aceite-dos-termos');

/** O Atualizar agora instala sem a página de aceite do instalador: o aceite acontece no painel, com o texto à vista. */
const FORMA_DO_ACEITE = 'no painel, ao pedir o Atualizar agora, depois de ler os Termos da versão nova';

/**
 * Os Termos de Licença de Uso da versão nova no "Atualizar agora" (edição AT). Vêm à parte na versão publicada e são
 * conferidos com o manifesto assinado antes de aparecer no painel. Quando a versão dos Termos é outra que a do último
 * aceite desta instalação (termos-aceitos.txt, o mesmo registro dos instaladores), o painel mostra o texto e só
 * atualiza com o aceite, que fica registrado com quem aceitou.
 */
class TermosDaAtualizacao {
  /**
   * @param {{ baixarConferido: (pacote: PacoteDaVersao, arquivo: ArquivoDaVersao) => Promise<Buffer>,
   *   arquivoDoRegistro: string, relogio: Relogio }} dependencias
   */
  constructor({ baixarConferido, arquivoDoRegistro, relogio }) {
    this.baixarConferido = baixarConferido;
    this.arquivoDoRegistro = arquivoDoRegistro;
    this.relogio = relogio;
    /** Os Termos já conferidos, por versão do SSC: o painel e o instalar pedem os mesmos. @type {Map<string, { versao: string, texto: string }>} */
    this.conferidos = new Map();
  }

  /**
   * @param {NonNullable<SituacaoDaAtualizacao['disponivel']>} disponivel
   * @returns {Promise<TermosDaVersaoNova | null>} null: versão publicada sem Termos à parte ou sem assinatura (o instalador recusa)
   */
  async daVersao(disponivel) {
    const { instalador, manifesto, assinatura, termos } = disponivel;
    if (!termos || !instalador || !manifesto || !assinatura) return null;
    const conferidos = this.conferidos.get(disponivel.versao) ?? await this.conferir({ instalador, manifesto, assinatura }, termos);
    this.conferidos.set(disponivel.versao, conferidos);
    const aceitaAqui = ultimaVersaoAceita(this.lerRegistro());
    return { ...conferidos, aceitaAqui, precisaAceitar: conferidos.versao !== aceitaAqui };
  }

  /** @param {PacoteDaVersao} pacote @param {ArquivoDaVersao} termos @returns {Promise<{ versao: string, texto: string }>} */
  async conferir(pacote, termos) {
    const texto = (await this.baixarConferido(pacote, termos)).toString('utf8');
    const versao = versaoDosTermos(texto);
    if (!versao) throw new Error(`Os Termos da versão nova não têm a linha "Versão dos termos: X.Y" (arquivo ${termos.nome}).`);
    return { versao, texto };
  }

  /**
   * @param {TermosDaVersaoNova} termos @param {string} usuario quem aceitou @param {string} versaoDoSsc a versão que vai instalar
   * @returns {void}
   */
  registrarAceite(termos, usuario, versaoDoSsc) {
    const bloco = blocoDoAceite({ versaoDosTermos: termos.versao, quando: this.relogio(), usuario, forma: FORMA_DO_ACEITE, versaoDoSsc });
    fs.appendFileSync(this.arquivoDoRegistro, bloco, { mode: 0o600 });
  }

  /** @returns {string} vazio se ainda não houver aceite registrado */
  lerRegistro() {
    try {
      return fs.readFileSync(this.arquivoDoRegistro, 'utf8');
    } catch {
      return '';
    }
  }
}

module.exports = { TermosDaAtualizacao };

/** @import { ImpressoraDoComputador, ResultadoDoPrograma, TrabalhoDeImpressao } from '../server/tipos' */
/** @import { Pedir } from './pedido-seguro' */

/** O servidor segura o pedido até 25 s esperando uma senha; um pouco mais que isso e a conexão caiu. */
const PRAZO_DO_PEDIDO_MS = 35_000;

/**
 * @typedef {{ id: string, segredo: string }} IdentidadeDoPrograma
 * @typedef {{ computador: string, sistema: string, versao: string, impressoras: ImpressoraDoComputador[] }} InformacoesDoComputador
 */

/** As chamadas do programa ao servidor do SSC, sempre com o id e o segredo deste computador. */
class ConexaoComOServidor {
  /** @param {{ endereco: string, identidade: IdentidadeDoPrograma, pedir?: Pedir }} dependencias endereco: http ou https, conforme o canal */
  constructor({ endereco, identidade, pedir = fetch }) {
    this.endereco = endereco;
    this.identidade = identidade;
    this.pedir = pedir;
  }

  /** @param {InformacoesDoComputador} informacoes @returns {Promise<{ aprovado: boolean }>} */
  conectar(informacoes) {
    return this.chamar('POST', '/conectar', informacoes);
  }

  /** @returns {Promise<TrabalhoDeImpressao | null>} */
  async proximoTrabalho() {
    return (await this.chamar('GET', '/trabalho')).trabalho;
  }

  /** @param {string} id @param {ResultadoDoPrograma} resultado @returns {Promise<void>} */
  async responder(id, resultado) {
    await this.chamar('POST', `/trabalho/${encodeURIComponent(id)}`, resultado);
  }

  /**
   * @param {string} metodo @param {string} caminho @param {unknown} [corpo]
   * @returns {Promise<any>} o JSON da resposta; um status de erro vira Error com .status
   */
  async chamar(metodo, caminho, corpo) {
    const resposta = await this.pedir(`${this.endereco}/api/programa-de-impressao${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Programa ${this.identidade.id}:${this.identidade.segredo}` },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(PRAZO_DO_PEDIDO_MS),
    });
    const conteudo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw Object.assign(new Error(conteudo.erro ?? `O servidor respondeu ${resposta.status} em ${caminho}.`), { status: resposta.status });
    return conteudo;
  }
}

/**
 * @param {string} endereco ex.: http://192.168.0.10:3000 @param {Pedir} [pedir] @param {number} [prazoMs]
 * @returns {Promise<boolean>} se ali responde um servidor do SSC
 */
async function ehOServidorDoSsc(endereco, pedir = fetch, prazoMs = 800) {
  const resposta = await pedir(`${endereco}/api/programa-de-impressao/ola`, { signal: AbortSignal.timeout(prazoMs) });
  return resposta.ok && (await resposta.json()).ssc === true;
}

module.exports = { ConexaoComOServidor, ehOServidorDoSsc };

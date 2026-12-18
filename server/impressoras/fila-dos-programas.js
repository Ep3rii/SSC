/** @import { ResultadoDoPrograma, SenhaDesenhada, TrabalhoDeImpressao } from '../tipos' */
const { randomUUID } = require('node:crypto');

/**
 * @typedef {{ trabalho: TrabalhoDeImpressao, programaId: string, retirado: boolean, responder: (resultado: ResultadoDoPrograma) => void,
 *   falhar: (motivo: string) => void, vigiarRetirada: () => void }} TrabalhoNaFila
 * @typedef {{ entregar: (trabalho: TrabalhoDeImpressao) => void }} ProgramaAguardando
 */

/**
 * Entrega as senhas aos programas de impressão. O programa chama o servidor e espera (até 25 s) por uma senha;
 * o totem espera o resultado para mostrar o motivo de uma falha. Fica na memória: uma senha não impressa em
 * poucos segundos não deve sair horas depois, quando o paciente já foi embora.
 */
class FilaDosProgramas {
  /** @param {{ prazoDeRetiradaMs?: number, prazoDoResultadoMs?: number, agora?: () => number }} [prazos] */
  constructor({ prazoDeRetiradaMs = 5000, prazoDoResultadoMs = 20_000, agora = Date.now } = {}) {
    this.prazoDeRetiradaMs = prazoDeRetiradaMs;
    this.prazoDoResultadoMs = prazoDoResultadoMs;
    this.agora = agora;
    /** @type {Map<string, number>} programa id -> quando pediu uma senha ou respondeu pela última vez */
    this.ultimoContato = new Map();
    /** @type {Map<string, ProgramaAguardando>} */
    this.aguardando = new Map();
    /** @type {Map<string, TrabalhoNaFila[]>} */
    this.pendentes = new Map();
    /** @type {Map<string, TrabalhoNaFila>} trabalho id -> trabalho retirado, à espera do resultado */
    this.emImpressao = new Map();
  }

  /**
   * O programa pede a próxima senha: a pendente, ou a que chegar durante a espera; null se nenhuma chegar. Se a conexão
   * dele cair durante a espera ([conexao] abortada), ele deixa de aguardar: a senha seguinte espera o próximo pedido,
   * em vez de ir para uma conexão morta.
   * @param {string} programaId @param {number} esperaMs @param {AbortSignal} [conexao]
   * @returns {Promise<TrabalhoDeImpressao | null>}
   */
  aguardarTrabalho(programaId, esperaMs, conexao) {
    this.ultimoContato.set(programaId, this.agora());
    const pendente = this.pendentes.get(programaId)?.shift();
    if (pendente) return Promise.resolve(this.retirar(pendente));
    return new Promise((entregue) => {
      const parar = () => {
        clearTimeout(desistir);
        conexao?.removeEventListener('abort', parar);
        if (this.aguardando.get(programaId) === programa) this.aguardando.delete(programaId);
        entregue(null);
      };
      const desistir = setTimeout(parar, esperaMs);
      /** @type {ProgramaAguardando} */
      const programa = {
        entregar: (trabalho) => {
          clearTimeout(desistir);
          conexao?.removeEventListener('abort', parar);
          entregue(trabalho);
        },
      };
      this.aguardando.set(programaId, programa);
      conexao?.addEventListener('abort', parar, { once: true });
    });
  }

  /**
   * A senha saiu para uma conexão que fechou antes de entregá-la: volta para a frente da fila do programa.
   * @param {string} trabalhoId @returns {void}
   */
  devolver(trabalhoId) {
    const naFila = this.emImpressao.get(trabalhoId);
    if (!naFila) return;
    this.emImpressao.delete(trabalhoId);
    naFila.retirado = false;
    this.pendentes.set(naFila.programaId, [naFila, ...(this.pendentes.get(naFila.programaId) ?? [])]);
    naFila.vigiarRetirada();
  }

  /**
   * Imprimindo outra senha, ou em contato há pouco: o programa está vivo, e a senha pendente espera a vez dela.
   * @param {string} programaId @returns {boolean}
   */
  programaAtivo(programaId) {
    const imprimindo = [...this.emImpressao.values()].some((naFila) => naFila.programaId === programaId);
    return imprimindo || this.agora() - (this.ultimoContato.get(programaId) ?? -Infinity) < this.prazoDeRetiradaMs;
  }

  /**
   * Só o programa que retirou a senha responde por ela: outro (com o id do trabalho em mãos) não muda o que o totem mostra.
   * @param {string} programaId @param {string} trabalhoId @param {ResultadoDoPrograma} resultado
   * @returns {boolean} false se o prazo já tinha passado ou o trabalho não é deste programa
   */
  responder(programaId, trabalhoId, resultado) {
    const naFila = this.emImpressao.get(trabalhoId);
    if (!naFila || naFila.programaId !== programaId) return false;
    this.ultimoContato.set(programaId, this.agora());
    naFila.responder(resultado);
    return true;
  }

  /**
   * Manda a senha ao programa e espera o resultado. Rejeita com o motivo se ninguém retirar a senha a tempo: o prazo
   * de retirada conta do último contato do programa (a segunda senha seguida espera ele imprimir a primeira), e o do
   * resultado limita a espera toda.
   * @param {string} programaId @param {{ impressora: string, senha: SenhaDesenhada, computador: string, linguagem: string }} pedido
   * @returns {Promise<ResultadoDoPrograma>}
   */
  enviar(programaId, { impressora, senha, computador, linguagem }) {
    return new Promise((resolver, rejeitar) => {
      /** @type {TrabalhoNaFila} */
      const naFila = {
        trabalho: { id: randomUUID(), impressora, senha, linguagem }, programaId, retirado: false,
        responder: () => {}, falhar: () => {}, vigiarRetirada: () => {},
      };
      /** @type {NodeJS.Timeout | undefined} */
      let prazoDaRetirada;
      const encerrar = () => {
        clearTimeout(prazoDaRetirada);
        clearTimeout(prazoDoResultado);
        this.emImpressao.delete(naFila.trabalho.id);
        this.pendentes.set(programaId, (this.pendentes.get(programaId) ?? []).filter((outro) => outro !== naFila));
      };
      naFila.responder = (resultado) => { encerrar(); resolver(resultado); };
      naFila.falhar = (motivo) => { encerrar(); rejeitar(new Error(motivo)); };
      const conferirRetirada = () => {
        if (naFila.retirado) return;
        if (this.programaAtivo(programaId)) {
          naFila.vigiarRetirada();
          return;
        }
        naFila.falhar(`O programa de impressão do computador ${computador} não respondeu. Confira se o computador está ligado.`);
      };
      naFila.vigiarRetirada = () => {
        clearTimeout(prazoDaRetirada);
        prazoDaRetirada = setTimeout(conferirRetirada, this.prazoDeRetiradaMs);
      };
      naFila.vigiarRetirada();
      const prazoDoResultado = setTimeout(() => naFila.falhar(`A impressão no computador ${computador} demorou demais.`), this.prazoDoResultadoMs);
      this.colocarNaFila(programaId, naFila);
    });
  }

  /** @param {string} programaId @param {TrabalhoNaFila} naFila @returns {void} */
  colocarNaFila(programaId, naFila) {
    const programa = this.aguardando.get(programaId);
    if (programa) {
      this.aguardando.delete(programaId);
      programa.entregar(this.retirar(naFila));
      return;
    }
    this.pendentes.set(programaId, [...(this.pendentes.get(programaId) ?? []), naFila]);
  }

  /** @param {TrabalhoNaFila} naFila @returns {TrabalhoDeImpressao} */
  retirar(naFila) {
    naFila.retirado = true;
    this.emImpressao.set(naFila.trabalho.id, naFila);
    return naFila.trabalho;
  }
}

module.exports = { FilaDosProgramas };

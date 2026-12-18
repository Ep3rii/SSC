/** @import { Relogio } from '../tipos' */

const MINUTO_MS = 60_000;
const ERROS_POR_USUARIO = 5;
const BLOQUEIO_MAXIMO_POR_USUARIO_MIN = 30;
const ERROS_POR_IP = 20;
const JANELA_POR_IP_MS = 15 * MINUTO_MS;
const ESQUECER_APOS_MS = 60 * MINUTO_MS;
const ERROS_POR_CONTA = 10;
const JANELA_POR_CONTA_MS = 15 * MINUTO_MS;
/** Atraso, e não bloqueio longo: quem errasse de propósito não deixaria o administrador de fora por muito tempo. */
const ESPERA_DA_CONTA_MS = 30_000;

/** @typedef {{ falhas: number, bloqueios: number, bloqueadoAte: number, inicio: number }} Contagem */

/**
 * Contra força bruta no login:
 * - usuário + IP: 5 erros bloqueiam por 1 minuto, dobrando a cada novo bloqueio, até 30;
 * - IP, com qualquer usuário: 20 erros em 15 minutos bloqueiam por 15 minutos;
 * - conta, de qualquer IP (quem troca de IP na rede para seguir tentando): depois de 10 erros em 15 minutos, uma
 *   tentativa a cada 30 segundos.
 */
class LimiteDeTentativas {
  /** @param {{ relogio: Relogio }} dependencias */
  constructor({ relogio }) {
    this.relogio = relogio;
    /** @type {Map<string, Contagem>} */
    this.contagens = new Map();
  }

  /** @param {string} ip @param {string} usuario @returns {number} segundos até liberar; 0 se liberado */
  segundosBloqueado(ip, usuario) {
    const agora = this.agora();
    const fim = Math.max(...this.chaves(ip, usuario).map((chave) => this.contagens.get(chave)?.bloqueadoAte ?? 0));
    return Math.max(0, Math.ceil((fim - agora) / 1000));
  }

  /** @param {string} ip @param {string} usuario @returns {boolean} true se ficou bloqueado */
  registrarFalha(ip, usuario) {
    const [chaveDoUsuario, chaveDoIp, chaveDaConta] = this.chaves(ip, usuario);
    this.contarFalhaDoUsuario(this.contagem(chaveDoUsuario));
    this.contarFalhaDoIp(this.contagem(chaveDoIp));
    this.contarFalhaDaConta(this.contagem(chaveDaConta));
    return this.segundosBloqueado(ip, usuario) > 0;
  }

  /** @param {string} ip @param {string} usuario @returns {void} */
  esquecerFalhas(ip, usuario) {
    const [chaveDoUsuario, , chaveDaConta] = this.chaves(ip, usuario);
    this.contagens.delete(chaveDoUsuario);
    this.contagens.delete(chaveDaConta);
  }

  /** Evita que o mapa cresça sem limite. @returns {void} */
  descartarAntigas() {
    const agora = this.agora();
    const antigas = [...this.contagens].filter(([, { bloqueadoAte, inicio }]) => bloqueadoAte < agora && agora - inicio > ESQUECER_APOS_MS);
    for (const [chave] of antigas) this.contagens.delete(chave);
  }

  /** @param {Contagem} contagem @returns {void} */
  contarFalhaDoUsuario(contagem) {
    contagem.falhas += 1;
    if (contagem.falhas < ERROS_POR_USUARIO) return;
    const minutos = Math.min(BLOQUEIO_MAXIMO_POR_USUARIO_MIN, 2 ** contagem.bloqueios);
    contagem.bloqueadoAte = this.agora() + minutos * MINUTO_MS;
    contagem.bloqueios += 1;
    contagem.falhas = 0;
  }

  /** @param {Contagem} contagem @returns {void} */
  contarFalhaDoIp(contagem) {
    const agora = this.agora();
    if (agora - contagem.inicio > JANELA_POR_IP_MS) Object.assign(contagem, { falhas: 0, inicio: agora });
    contagem.falhas += 1;
    if (contagem.falhas >= ERROS_POR_IP) Object.assign(contagem, { bloqueadoAte: agora + JANELA_POR_IP_MS, falhas: 0, inicio: agora });
  }

  /** @param {Contagem} contagem @returns {void} */
  contarFalhaDaConta(contagem) {
    const agora = this.agora();
    if (agora - contagem.inicio > JANELA_POR_CONTA_MS) Object.assign(contagem, { falhas: 0, inicio: agora });
    contagem.falhas += 1;
    if (contagem.falhas >= ERROS_POR_CONTA) contagem.bloqueadoAte = agora + ESPERA_DA_CONTA_MS;
  }

  /** @param {string} chave @returns {Contagem} */
  contagem(chave) {
    const existente = this.contagens.get(chave) ?? { falhas: 0, bloqueios: 0, bloqueadoAte: 0, inicio: this.agora() };
    this.contagens.set(chave, existente);
    return existente;
  }

  /** @param {string} ip @param {string} usuario @returns {[string, string, string]} */
  chaves(ip, usuario) {
    return [`usuario|${ip}|${usuario.toLowerCase()}`, `ip|${ip}`, `conta|${usuario.toLowerCase()}`];
  }

  /** @returns {number} */
  agora() {
    return this.relogio().getTime();
  }
}

module.exports = { LimiteDeTentativas };

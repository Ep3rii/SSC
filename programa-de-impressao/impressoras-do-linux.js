// Impressoras do Linux pelo CUPS (lpstat, lp, cancel): a senha vai como PDF de uma página, no tamanho exato,
// e o filtro do CUPS converte para a linguagem de cada impressora.
/** @import { ImpressoraDoComputador, ResultadoDoPrograma, SenhaDesenhada } from '../server/tipos' */
const { pdfDaSenha } = require('./pdf-da-senha');
const { textoDoMotivo } = require('./motivos-da-impressora');

/** @typedef {(comando: string, argumentos: string[], entrada?: Buffer) => Promise<string>} Executar */

/** Quanto tempo a senha pode ficar na fila do CUPS: depois disso é cancelada, para não sair depois. */
const ESPERA_DA_FILA_MS = 15_000;
const INTERVALO_DA_CONFERENCIA_MS = 500;

class ImpressorasDoLinux {
  /** @param {{ executar: Executar, esperar: (ms: number) => Promise<void> }} dependencias */
  constructor({ executar, esperar }) {
    this.executar = executar;
    this.esperar = esperar;
  }

  /** @returns {Promise<ImpressoraDoComputador[]>} */
  async listar() {
    const nomes = await this.nomes();
    const padrao = /:\s*(\S+)\s*$/.exec(await this.executar('lpstat', ['-d']).catch(() => ''))?.[1];
    const desativadas = await this.desativadas();
    return nomes.map((nome) => ({ nome, padrao: nome === padrao, situacao: desativadas.has(nome) ? 'desligada' : 'pronta' }));
  }

  /** @returns {Promise<string[]>} as filas do CUPS */
  async nomes() {
    return (await this.executar('lpstat', ['-e'])).split('\n').map((linha) => linha.trim()).filter(Boolean);
  }

  /** "printer X disabled since...": o CUPS desativa a fila quando a impressora some ou falha. @returns {Promise<Set<string>>} */
  async desativadas() {
    const linhas = (await this.executar('lpstat', ['-p']).catch(() => '')).split('\n');
    return new Set(linhas.map((linha) => /^printer (\S+) disabled/.exec(linha)?.[1]).filter((nome) => nome !== undefined));
  }

  /** @param {string} impressora @param {SenhaDesenhada} senha @param {string} documento @returns {Promise<ResultadoDoPrograma>} */
  async imprimir(impressora, senha, documento) {
    if (!(await this.nomes()).includes(impressora)) return { ok: false, erro: textoDoMotivo('nao_encontrada', impressora) };
    if ((await this.desativadas()).has(impressora)) return { ok: false, erro: textoDoMotivo('desligada', impressora) };
    const { pdf, alturaMm } = pdfDaSenha(senha);
    const media = `media=Custom.${senha.largura}x${Math.ceil(alturaMm)}mm`;
    const saida = await this.executar('lp', ['-d', impressora, '-t', documento, '-o', media, '-o', 'print-scaling=none'], pdf);
    const trabalho = /request id is (\S+)/.exec(saida)?.[1];
    if (!trabalho) return { ok: false, erro: textoDoMotivo('falha', impressora, saida.trim()) };
    return this.esperarAFila(impressora, trabalho);
  }

  /** @param {string} impressora @param {string} trabalho @returns {Promise<ResultadoDoPrograma>} */
  async esperarAFila(impressora, trabalho) {
    for (let esperado = 0; esperado < ESPERA_DA_FILA_MS; esperado += INTERVALO_DA_CONFERENCIA_MS) {
      const fila = await this.executar('lpstat', ['-o', impressora]).catch(() => '');
      if (!fila.split('\n').some((linha) => linha.startsWith(`${trabalho} `))) return { ok: true, situacao: 'ok' };
      if ((await this.desativadas()).has(impressora)) return this.cancelar(trabalho, 'desligada', impressora);
      await this.esperar(INTERVALO_DA_CONFERENCIA_MS);
    }
    return this.cancelar(trabalho, 'demorou', impressora);
  }

  /** @param {string} trabalho @param {string} motivo @param {string} impressora @returns {Promise<ResultadoDoPrograma>} */
  async cancelar(trabalho, motivo, impressora) {
    await this.executar('cancel', [trabalho]).catch(() => '');
    return { ok: false, erro: textoDoMotivo(motivo, impressora) };
  }
}

module.exports = { ImpressorasDoLinux };

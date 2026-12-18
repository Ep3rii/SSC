// Cópia do backup diário fora do servidor: num pen drive, num HD externo ou numa pasta da rede. Se o computador
// do SSC quebrar, é essa cópia que traz a clínica de volta. Falhas e disco quase cheio viram alerta no painel.
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { AlertaDoBackup, CopiaDoBackupListada, EspacoEmDisco, Relogio, SituacaoDaCopiaDoBackup } from '../tipos' */
/** @import { BackupDiario } from './backup-diario' */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { dataHoraLocal, dataHoraLocalSegundosAntes } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');
const { cifragemDaSenha } = require('./backup-cifrado');

const TAMANHO_MINIMO_DA_SENHA = 8;
const GB = 1024 ** 3;
const ATRASO_TOLERADO_S = 2 * 24 * 3600;
/** O painel pergunta pela situação a cada poucos segundos: a pasta da rede é medida no máximo uma vez por minuto. */
const MEDICAO_VALE_MS = 60_000;
// cifragem: o sal e a chave derivada da senha da cópia (JSON), nunca a senha
const CHAVES = { destino: 'backup_destino', desde: 'backup_destino_em', ultima: 'backup_copia_em', erro: 'backup_copia_erro', cifragem: 'backup_cifragem' };

/**
 * @typedef {Pick<import('./pasta-da-copia-em-thread').PastaDaCopiaEmThread, 'conferirGravavel' | 'copiar' | 'listar' | 'medir' | 'trazer'>} PastaDaCopia
 * @typedef {{ espaco: EspacoEmDisco | null, respondeu: boolean }} MedicaoDoDestino
 */

/** @param {string} pasta @returns {EspacoEmDisco} */
function medirEspacoLivre(pasta) {
  const { bavail, blocks, bsize } = fs.statfsSync(pasta);
  return { livre: bavail * bsize, total: blocks * bsize };
}

/** @param {EspacoEmDisco} espaco @returns {boolean} menos de 1 GB ou de 10% livre */
const quaseCheio = ({ livre, total }) => livre < GB || livre < total * 0.1;

/** @param {number} bytes @returns {string} */
const emGb = (bytes) => `${(bytes / GB).toFixed(1).replace('.', ',')} GB`;

/**
 * Cópia do backup diário fora do servidor. Tudo o que toca a pasta escolhida passa pela [pastaDaCopia] (uma thread com
 * prazo): um pen drive tirado ou uma pasta da rede fora do ar não param as chamadas.
 */
class CopiaExternaDoBackup {
  /**
   * @param {{ configuracoes: RepositorioDeConfiguracoes, backup: BackupDiario, diasMantidos: number, relogio: Relogio,
   *   pastaDaCopia: PastaDaCopia, medirEspaco?: (pasta: string) => EspacoEmDisco }} dependencias medirEspaco: o disco do próprio servidor
   */
  constructor({ configuracoes, backup, diasMantidos, relogio, pastaDaCopia, medirEspaco = medirEspacoLivre }) {
    this.configuracoes = configuracoes;
    this.backup = backup;
    this.diasMantidos = diasMantidos;
    this.relogio = relogio;
    this.pastaDaCopia = pastaDaCopia;
    this.medirEspaco = medirEspaco;
    /** @type {{ destino: string, em: number, medicao: Promise<MedicaoDoDestino> } | null} */
    this.ultimaMedicao = null;
    /** a cópia em andamento: o "Copiar agora" e a manutenção não copiam duas vezes ao mesmo tempo */
    /** @type {Promise<string | null> | null} */
    this.copiaEmAndamento = null;
  }

  /** @returns {string} a pasta escolhida, ou vazio (cópia desligada) */
  destino() {
    return this.configuracoes.lerValor(CHAVES.destino) || '';
  }

  /** Vazio desliga a cópia. A pasta precisa existir e aceitar gravação. @param {unknown} caminho @returns {Promise<string>} */
  async definirDestino(caminho) {
    const destino = String(caminho ?? '').trim().slice(0, 260);
    if (destino) await this.pastaDaCopia.conferirGravavel(destino);
    this.configuracoes.salvarValor(CHAVES.destino, destino);
    this.configuracoes.salvarValor(CHAVES.desde, destino ? dataHoraLocal(this.relogio()) : '');
    this.configuracoes.salvarValor(CHAVES.erro, '');
    this.ultimaMedicao = null;
    return destino;
  }

  /** @returns {import('./backup-cifrado').CifragemDaCopia | null} a cifragem das cópias, se protegidas com senha */
  cifragem() {
    const guardada = this.configuracoes.lerValor(CHAVES.cifragem);
    return guardada ? JSON.parse(guardada) : null;
  }

  /**
   * Protege as próximas cópias com a senha (vazio desliga). As já copiadas ficam como estão.
   * @param {unknown} senha @returns {void}
   */
  definirSenha(senha) {
    const texto = String(senha ?? '');
    if (texto && texto.length < TAMANHO_MINIMO_DA_SENHA) throw new ErroHttp(400, `A senha da cópia deve ter ao menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`);
    this.configuracoes.salvarValor(CHAVES.cifragem, texto ? JSON.stringify(cifragemDaSenha(texto.slice(0, 200))) : '');
  }

  /**
   * A cópia como banco, para trazer ao servidor: a cifrada é decifrada com a chave guardada.
   * @param {string} nome @returns {Promise<Buffer>}
   */
  async lerCopia(nome) {
    const arquivo = await this.trazerParaOServidor(nome, true);
    try {
      return await fs.promises.readFile(arquivo);
    } finally {
      await fs.promises.rm(arquivo, { force: true });
    }
  }

  /**
   * Uma cópia como está na pasta (a cifrada continua cifrada), num arquivo temporário do servidor: quem pediu envia e apaga.
   * @param {string} nome @param {boolean} decifrar @returns {Promise<string>}
   */
  async trazerParaOServidor(nome, decifrar) {
    const destino = this.destino();
    if (!destino) throw new ErroHttp(404, `Backup não encontrado na cópia: "${String(nome).slice(0, 60)}" (cópia desligada).`);
    // sem ponto no início: o envio do Express recusa arquivos ocultos
    const saida = path.join(os.tmpdir(), `ssc-copia-${crypto.randomUUID()}.db`);
    try {
      await this.pastaDaCopia.trazer({ destino, nome: String(nome), saida, decifrar, cifragem: this.cifragem() });
    } catch (erro) {
      await fs.promises.rm(saida, { force: true });
      throw erro;
    }
    return saida;
  }

  /**
   * Copia o backup mais recente, se ele ainda não está na pasta. Uma falha fica guardada (alerta) e é lançada.
   * @returns {Promise<string | null>} o arquivo copiado, ou null se não havia o que copiar
   */
  copiarSeFaltar() {
    this.copiaEmAndamento ??= this.copiar().finally(() => {
      this.copiaEmAndamento = null;
    });
    return this.copiaEmAndamento;
  }

  /** @returns {Promise<string | null>} */
  async copiar() {
    const destino = this.destino();
    const ultimo = this.backup.listarArquivos().at(-1);
    if (!destino || !ultimo) return null;
    try {
      const copiado = await this.pastaDaCopia.copiar({
        origem: path.join(this.backup.pasta, ultimo), destino, nome: ultimo, cifragem: this.cifragem(), diasMantidos: this.diasMantidos,
      });
      this.configuracoes.salvarValor(CHAVES.erro, '');
      if (copiado) this.configuracoes.salvarValor(CHAVES.ultima, dataHoraLocal(this.relogio()));
      return copiado;
    } catch (erro) {
      this.configuracoes.salvarValor(CHAVES.erro, erro instanceof Error ? erro.message : String(erro));
      throw erro;
    }
  }

  /** @returns {Promise<CopiaDoBackupListada[]>} os backups na pasta da cópia (vazia se desligada ou fora do ar) */
  async listarCopias() {
    if (!this.destino()) return [];
    return this.pastaDaCopia.listar(this.destino()).catch(() => []);
  }

  /** @param {string} destino @returns {Promise<MedicaoDoDestino>} a mesma medição por um minuto */
  medirDestino(destino) {
    const agora = this.relogio().getTime();
    const anterior = this.ultimaMedicao;
    if (anterior && anterior.destino === destino && agora - anterior.em < MEDICAO_VALE_MS) return anterior.medicao;
    const medicao = this.pastaDaCopia.medir(destino).then((espaco) => ({ espaco, respondeu: true }), () => ({ espaco: null, respondeu: false }));
    this.ultimaMedicao = { destino, em: agora, medicao };
    return medicao;
  }

  /** @returns {string | null} o motivo da última cópia que falhou (vazio depois de uma que deu certo) */
  ultimoErro() {
    return this.configuracoes.lerValor(CHAVES.erro) || null;
  }

  /** @returns {Promise<SituacaoDaCopiaDoBackup>} */
  async situacao() {
    const destino = this.destino();
    const erro = this.ultimoErro();
    const ultimaCopia = this.configuracoes.lerValor(CHAVES.ultima) || null;
    const { espaco: doDestino, respondeu } = destino ? await this.medirDestino(destino) : { espaco: null, respondeu: true };
    const espaco = { servidor: this.espacoDoServidor(), destino: doDestino };
    const cifrada = Boolean(this.cifragem());
    const alertas = [...this.alertasDaCopia(destino, erro, ultimaCopia), ...alertasDaPasta(destino, respondeu, espaco)];
    return { destino, ultima_copia: ultimaCopia, erro, espaco, cifrada, alertas };
  }

  /** O disco do próprio servidor: local, medido na hora. @returns {EspacoEmDisco | null} */
  espacoDoServidor() {
    try {
      let pasta = this.backup.pasta;
      // a pasta dos backups pode ainda não existir: mede pela mais próxima que existe
      while (!fs.existsSync(pasta) && path.dirname(pasta) !== pasta) pasta = path.dirname(pasta);
      return this.medirEspaco(pasta);
    } catch {
      return null;
    }
  }

  /** @param {string} destino @param {string | null} erro @param {string | null} ultimaCopia @returns {AlertaDoBackup[]} */
  alertasDaCopia(destino, erro, ultimaCopia) {
    if (!destino) return [];
    if (erro) return [{ tipo: 'copia_falhou', mensagem: `A cópia do backup para ${destino} falhou: ${erro}` }];
    const referencia = ultimaCopia || this.configuracoes.lerValor(CHAVES.desde) || '';
    const atrasada = referencia && referencia < dataHoraLocalSegundosAntes(this.relogio(), ATRASO_TOLERADO_S);
    return atrasada ? [{ tipo: 'copia_atrasada', mensagem: `Nenhuma cópia do backup em ${destino} há mais de 2 dias.` }] : [];
  }
}

/**
 * @param {string} destino @param {boolean} respondeu @param {SituacaoDaCopiaDoBackup['espaco']} espaco
 * @returns {AlertaDoBackup[]}
 */
function alertasDaPasta(destino, respondeu, espaco) {
  /** @type {AlertaDoBackup[]} */
  const semResposta = destino && !respondeu
    ? [{ tipo: 'copia_sem_resposta', mensagem: `A pasta da cópia (${destino}) não respondeu: confira o pen drive ou a pasta da rede.` }] : [];
  return [...semResposta, ...alertasDeEspaco(destino, espaco)];
}

/** @param {string} destino @param {SituacaoDaCopiaDoBackup['espaco']} espaco @returns {AlertaDoBackup[]} */
function alertasDeEspaco(destino, { servidor, destino: daCopia }) {
  /** @type {AlertaDoBackup[]} */
  const alertas = [];
  if (servidor && quaseCheio(servidor)) alertas.push({ tipo: 'disco_cheio_servidor', mensagem: `O disco do servidor está quase cheio: ${emGb(servidor.livre)} livres.` });
  if (daCopia && quaseCheio(daCopia)) {
    alertas.push({ tipo: 'disco_cheio_destino', mensagem: `A pasta da cópia (${destino}) está quase cheia: ${emGb(daCopia.livre)} livres.` });
  }
  return alertas;
}

module.exports = { CopiaExternaDoBackup };

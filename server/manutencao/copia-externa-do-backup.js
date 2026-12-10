// Cópia do backup diário fora do servidor: num pen drive, num HD externo ou numa pasta da rede. Se o computador
// do SSC quebrar, é essa cópia que traz a clínica de volta. Falhas e disco quase cheio viram alerta no painel.
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { AlertaDoBackup, EspacoEmDisco, Relogio, SituacaoDaCopiaDoBackup } from '../tipos' */
/** @import { BackupDiario } from './backup-diario' */
const fs = require('node:fs');
const path = require('node:path');
const { dataHoraLocal, dataHoraLocalSegundosAntes } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');

/** Dentro da pasta escolhida: os backups ficam juntos, sem misturar com os arquivos do pen drive. */
const SUBPASTA = 'SSC-backups';
const ARQUIVO_DE_BACKUP = /^ssc-\d{4}-\d{2}-\d{2}\.db$/;
const GB = 1024 ** 3;
const ATRASO_TOLERADO_S = 2 * 24 * 3600;
const CHAVES = { destino: 'backup_destino', desde: 'backup_destino_em', ultima: 'backup_copia_em', erro: 'backup_copia_erro' };

/** @param {string} pasta @returns {EspacoEmDisco} */
function medirEspacoLivre(pasta) {
  const { bavail, blocks, bsize } = fs.statfsSync(pasta);
  return { livre: bavail * bsize, total: blocks * bsize };
}

/** @param {EspacoEmDisco} espaco @returns {boolean} menos de 1 GB ou de 10% livre */
const quaseCheio = ({ livre, total }) => livre < GB || livre < total * 0.1;

/** Windows (E:\, C:\Backups), rede (\\servidor\pasta) ou Linux (/media/pendrive). @param {string} caminho @returns {boolean} */
const ehCaminhoCompleto = (caminho) => path.isAbsolute(caminho) || /^\\\\[^\\]+\\[^\\]+/.test(caminho);

/** @param {number} bytes @returns {string} */
const emGb = (bytes) => `${(bytes / GB).toFixed(1).replace('.', ',')} GB`;

class CopiaExternaDoBackup {
  /**
   * @param {{ configuracoes: RepositorioDeConfiguracoes, backup: BackupDiario, diasMantidos: number, relogio: Relogio,
   *   medirEspaco?: (pasta: string) => EspacoEmDisco }} dependencias
   */
  constructor({ configuracoes, backup, diasMantidos, relogio, medirEspaco = medirEspacoLivre }) {
    this.configuracoes = configuracoes;
    this.backup = backup;
    this.diasMantidos = diasMantidos;
    this.relogio = relogio;
    this.medirEspaco = medirEspaco;
  }

  /** @returns {string} a pasta escolhida, ou vazio (cópia desligada) */
  destino() {
    return this.configuracoes.lerValor(CHAVES.destino) || '';
  }

  /** Vazio desliga a cópia. A pasta precisa existir e aceitar gravação. @param {unknown} caminho @returns {string} */
  definirDestino(caminho) {
    const destino = String(caminho ?? '').trim().slice(0, 260);
    if (destino) exigirPastaGravavel(destino);
    this.configuracoes.salvarValor(CHAVES.destino, destino);
    this.configuracoes.salvarValor(CHAVES.desde, destino ? dataHoraLocal(this.relogio()) : '');
    this.configuracoes.salvarValor(CHAVES.erro, '');
    return destino;
  }

  /**
   * Copia o backup mais recente, se ele ainda não está na pasta. Uma falha fica guardada (alerta) e é lançada.
   * @returns {string | null} o arquivo copiado, ou null se não havia o que copiar
   */
  copiarSeFaltar() {
    const destino = this.destino();
    const ultimo = this.backup.listarArquivos().at(-1);
    if (!destino || !ultimo) return null;
    try {
      exigirPastaGravavel(destino);
      const copiado = this.copiarPara(path.join(destino, SUBPASTA), ultimo);
      this.configuracoes.salvarValor(CHAVES.erro, '');
      if (copiado) this.configuracoes.salvarValor(CHAVES.ultima, dataHoraLocal(this.relogio()));
      return copiado;
    } catch (erro) {
      this.configuracoes.salvarValor(CHAVES.erro, erro instanceof Error ? erro.message : String(erro));
      throw erro;
    }
  }

  /** Grava ao lado e troca de uma vez, e apaga as cópias além dos dias mantidos. @param {string} pasta @param {string} nome @returns {string | null} */
  copiarPara(pasta, nome) {
    const final = path.join(pasta, nome);
    if (fs.existsSync(final)) return null;
    fs.mkdirSync(pasta, { recursive: true });
    fs.copyFileSync(path.join(this.backup.pasta, nome), `${final}.novo`);
    fs.renameSync(`${final}.novo`, final);
    const copias = fs.readdirSync(pasta).filter((arquivo) => ARQUIVO_DE_BACKUP.test(arquivo)).sort();
    for (const antiga of copias.slice(0, -this.diasMantidos)) fs.rmSync(path.join(pasta, antiga), { force: true });
    return nome;
  }

  /** @returns {{ nome: string, criadoEm: string, tamanho: number }[]} os backups na pasta da cópia (vazia se desligada ou fora do ar) */
  listarCopias() {
    const pasta = path.join(this.destino(), SUBPASTA);
    if (!this.destino() || !fs.existsSync(pasta)) return [];
    try {
      return fs.readdirSync(pasta).filter((nome) => ARQUIVO_DE_BACKUP.test(nome)).map((nome) => {
        const { size, mtime } = fs.statSync(path.join(pasta, nome));
        return { nome, criadoEm: mtime.toISOString(), tamanho: size };
      });
    } catch {
      return [];
    }
  }

  /** Só nomes de backup diário: nada de "../" chegando a outros arquivos. @param {string} nome @returns {string} */
  caminhoDaCopia(nome) {
    const caminho = path.join(this.destino(), SUBPASTA, path.basename(String(nome)));
    if (!this.destino() || !ARQUIVO_DE_BACKUP.test(String(nome)) || !fs.existsSync(caminho)) {
      throw new ErroHttp(404, `Backup não encontrado na cópia: "${String(nome).slice(0, 60)}".`);
    }
    return caminho;
  }

  /** @param {string} pasta @returns {EspacoEmDisco | null} null se não deu para medir (pasta fora do ar) */
  espacoEm(pasta) {
    try {
      return this.medirEspaco(pastaExistente(pasta));
    } catch {
      return null;
    }
  }

  /** @returns {SituacaoDaCopiaDoBackup} */
  situacao() {
    const destino = this.destino();
    const erro = this.configuracoes.lerValor(CHAVES.erro) || null;
    const ultimaCopia = this.configuracoes.lerValor(CHAVES.ultima) || null;
    const espaco = { servidor: this.espacoEm(this.backup.pasta), destino: destino && fs.existsSync(destino) ? this.espacoEm(destino) : null };
    return { destino, ultima_copia: ultimaCopia, erro, espaco, alertas: this.alertas({ destino, erro, ultimaCopia, espaco }) };
  }

  /**
   * @param {{ destino: string, erro: string | null, ultimaCopia: string | null, espaco: SituacaoDaCopiaDoBackup['espaco'] }} estado
   * @returns {AlertaDoBackup[]}
   */
  alertas({ destino, erro, ultimaCopia, espaco }) {
    return [...this.alertasDaCopia(destino, erro, ultimaCopia), ...alertasDeEspaco(destino, espaco)];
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

/** @param {string} destino @returns {void} */
function exigirPastaGravavel(destino) {
  if (!ehCaminhoCompleto(destino)) {
    throw new ErroHttp(400, `Informe o caminho completo da pasta (ex.: E:\\ ou \\\\servidor\\backups); recebido "${destino.slice(0, 60)}".`);
  }
  if (!fs.existsSync(destino) || !fs.statSync(destino).isDirectory()) {
    throw new ErroHttp(400, `A pasta ${destino} não foi encontrada: confira se o pen drive está conectado ou se a pasta da rede está acessível.`);
  }
  const teste = path.join(destino, `.ssc-teste-${process.pid}`);
  try {
    fs.writeFileSync(teste, 'ok');
    fs.rmSync(teste, { force: true });
  } catch {
    throw new ErroHttp(400, `Sem permissão para gravar em ${destino}: escolha outra pasta ou libere a gravação para o SSC.`);
  }
}

/** A pasta dos backups pode ainda não existir: mede o disco pela pasta mais próxima que existe. @param {string} pasta @returns {string} */
function pastaExistente(pasta) {
  let atual = pasta;
  while (!fs.existsSync(atual) && path.dirname(atual) !== atual) atual = path.dirname(atual);
  return atual;
}

module.exports = { CopiaExternaDoBackup };

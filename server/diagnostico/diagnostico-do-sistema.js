// "Baixar diagnóstico" (Configurações › Atualizações): o que o suporte precisa para entender um problema sem acesso
// ao servidor. Versões, portas, certificados, disco, backups, programas de impressão e o fim do log. Nunca senhas,
// tokens, chaves, o conteúdo das configurações nem dados de pacientes: só o que foi escolhido aqui, campo a campo.
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { HttpsDaClinica } from '../certificados/https-da-clinica' */
/** @import { RepositorioDeProgramas } from '../impressoras/repositorio-de-programas' */
/** @import { CopiaExternaDoBackup } from '../manutencao/copia-externa-do-backup' */
/** @import { ListaDeBackups } from '../manutencao/lista-de-backups' */
/** @import { Ambiente, Relogio } from '../tipos' */
/** @import { UltimosRegistros } from './ultimos-registros' */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** Do fim de cada arquivo de log do serviço (Windows): o bastante para as últimas horas. */
const BYTES_DO_FIM_DO_LOG = 64 * 1024;
const BACKUPS_LISTADOS = 10;

/**
 * @typedef {{ ambiente: Ambiente, relogio: Relogio, banco: BancoDeDados, httpsDaClinica: HttpsDaClinica, listaDeBackups: ListaDeBackups,
 *   copiaDoBackup: CopiaExternaDoBackup, programasDeImpressao: RepositorioDeProgramas, ultimosRegistros: UltimosRegistros,
 *   situacaoDaAtualizacao: () => unknown, listarIps: () => { ip: string }[] }} DependenciasDoDiagnostico
 */

class DiagnosticoDoSistema {
  /** @param {DependenciasDoDiagnostico} dependencias */
  constructor(dependencias) {
    this.dependencias = dependencias;
  }

  /** @returns {Promise<Record<string, unknown>>} */
  async gerar() {
    const { relogio, situacaoDaAtualizacao, ultimosRegistros, ambiente } = this.dependencias;
    return {
      gerado_em: relogio().toISOString(),
      ssc: { versao: ambiente.versao, edicao: ambiente.edicao, atualizacao: situacaoDaAtualizacao() },
      computador: this.computador(),
      rede: this.rede(),
      banco: this.banco(),
      backups: await this.backups(),
      programas_de_impressao: this.programas(),
      registros: { desta_execucao: ultimosRegistros.listar(), arquivos_do_servico: await this.arquivosDoServico() },
    };
  }

  /** @returns {Record<string, unknown>} */
  computador() {
    const { ambiente } = this.dependencias;
    return {
      sistema: `${os.type()} ${os.release()}`, plataforma: ambiente.sistema, arquitetura: os.arch(), node: process.version,
      nucleos: os.cpus().length, memoria_mb: { total: mb(os.totalmem()), livre: mb(os.freemem()), do_ssc: mb(process.memoryUsage().rss) },
      ligado_ha_horas: Math.round(os.uptime() / 360) / 10, ssc_ligado_ha_horas: Math.round(process.uptime() / 360) / 10,
    };
  }

  /** @returns {Record<string, unknown>} */
  rede() {
    const { ambiente, httpsDaClinica, listarIps } = this.dependencias;
    const autoridade = httpsDaClinica.autoridade();
    return {
      ips: listarIps().map(({ ip }) => ip), porta: ambiente.porta, porta_https: httpsDaClinica.porta(),
      portas_dedicadas: ambiente.portasDedicadas, certificado_proprio: Boolean(ambiente.tlsProprio),
      autoridade_da_clinica: autoridade && { impressao_digital: autoridade.impressaoDigital, validade: autoridade.validade },
      certificado_do_servidor: httpsDaClinica.certificadoDoServidor(),
    };
  }

  /** Só contagens: nenhum dado de paciente. @returns {Record<string, unknown>} */
  banco() {
    const { ambiente, banco } = this.dependencias;
    const arquivo = path.join(ambiente.pastaDeDados, 'ssc.db');
    const ultima = /** @type {{ data: string | null } | undefined} */ (banco.buscarUm('SELECT MAX(data) AS data FROM senhas'));
    return {
      tamanho_mb: fs.existsSync(arquivo) ? mb(fs.statSync(arquivo).size) : null,
      senhas: banco.contar('SELECT COUNT(*) AS total FROM senhas'), ultima_senha_em: ultima?.data ?? null,
    };
  }

  /** @returns {Promise<Record<string, unknown>>} */
  async backups() {
    const { copiaDoBackup, listaDeBackups } = this.dependencias;
    const lista = listaDeBackups.listar();
    const { destino, ultima_copia: ultimaCopia, erro, espaco, cifrada, alertas } = await copiaDoBackup.situacao();
    return {
      total: lista.length,
      mais_recentes: lista.slice(0, BACKUPS_LISTADOS).map(({ nome, tipo, criadoEm, tamanho }) => ({ nome, tipo, criadoEm, tamanho_mb: mb(tamanho) })),
      copia: { destino, ultima_copia: ultimaCopia, erro, cifrada, alertas }, espaco_em_disco: espaco,
    };
  }

  /** @returns {Record<string, unknown>[]} */
  programas() {
    return this.dependencias.programasDeImpressao.listar().map((programa) => ({
      computador: programa.computador, sistema: programa.sistema, versao: programa.versao, aprovado: programa.aprovado,
      conectado: programa.conectado, conexao_segura: programa.conexao_segura, ip: programa.ip, visto_em: programa.visto_em,
      impressoras: programa.impressoras.map(({ nome, situacao }) => ({ nome, situacao })),
    }));
  }

  /** No Windows, o serviço grava a saída em dados/logs: o fim do mais recente de cada tipo. @returns {Promise<Record<string, string[]>>} */
  async arquivosDoServico() {
    const pasta = path.join(this.dependencias.ambiente.pastaDeDados, 'logs');
    const nomes = await fs.promises.readdir(pasta).catch(() => /** @type {string[]} */ ([]));
    /** @type {Record<string, string[]>} */
    const arquivos = {};
    for (const tipo of ['err', 'out']) {
      const doTipo = nomes.filter((nome) => nome.endsWith(`.${tipo}.log`));
      const recente = await maisRecente(pasta, doTipo);
      if (recente) arquivos[recente] = await fimDoArquivo(path.join(pasta, recente));
    }
    return arquivos;
  }
}

/** @param {number} bytes @returns {number} */
const mb = (bytes) => Math.round((bytes / 1024 / 1024) * 10) / 10;

/** @param {string} pasta @param {string[]} nomes @returns {Promise<string | null>} */
async function maisRecente(pasta, nomes) {
  const datas = await Promise.all(nomes.map(async (nome) => ({ nome, quando: (await fs.promises.stat(path.join(pasta, nome))).mtimeMs })));
  return datas.sort((a, b) => b.quando - a.quando)[0]?.nome ?? null;
}

/** @param {string} arquivo @returns {Promise<string[]>} as linhas inteiras do fim do arquivo */
async function fimDoArquivo(arquivo) {
  const leitura = await fs.promises.open(arquivo, 'r');
  try {
    const { size } = await leitura.stat();
    const inicio = Math.max(0, size - BYTES_DO_FIM_DO_LOG);
    const { buffer, bytesRead } = await leitura.read(Buffer.alloc(size - inicio), 0, size - inicio, inicio);
    const linhas = buffer.subarray(0, bytesRead).toString('utf8').split(/\r?\n/).filter(Boolean);
    // a primeira pode ter começado antes do trecho lido
    return inicio > 0 ? linhas.slice(1) : linhas;
  } finally {
    await leitura.close();
  }
}

module.exports = { DiagnosticoDoSistema };

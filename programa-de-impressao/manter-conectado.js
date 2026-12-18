/** @import { ConexaoComOServidor, InformacoesDoComputador } from './conexao-com-o-servidor' */
/** @import { ImpressorasDoSistema, Registro } from './programa-de-impressao' */
const { ProgramaDeImpressao } = require('./programa-de-impressao');

/** A lista de impressoras vai de novo ao servidor de tempos em tempos: uma impressora instalada depois aparece no painel. */
const REAPRESENTAR_A_CADA_MS = 5 * 60_000;
const ESPERA_DA_APROVACAO_MS = 10_000;
const ESPERA_DEPOIS_DE_FALHA_MS = 5000;
const ESPERA_SEM_SERVIDOR_MS = 30_000;

/**
 * @typedef {Pick<ConexaoComOServidor, 'conectar' | 'proximoTrabalho' | 'responder'>} ConexaoDoLaco
 * @typedef {{ procurarServidor: () => Promise<string | null>, criarConexao: (endereco: string) => ConexaoDoLaco | Promise<ConexaoDoLaco>,
 *   informacoes: () => Promise<InformacoesDoComputador>, impressoras: ImpressorasDoSistema, registro: Registro,
 *   esperar: (ms: number) => Promise<void>, ativo: () => boolean, agora?: () => number }} DependenciasDoLaco
 */

/**
 * Mantém o programa ligado ao servidor: procura, apresenta-se, espera a aprovação e atende as senhas. Qualquer falha
 * de rede recomeça pela busca (o endereço salvo vem primeiro, então a volta é rápida).
 * @param {DependenciasDoLaco} dependencias @returns {Promise<void>} termina quando ativo() for false
 */
async function manterConectado(dependencias) {
  const { procurarServidor, registro, esperar, ativo } = dependencias;
  while (ativo()) {
    const endereco = await procurarServidor();
    if (!endereco) {
      registro.info('servidor_nao_encontrado', { proxima_busca_s: ESPERA_SEM_SERVIDOR_MS / 1000 });
      await esperar(ESPERA_SEM_SERVIDOR_MS);
      continue;
    }
    try {
      await atenderEnquantoConectado(endereco, dependencias);
    } catch (erro) {
      registro.erro('conexao_perdida', { servidor: endereco, motivo: erro instanceof Error ? erro.message : String(erro) });
      await esperar(ESPERA_DEPOIS_DE_FALHA_MS);
    }
  }
}

/** @param {string} endereco @param {DependenciasDoLaco} dependencias @returns {Promise<void>} */
async function atenderEnquantoConectado(endereco, { criarConexao, informacoes, impressoras, registro, esperar, ativo, agora = Date.now }) {
  const conexao = await criarConexao(endereco);
  const programa = new ProgramaDeImpressao({ conexao, impressoras, registro });
  let apresentadoEm = -Infinity;
  while (ativo()) {
    if (agora() - apresentadoEm > REAPRESENTAR_A_CADA_MS) {
      apresentadoEm = await apresentar(conexao, endereco, { informacoes, registro, esperar, agora });
      continue;
    }
    await programa.atenderProximo().catch(async (erro) => {
      // 403: o computador foi excluído ou ainda não aprovado no painel; volta a se apresentar
      if (erro?.status !== 403) throw erro;
      apresentadoEm = -Infinity;
      await esperar(ESPERA_DA_APROVACAO_MS);
    });
  }
}

/**
 * Manda o nome do computador e as impressoras; sem aprovação, espera um pouco antes de tentar de novo.
 * @param {ConexaoDoLaco} conexao @param {string} endereco
 * @param {Pick<DependenciasDoLaco, 'informacoes' | 'registro' | 'esperar'> & { agora: () => number }} uso
 * @returns {Promise<number>} quando se apresentou aprovado (-Infinity sem aprovação)
 */
async function apresentar(conexao, endereco, { informacoes, registro, esperar, agora }) {
  const { aprovado } = await conexao.conectar(await informacoes());
  registro.info(aprovado ? 'conectado' : 'aguardando_aprovacao', { servidor: endereco });
  if (aprovado) return agora();
  await esperar(ESPERA_DA_APROVACAO_MS);
  return -Infinity;
}

module.exports = { manterConectado };

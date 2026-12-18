/** @import { ResultadoDoPrograma, SenhaDesenhada, TrabalhoDeImpressao } from '../server/tipos' */

/**
 * @typedef {{ proximoTrabalho: () => Promise<TrabalhoDeImpressao | null>,
 *   responder: (id: string, resultado: ResultadoDoPrograma) => Promise<void> }} ConexaoDoPrograma
 * @typedef {{
 *   imprimir: (impressora: string, senha: SenhaDesenhada, documento: string, linguagem: string) => Promise<ResultadoDoPrograma>
 * }} ImpressorasDoSistema
 * @typedef {{ info: (evento: string, campos?: Record<string, unknown>) => void, erro: (evento: string, campos?: Record<string, unknown>) => void }} Registro
 */

/** O código da senha está no maior texto da senha desenhada: ele dá nome ao trabalho na fila do sistema. @param {SenhaDesenhada} senha */
const codigoDaSenha = (senha) => senha.blocos.reduce((maior, bloco) => (bloco.tipo === 'texto' && bloco.pt > maior.pt ? bloco : maior), { pt: 0, texto: '' }).texto;

/** Pede a próxima senha ao servidor, imprime e devolve o resultado. Uma falha vira resposta, nunca derruba o programa. */
class ProgramaDeImpressao {
  /** @param {{ conexao: ConexaoDoPrograma, impressoras: ImpressorasDoSistema, registro: Registro }} dependencias */
  constructor({ conexao, impressoras, registro }) {
    this.conexao = conexao;
    this.impressoras = impressoras;
    this.registro = registro;
  }

  /** @returns {Promise<void>} */
  async atenderProximo() {
    const trabalho = await this.conexao.proximoTrabalho();
    if (!trabalho) return;
    const codigo = codigoDaSenha(trabalho.senha);
    /** @type {ResultadoDoPrograma} */
    let resultado;
    try {
      // servidores anteriores à 2.33 não mandam a linguagem: automático
      resultado = await this.impressoras.imprimir(trabalho.impressora, trabalho.senha, `Senha SSC ${codigo}`, trabalho.linguagem ?? 'automatico');
    } catch (erro) {
      resultado = { ok: false, erro: `A impressora ${trabalho.impressora} não imprimiu: ${erro instanceof Error ? erro.message : String(erro)}`.slice(0, 200) };
    }
    this.registro.info('senha_impressa', { codigo, impressora: trabalho.impressora, ok: resultado.ok, erro: resultado.erro ?? null });
    await this.conexao.responder(trabalho.id, resultado);
  }
}

module.exports = { ProgramaDeImpressao };

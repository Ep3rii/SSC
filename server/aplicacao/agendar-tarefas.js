/** @import { Componentes } from './compor-componentes' */

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;
/** A rede pode demorar um pouco quando o serviço sobe junto com o computador. */
const PRIMEIRA_VERIFICACAO_DE_REDE_MS = 3000;
/** Versão nova sai de vez em quando: duas consultas por dia bastam (e respeitam o limite do GitHub). */
const INTERVALO_DE_ATUALIZACAO_MS = 12 * HORA_MS;
const PRIMEIRA_VERIFICACAO_DE_ATUALIZACAO_MS = 30_000;

/** @param {Componentes} componentes @returns {Promise<void>} */
async function verificarRede({ auditoria, httpsDaClinica, logger, notificador, vigiaDoIp }) {
  try {
    const alerta = await vigiaDoIp.verificar();
    if (!alerta) return;
    auditoria.registrar({ acao: 'ip_alterado', detalhe: `de ${alerta.anterior} para ${alerta.atual}` });
    // o certificado precisa cobrir o IP novo
    httpsDaClinica.atualizar();
    notificador.redeAlterada();
  } catch (erro) {
    logger.erro('verificacao_de_rede_falhou', erro);
  }
}

/** Os temporizadores não seguram o processo aberto (unref). @param {Componentes} componentes @returns {void} */
function agendarTarefas(componentes) {
  const { httpsDaClinica, limiteDeTentativas, manutencao, verificadorDeAtualizacao } = componentes;
  manutencao.executar();
  setInterval(() => manutencao.executar(), 6 * HORA_MS).unref();
  setInterval(() => httpsDaClinica.atualizar(), 6 * HORA_MS).unref();
  setInterval(() => limiteDeTentativas.descartarAntigas(), 10 * MINUTO_MS).unref();
  setTimeout(() => verificarRede(componentes), PRIMEIRA_VERIFICACAO_DE_REDE_MS).unref();
  setInterval(() => verificarRede(componentes), 5 * MINUTO_MS).unref();
  setTimeout(() => verificadorDeAtualizacao.verificar(), PRIMEIRA_VERIFICACAO_DE_ATUALIZACAO_MS).unref();
  setInterval(() => verificadorDeAtualizacao.verificar(), INTERVALO_DE_ATUALIZACAO_MS).unref();
}

module.exports = { agendarTarefas };

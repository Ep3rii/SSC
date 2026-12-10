/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
/** @import { RepositorioDeSessoes } from '../autenticacao/repositorio-de-sessoes' */
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { Logger, Relogio } from '../tipos' */
/** @import { BackupDiario } from './backup-diario' */
const { dataLocalDiasAntes } = require('../comum/data-hora-local');
const { anonimizarPacientesAnterioresA } = require('./anonimizar-pacientes');
const { comPlural } = require('../comum/plural');

const AUDITORIA_GUARDADA_DIAS = 730;

class ManutencaoPeriodica {
  /**
   * @param {{ auditoria: TrilhaDeAuditoria, backup: BackupDiario, banco: BancoDeDados, configuracoes: RepositorioDeConfiguracoes,
   *   logger: Logger, relogio: Relogio, sessoes: RepositorioDeSessoes }} dependencias
   */
  constructor(dependencias) {
    this.dependencias = dependencias;
  }

  /** Uma tarefa com erro não impede as outras. @returns {void} */
  executar() {
    this.tentar('backup', () => this.fazerBackup());
    this.tentar('anonimizacao', () => this.anonimizarPacientes());
    this.tentar('limpeza', () => this.limparRegistrosVencidos());
  }

  /** @param {string} tarefa @param {() => void} executarTarefa @returns {void} */
  tentar(tarefa, executarTarefa) {
    try {
      executarTarefa();
    } catch (erro) {
      this.dependencias.logger.erro('manutencao_falhou', erro, { tarefa });
    }
  }

  /** @returns {void} */
  fazerBackup() {
    const { auditoria, backup, logger } = this.dependencias;
    const arquivo = backup.fazerSeFaltar();
    if (!arquivo) return;
    logger.info('backup_feito', { arquivo });
    auditoria.registrar({ acao: 'backup', detalhe: arquivo });
  }

  /** @returns {void} */
  anonimizarPacientes() {
    const { auditoria, banco, configuracoes, logger, relogio } = this.dependencias;
    const diasGuardados = Number(configuracoes.ler().retencao_dias);
    if (!diasGuardados) return;
    const { senhas, agendamentos, lista_de_espera: listaDeEspera } = anonimizarPacientesAnterioresA(banco, dataLocalDiasAntes(relogio(), diasGuardados));
    if (!senhas && !agendamentos && !listaDeEspera) return;
    logger.info('pacientes_anonimizados', { senhas, agendamentos, lista_de_espera: listaDeEspera });
    const partes = [comPlural(senhas, 'senha', 'senhas'), comPlural(agendamentos, 'agendamento', 'agendamentos')];
    if (listaDeEspera) partes.push(comPlural(listaDeEspera, 'pedido da lista de espera', 'pedidos da lista de espera'));
    auditoria.registrar({ acao: 'anonimizacao', detalhe: partes.join(', ').replace(/, ([^,]*)$/, ' e $1') });
  }

  /** @returns {void} */
  limparRegistrosVencidos() {
    const { auditoria, relogio, sessoes } = this.dependencias;
    sessoes.apagarVencidas();
    auditoria.apagarAnterioresA(dataLocalDiasAntes(relogio(), AUDITORIA_GUARDADA_DIAS));
  }
}

module.exports = { ManutencaoPeriodica };

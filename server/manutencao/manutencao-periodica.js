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
    const { senhas, agendamentos } = anonimizarPacientesAnterioresA(banco, dataLocalDiasAntes(relogio(), diasGuardados));
    if (!senhas && !agendamentos) return;
    logger.info('pacientes_anonimizados', { senhas, agendamentos });
    auditoria.registrar({ acao: 'anonimizacao', detalhe: `${comPlural(senhas, 'senha', 'senhas')} e ${comPlural(agendamentos, 'agendamento', 'agendamentos')}` });
  }

  /** @returns {void} */
  limparRegistrosVencidos() {
    const { auditoria, relogio, sessoes } = this.dependencias;
    sessoes.apagarVencidas();
    auditoria.apagarAnterioresA(dataLocalDiasAntes(relogio(), AUDITORIA_GUARDADA_DIAS));
  }
}

module.exports = { ManutencaoPeriodica };

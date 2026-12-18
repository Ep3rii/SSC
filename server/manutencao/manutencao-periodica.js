/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
/** @import { RepositorioDeSessoes } from '../autenticacao/repositorio-de-sessoes' */
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { Logger, Relogio } from '../tipos' */
/** @import { BackupDiario } from './backup-diario' */
/** @import { CopiaExternaDoBackup } from './copia-externa-do-backup' */
/** @import { ListaDeBackups } from './lista-de-backups' */
const { dataLocalDiasAntes } = require('../comum/data-hora-local');
const { anonimizarPacientesAnterioresA } = require('./anonimizar-pacientes');
const { comPlural } = require('../comum/plural');

const AUDITORIA_GUARDADA_DIAS = 730;

class ManutencaoPeriodica {
  /**
   * @param {{ auditoria: TrilhaDeAuditoria, backup: BackupDiario, banco: BancoDeDados, configuracoes: RepositorioDeConfiguracoes,
   *   copiaDoBackup: CopiaExternaDoBackup, listaDeBackups: ListaDeBackups, logger: Logger, relogio: Relogio, sessoes: RepositorioDeSessoes }} dependencias
   */
  constructor(dependencias) {
    this.dependencias = dependencias;
  }

  /** Uma tarefa com erro não impede as outras. @returns {Promise<void>} */
  async executar() {
    await this.tentar('backup', () => this.fazerBackup());
    // depois do backup: o pen drive ou a pasta da rede recebem o do dia (ou o que ficou para trás), numa thread
    await this.tentar('copia_do_backup', () => this.copiarBackup());
    await this.tentar('anonimizacao', () => this.anonimizarPacientes());
    await this.tentar('backups_vencidos', () => this.apagarBackupsVencidos());
    await this.tentar('limpeza', () => this.limparRegistrosVencidos());
  }

  /** @param {string} tarefa @param {() => void | Promise<void>} executarTarefa @returns {Promise<void>} */
  async tentar(tarefa, executarTarefa) {
    try {
      await executarTarefa();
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

  /** Uma falha repetida a cada 6 horas não enche a auditoria: só entra quando o motivo muda. @returns {Promise<void>} */
  async copiarBackup() {
    const { auditoria, copiaDoBackup, logger } = this.dependencias;
    const erroAnterior = copiaDoBackup.ultimoErro();
    try {
      const arquivo = await copiaDoBackup.copiarSeFaltar();
      if (!arquivo) return;
      logger.info('backup_copiado', { arquivo });
      auditoria.registrar({ acao: 'backup_copiado', detalhe: `${arquivo} → ${copiaDoBackup.destino()}` });
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      if (motivo !== erroAnterior) auditoria.registrar({ acao: 'backup_copia_falhou', detalhe: motivo });
      throw erro;
    }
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

  /**
   * Os backups feitos pelo painel guardam os pacientes como estavam: passado o prazo de retenção (LGPD), saem também.
   * @returns {void}
   */
  apagarBackupsVencidos() {
    const { auditoria, configuracoes, listaDeBackups, logger, relogio } = this.dependencias;
    const dias = Number(configuracoes.ler().retencao_dias);
    if (!dias) return;
    const apagados = listaDeBackups.apagarDoPainelAnterioresA(new Date(relogio().getTime() - dias * 24 * 60 * 60 * 1000));
    if (!apagados.length) return;
    logger.info('backups_vencidos_apagados', { quantos: apagados.length, dias });
    auditoria.registrar({ acao: 'backups_vencidos_apagados', detalhe: `${apagados.join(', ')} (prazo de retenção de ${dias} dias)` });
  }

  /** @returns {void} */
  limparRegistrosVencidos() {
    const { auditoria, relogio, sessoes } = this.dependencias;
    sessoes.apagarVencidas();
    auditoria.apagarAnterioresA(dataLocalDiasAntes(relogio(), AUDITORIA_GUARDADA_DIAS));
  }
}

module.exports = { ManutencaoPeriodica };

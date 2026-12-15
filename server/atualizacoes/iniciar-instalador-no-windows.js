/** @import { executarProcesso } from '../rede/executar-processo' */
const fs = require('node:fs');
const path = require('node:path');

/** Uma tarefa agendada do Windows só para isso; o instalador a apaga ao terminar (ssc.nsi). */
const TAREFA_DA_ATUALIZACAO = 'SSC-Atualizacao';
const TEMPO_LIMITE_MS = 30_000;

/**
 * O instalador para o serviço do SSC, e o Windows encerra junto os processos que o serviço abriu: por isso ele
 * roda numa tarefa agendada do sistema (SYSTEM), fora do serviço. O horário 00:00 já passou: a tarefa só roda
 * pelo /Run, nunca sozinha. /S é a instalação silenciosa; /ATUALIZACAO= vai para o registro do aceite dos Termos.
 * @param {typeof executarProcesso} executar
 * @returns {(arquivo: string, usuario: string) => Promise<void>}
 */
function criarInicioDoInstaladorNoWindows(executar) {
  return async (arquivo, usuario) => {
    const quem = usuario.replace(/[^A-Za-z0-9._-]/g, '');
    const comando = `"${arquivo}" /S /ATUALIZACAO=${quem}`;
    const criada = await executar('schtasks', ['/Create', '/TN', TAREFA_DA_ATUALIZACAO, '/TR', comando, '/SC', 'ONCE', '/ST', '00:00', '/RU', 'SYSTEM', '/RL', 'HIGHEST', '/F'],
      { tempoLimiteMs: TEMPO_LIMITE_MS });
    if (criada.codigo !== 0) throw new Error(`Não foi possível preparar a instalação (schtasks ${criada.codigo}): ${criada.saida.trim().slice(0, 200)}`);
    const iniciada = await executar('schtasks', ['/Run', '/TN', TAREFA_DA_ATUALIZACAO], { tempoLimiteMs: TEMPO_LIMITE_MS });
    if (iniciada.codigo !== 0) throw new Error(`Não foi possível iniciar a instalação (schtasks ${iniciada.codigo}): ${iniciada.saida.trim().slice(0, 200)}`);
  };
}

/**
 * Testes (SSC_ATUALIZACAO_SIMULADA=1): registra o que seria instalado, sem instalar.
 * @param {string} pasta @returns {(arquivo: string, usuario: string) => Promise<void>}
 */
const criarInicioSimulado = (pasta) => async (arquivo, usuario) => {
  fs.writeFileSync(path.join(pasta, 'instalacao-simulada.json'), JSON.stringify({ arquivo: path.basename(arquivo), usuario }));
};

module.exports = { criarInicioDoInstaladorNoWindows, criarInicioSimulado, TAREFA_DA_ATUALIZACAO };

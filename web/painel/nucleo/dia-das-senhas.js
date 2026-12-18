// As telas de senhas e os relatórios abrem no dia de atendimento, que numa clínica 24 h começa depois da meia-noite
// (Configurações › Clínica). A agenda e a auditoria continuam no dia do calendário.
import { diaDeAtendimento, instanteDoDiaDeAtendimento } from '../../shared/dia-de-atendimento.js';
import { estadoDoPainel } from './estado-do-painel.js';

/** @returns {string} AAAA-MM-DD */
export const hojeDasSenhas = () => diaDeAtendimento(estadoDoPainel.configuracao.inicio_do_dia);

/** @returns {Date} o "agora" dos atalhos de período dos relatórios */
export const agoraDasSenhas = () => instanteDoDiaDeAtendimento(estadoDoPainel.configuracao.inicio_do_dia);

/** Depois de ler a configuração no login: a tela de senhas e o relatório começam no dia de atendimento. @returns {void} */
export function comecarNoDiaDasSenhas() {
  const hoje = hojeDasSenhas();
  estadoDoPainel.dataDasSenhas = hoje;
  estadoDoPainel.periodoDoRelatorio = { de: hoje, ate: hoje };
}

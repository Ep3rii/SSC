/** @import { Agendamento, LocalDeAtendimento, Senha } from '../../tipos-do-painel' */
import { minutosEntre } from '../../../shared/formatos-de-data.js';

/**
 * Números e listas da tela de Atendimento de um local, sem depender da página.
 * @param {LocalDeAtendimento} local
 * @param {Senha[]} senhasDaFila
 * @param {Agendamento[]} agendaDeHoje
 */
export function resumirAtendimento(local, senhasDaFila, agendaDeHoje) {
  /** @type {'recepcao' | 'consultorio'} */
  const fila = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
  const atual = senhasDaFila.find((senha) => senha.local_id === local.id && ['chamada', 'em_atendimento'].includes(senha.status)) ?? null;
  const todasAguardando = senhasDaFila.filter(({ status }) => status === 'aguardando');
  // no consultório, senhas de outro consultório não entram na fila deste
  const aguardando = fila === 'recepcao' ? todasAguardando : todasAguardando.filter((senha) => !senha.consultorio_id || senha.consultorio_id === local.id);
  const chamadasAqui = senhasDaFila.filter((senha) => senha.local_id === local.id && senha.chamada_em);
  const esperas = chamadasAqui.map((senha) => minutosEntre(senha.criada_em, /** @type {string} */ (senha.chamada_em)));
  return {
    fila,
    atual,
    aguardando,
    proxima: aguardando[0] ?? null,
    paraOutrosConsultorios: todasAguardando.length - aguardando.length,
    atendidos: chamadasAqui.filter(({ status }) => status === 'finalizada').length,
    esperaMedia: esperas.length ? Math.round(esperas.reduce((soma, minutos) => soma + minutos, 0) / esperas.length) : null,
    agendados: agendaDeHoje.filter((consulta) => ['agendado', 'chegou'].includes(consulta.status)
      && (fila === 'recepcao' || !consulta.consultorio_id || consulta.consultorio_id === local.id)),
  };
}

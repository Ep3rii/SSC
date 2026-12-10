// Dias sem atendimento e bloqueios de horário: o calendário, o cartão do dia e a grade de horários os mostram.
/** @import { BloqueioDeAgenda, DiaSemAtendimentoNoPeriodo } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';

/** @typedef {{ dias: DiaSemAtendimentoNoPeriodo[], bloqueios: BloqueioDeAgenda[] }} Indisponibilidades */

/** As do período desenhado por último na Agenda. @type {Indisponibilidades} */
export const indisponibilidadesNaTela = { dias: [], bloqueios: [] };

/**
 * @param {{ de: string, ate: string, profissionalId?: string | number | null }} periodo
 * @returns {Promise<Indisponibilidades>}
 */
export async function carregarIndisponibilidades({ de, ate, profissionalId = null }) {
  const filtro = profissionalId ? `&profissional_id=${profissionalId}` : '';
  const [dias, bloqueios] = await Promise.all([
    /** @type {Promise<DiaSemAtendimentoNoPeriodo[]>} */ (chamarApi(`/dias-sem-atendimento/periodo?de=${de}&ate=${ate}`)),
    /** @type {Promise<BloqueioDeAgenda[]>} */ (chamarApi(`/bloqueios?de=${de}&ate=${ate}${filtro}`)),
  ]);
  return { dias, bloqueios };
}

/** @param {DiaSemAtendimentoNoPeriodo[]} dias @param {string} data @returns {string | null} a descrição, se a clínica não atende */
export const descricaoDoDiaSemAtendimento = (dias, data) => dias.find((dia) => dia.data === data)?.descricao ?? null;

/**
 * A mesma regra do servidor (server/bloqueios-de-agenda/bloqueio-cobre.js): do início até antes do fim; sem horas, o dia todo.
 * @param {BloqueioDeAgenda} bloqueio @param {string} data @param {string} hora
 * @returns {boolean}
 */
export function bloqueioCobre({ data_inicio: inicio, data_fim: fim, hora_inicio: horaInicio, hora_fim: horaFim }, data, hora) {
  if (data < inicio || data > fim) return false;
  return !horaInicio || !horaFim || (hora >= horaInicio && hora < horaFim);
}

/** @param {BloqueioDeAgenda} bloqueio @returns {string} ex.: "08:00 às 10:00" ou "dia inteiro" */
export const horasDoBloqueio = ({ hora_inicio: inicio, hora_fim: fim }) => (inicio && fim ? `${inicio} às ${fim}` : 'dia inteiro');

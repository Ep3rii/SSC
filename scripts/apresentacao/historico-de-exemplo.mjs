// Histórico fictício para as capturas dos Relatórios: 60 dias de senhas e consultas, escrito direto no banco do
// servidor de teste. Os números saem de uma sequência fixa, então as capturas se repetem iguais a cada vez.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DIAS_DE_HISTORICO = 60;
const ABERTURA_EM_MINUTOS = 7 * 60 + 30;

/** @typedef {{ letra: string }} TipoDeExemplo */
/** @typedef {{ tipos: TipoDeExemplo[], guiche: number, consultorio: number, profissional: number }} LocaisDoHistorico */

/** @returns {(limite: number) => number} sorteio de 0 a limite - 1, sempre a mesma sequência */
function criarSorteio() {
  let semente = 7;
  return (limite) => {
    semente = (semente * 9301 + 49297) % 233280;
    return Math.floor((semente / 233280) * limite);
  };
}

/** @param {number} minutos @returns {string} HH:MM */
const horaDoDia = (minutos) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** @param {number} dias @returns {Date} hoje mais `dias` (negativo: no passado) */
export function diaRelativo(dias) {
  const dia = new Date();
  dia.setDate(dia.getDate() + dias);
  return dia;
}

/** @param {Date} dia @returns {string} AAAA-MM-DD no fuso do computador */
export const dataIso = (dia) => dia.toLocaleDateString('sv-SE');

/**
 * @param {import('node:sqlite').StatementSync} inserir @param {(limite: number) => number} sorteio
 * @param {string} data @param {LocaisDoHistorico} locais
 */
function senhasDaRecepcao(inserir, sorteio, data, { tipos, guiche }) {
  /** @type {Record<string, number>} */
  const contadores = {};
  for (let i = 0; i < 28 + sorteio(18); i += 1) {
    const tipo = tipos[sorteio(10) < 6 ? 0 : 1 + sorteio(2)];
    contadores[tipo.letra] = (contadores[tipo.letra] ?? 0) + 1;
    const criada = ABERTURA_EM_MINUTOS + sorteio(600);
    const chamada = criada + 3 + sorteio(tipo.letra === 'P' ? 8 : 18);
    const ausente = sorteio(20) === 0;
    inserir.run(`${tipo.letra}${String(contadores[tipo.letra]).padStart(3, '0')}`, 'recepcao', tipo.letra === 'P' ? 1 : 0, ausente ? 'ausente' : 'finalizada', data,
      `${data} ${horaDoDia(criada)}:00`, `${data} ${horaDoDia(chamada)}:00`, guiche, ausente ? null : `${data} ${horaDoDia(chamada + 4 + sorteio(9))}:00`, null);
  }
}

/**
 * @param {import('node:sqlite').StatementSync} inserir @param {(limite: number) => number} sorteio
 * @param {string} data @param {number} consultorio
 */
function senhasDoConsultorio(inserir, sorteio, data, consultorio) {
  for (let i = 0; i < 6 + sorteio(5); i += 1) {
    const criada = 8 * 60 + i * 40;
    const chamada = criada + 5 + sorteio(15);
    inserir.run(`C${String(i + 1).padStart(3, '0')}`, 'consultorio', 0, 'finalizada', data, `${data} ${horaDoDia(criada)}:00`, `${data} ${horaDoDia(chamada)}:00`,
      consultorio, `${data} ${horaDoDia(chamada + 20 + sorteio(15))}:00`, consultorio);
  }
}

/** Dias úteis dos últimos 60 dias (sem hoje: hoje vem das senhas criadas pela API). @param {string} pastaDeDados @param {LocaisDoHistorico} locais */
export function semearHistorico(pastaDeDados, locais) {
  const banco = new DatabaseSync(path.join(pastaDeDados, 'ssc.db'));
  const sorteio = criarSorteio();
  const inserir = banco.prepare(`INSERT INTO senhas (codigo, fila, prioridade, origem, status, data, criada_em, chamada_em, local_id, chamada_por, finalizada_em, consultorio_id)
    VALUES (?, ?, ?, 'totem', ?, ?, ?, ?, ?, 1, ?, ?)`);
  const consulta = banco.prepare("INSERT INTO agendamentos (paciente, profissional_id, consultorio_id, data, hora, status) VALUES ('Paciente', ?, ?, ?, '08:00', ?)");
  for (let dias = DIAS_DE_HISTORICO; dias >= 1; dias -= 1) {
    const dia = diaRelativo(-dias);
    if (dia.getDay() === 0 || dia.getDay() === 6) continue;
    const data = dataIso(dia);
    senhasDaRecepcao(inserir, sorteio, data, locais);
    senhasDoConsultorio(inserir, sorteio, data, locais.consultorio);
    consulta.run(locais.profissional, locais.consultorio, data, sorteio(8) === 0 ? 'faltou' : 'atendido');
  }
  banco.close();
}

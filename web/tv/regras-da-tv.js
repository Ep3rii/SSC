// Regras da TV que não dependem da página (testadas em unidade).

/**
 * @typedef {{ id: number, codigo: string, fila: 'recepcao' | 'consultorio', prioridade: number, agendada: boolean, tipo_cor?: string | null,
 *   paciente: string | null, primeiro_nome: string | null, local: string | null, profissional: string | null,
 *   chamada_em: string | null, vezes_chamada: number }} ChamadaNaTv
 * @typedef {{ recepcao?: ChamadaNaTv[], consultorio?: ChamadaNaTv[] }} ChamadasDasFilas
 * @typedef {'manual' | 'auto' | 'off'} ModoDoSom
 */

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * ?fila=recepcao|consultorio mostra só uma fila (duas TVs); ?som=auto dispensa o toque para ativar o som
 * (Chrome em modo quiosque); ?som=off deixa a TV muda.
 * @param {URLSearchParams} parametros
 * @returns {{ filaUnica: 'recepcao' | 'consultorio' | null, modoDoSom: ModoDoSom }}
 */
export function lerOpcoesDaTv(parametros) {
  const fila = parametros.get('fila');
  const som = parametros.get('som');
  return {
    filaUnica: fila === 'recepcao' || fila === 'consultorio' ? fila : null,
    modoDoSom: som === 'auto' || som === 'off' ? som : 'manual',
  };
}

/** @param {Date} agora @returns {string} ex.: "sex, 04 dez" */
export function dataNaTv(agora) {
  return `${DIAS[agora.getDay()]}, ${String(agora.getDate()).padStart(2, '0')} ${MESES[agora.getMonth()]}`;
}

/**
 * A mais recente primeiro; empate na hora (mesmo segundo) fica com a de id maior.
 * @param {ChamadasDasFilas} chamadas
 * @param {'recepcao' | 'consultorio' | null} filaUnica
 * @returns {ChamadaNaTv[]}
 */
export function chamadasEmOrdem(chamadas, filaUnica) {
  const filas = filaUnica ? [filaUnica] : /** @type {const} */ (['recepcao', 'consultorio']);
  return filas.flatMap((fila) => chamadas[fila] ?? [])
    .sort((primeira, segunda) => (segunda.chamada_em || '').localeCompare(primeira.chamada_em || '') || segunda.id - primeira.id);
}

/** "N012" vira "N, 12": a voz não soletra os zeros. @param {string} codigo @returns {string} */
export const codigoFalado = (codigo) => `${codigo[0]}, ${Number.parseInt(codigo.slice(1), 10)}`;

/** No consultório a voz diz só o primeiro nome do paciente. @param {ChamadaNaTv} chamada @returns {string} */
export function textoDoAnuncio({ fila, primeiro_nome: primeiroNome, codigo, local }) {
  const onde = local ? `, ${local}` : '';
  if (fila === 'consultorio' && primeiroNome) return `${primeiroNome}, senha ${codigoFalado(codigo)}${onde}.`;
  return `Senha ${codigoFalado(codigo)}${onde}.`;
}

/** @param {boolean} vozLigada @param {ModoDoSom} modoDoSom @returns {string} */
export const mensagemDoRodape = (vozLigada, modoDoSom) => (vozLigada && modoDoSom !== 'off' ? 'Fique atento à TV e ao chamado por voz' : 'Fique atento à TV');

/** @param {ChamadaNaTv} chamada @returns {string} classe da cor no histórico */
export function classeDoTipo({ prioridade, agendada }) {
  if (prioridade) return 'preferencial';
  return agendada ? 'agendada' : '';
}

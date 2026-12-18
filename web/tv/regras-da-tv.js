// Regras da TV que não dependem da página (testadas em unidade).

/**
 * @typedef {{ id: number, codigo: string, fila: 'recepcao' | 'consultorio', prioridade: number, agendada: boolean, tipo_cor?: string | null,
 *   paciente: string | null, primeiro_nome: string | null, local: string | null, local_id?: number | null, profissional: string | null,
 *   chamada_em: string | null, vezes_chamada: number }} ChamadaNaTv
 * @typedef {'padrao' | 'campainha' | 'mudo'} SomDaTv
 * @typedef {{ nome?: string, som?: SomDaTv, mostrar_avisos?: boolean, locais: number[] | null, estilo?: EstiloDaTv }} ConfiguracaoDaTv
 * @typedef {{ id: number, nome: string, chamada: ChamadaNaTv | null }} PostoNaTv um local do painel de guichês, com a última chamada de hoje
 * @typedef {{ recepcao?: ChamadaNaTv[], consultorio?: ChamadaNaTv[], tela?: ConfiguracaoDaTv | null, tela_desconhecida?: boolean,
 *   estilo?: EstiloDaTv, postos?: PostoNaTv[] }} ChamadasDasFilas
 * @typedef {'manual' | 'auto' | 'off'} ModoDoSom
 * @typedef {'padrao' | 'guiches' | 'serena'} EstiloDaTv
 * @typedef {{ id: number, tipo: 'texto' | 'imagem' | 'video', titulo: string | null, mensagem: string | null, imagem: string | null,
 *   video?: string | null, duracao: number, horarios?: [string, string][] | null, frequencia?: number }} AvisoNaTv
 */

/** O mesmo formato que o servidor aceita no endereço de uma TV cadastrada. */
const ENDERECO_DA_TV = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * ?tela=<endereço> é uma TV cadastrada (Cadastros › TVs), com os seus locais e o seu som; ?fila=recepcao|consultorio
 * mostra só uma fila; ?som=auto dispensa o toque para ativar o som (Chrome em modo quiosque); ?som=off deixa a TV muda;
 * ?estilo=guiches|serena escolhe o desenho da tela numa TV sem cadastro (a cadastrada usa o do cadastro).
 * @param {URLSearchParams} parametros
 * @returns {{ filaUnica: 'recepcao' | 'consultorio' | null, modoDoSom: ModoDoSom, tela: string | null, estilo: EstiloDaTv | null }}
 */
export function lerOpcoesDaTv(parametros) {
  const fila = parametros.get('fila');
  const som = parametros.get('som');
  const tela = parametros.get('tela') ?? '';
  const estilo = parametros.get('estilo');
  return {
    filaUnica: fila === 'recepcao' || fila === 'consultorio' ? fila : null,
    modoDoSom: som === 'auto' || som === 'off' ? som : 'manual',
    tela: ENDERECO_DA_TV.test(tela) ? tela : null,
    estilo: estilo === 'guiches' || estilo === 'serena' ? estilo : null,
  };
}

/**
 * Quantas colunas o painel de guichês usa: os blocos ficam o mais largos possível sem passar de 3 linhas, e a senha
 * continua grande. Em pé, a TV é estreita: no máximo 3 colunas.
 * @param {number} quantos locais no painel @param {boolean} emPe @returns {number}
 */
export function colunasDoQuadro(quantos, emPe) {
  if (emPe) return quantos <= 2 ? 1 : quantos <= 8 ? 2 : 3;
  if (quantos <= 3) return Math.max(1, quantos);
  if (quantos === 4) return 2;
  return quantos <= 6 ? 3 : 4;
}

/**
 * @param {Pick<ChamadaNaTv, 'fila' | 'local_id'>} chamada
 * @param {{ filaUnica: 'recepcao' | 'consultorio' | null, tela: Pick<ConfiguracaoDaTv, 'locais'> | null }} filtro
 * @returns {boolean} se esta TV mostra e anuncia a chamada
 */
export function anunciaNestaTv({ fila, local_id: localId }, { filaUnica, tela }) {
  if (filaUnica && fila !== filaUnica) return false;
  return !tela?.locais || tela.locais.includes(Number(localId));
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

/**
 * "N012" vira "N, 12" e "PD007" vira "P D, 7": a voz não soletra os zeros e não lê o prefixo como palavra.
 * @param {string} codigo @returns {string}
 */
export function codigoFalado(codigo) {
  const [, prefixo = codigo, numero = ''] = /^([A-Z]+)(\d+)$/.exec(codigo) ?? [];
  return numero ? `${prefixo.split('').join(' ')}, ${Number.parseInt(numero, 10)}` : codigo;
}

/** No consultório a voz diz só o primeiro nome do paciente. @param {ChamadaNaTv} chamada @returns {string} */
export function textoDoAnuncio({ fila, primeiro_nome: primeiroNome, codigo, local }) {
  const onde = local ? `, ${local}` : '';
  if (fila === 'consultorio' && primeiroNome) return `${primeiroNome}, senha ${codigoFalado(codigo)}${onde}.`;
  return `Senha ${codigoFalado(codigo)}${onde}.`;
}

/** @param {boolean} vozLigada @param {ModoDoSom} modoDoSom @param {SomDaTv} [somDaTv] o da TV cadastrada @returns {string} */
export const mensagemDoRodape = (vozLigada, modoDoSom, somDaTv = 'padrao') => (
  vozLigada && modoDoSom !== 'off' && somDaTv === 'padrao' ? 'Fique atento à TV e ao chamado por voz' : 'Fique atento à TV');

/** @param {ChamadaNaTv} chamada @returns {string} classe da cor no histórico */
export function classeDoTipo({ prioridade, agendada }) {
  if (prioridade) return 'preferencial';
  return agendada ? 'agendada' : '';
}

/**
 * O que a sala de espera precisa saber de longe, além da senha: a prioridade legal (idosos, gestantes, PcD) e que a
 * mesma senha está sendo chamada de novo (quem não ouviu da primeira vez).
 * @param {Pick<ChamadaNaTv, 'prioridade' | 'vezes_chamada'>} chamada @returns {string[]}
 */
export function etiquetasDaChamada({ prioridade, vezes_chamada: vezesChamada }) {
  return [...(prioridade ? ['Preferencial'] : []), ...(vezesChamada > 1 ? ['Chamando novamente'] : [])];
}

/**
 * O horário da chamada, que vem do servidor na hora local ("2026-12-17 10:30:00").
 * @param {string | null} chamadaEm @returns {Date | null} null sem horário
 */
export function momentoDaChamada(chamadaEm) {
  const [, ano, mes, dia, hora, minuto, segundo] = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(chamadaEm ?? '') ?? [];
  return ano ? new Date(Number(ano), Number(mes) - 1, Number(dia), Number(hora), Number(minuto), Number(segundo)) : null;
}

/**
 * Há quanto tempo a senha foi chamada, para quem perdeu a chamada ("há 3 min"). O horário vem do servidor na hora
 * local ("2026-12-17 10:30:00"); um relógio da TV um pouco atrasado não gera tempo negativo.
 * @param {string | null} chamadaEm @param {Date} agora @returns {string} vazio sem horário
 */
export function tempoDesdeAChamada(chamadaEm, agora) {
  const quando = momentoDaChamada(chamadaEm);
  if (!quando) return '';
  const minutos = Math.floor((agora.getTime() - quando.getTime()) / 60_000);
  if (minutos < 1) return 'agora';
  return minutos < 60 ? `há ${minutos} min` : `há ${Math.floor(minutos / 60)} h`;
}

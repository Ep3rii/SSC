// HTML das três vistas do calendário dos campos de data: dias, meses e anos.
/** @import { LimitesDaData } from './datas-iso.js' */
import {
  DIAS_DA_SEMANA, MESES, MESES_CURTOS, anoPermitido, dentroDoLimite, diasDaGrade, doisDigitos, hojeEmIso, mesPermitido, paraIso, rotuloDaData, somarDias,
  ultimoDiaDoMes,
} from './datas-iso.js';

export const ANOS_POR_PAGINA = 12;
/** @param {string} caminho @param {string} [classe] @returns {string} */
const desenhar = (caminho, classe = '') => `<svg class="${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caminho}</svg>`;
export const ICONE_DO_CALENDARIO = desenhar('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', 'data-icone');
export const SETA_ANTERIOR = desenhar('<path d="m15 6-6 6 6 6"/>');
export const SETA_PROXIMA = desenhar('<path d="m9 6 6 6-6 6"/>');
const SETA_ABAIXO = desenhar('<path d="m6 9 6 6 6-6"/>', 'cal-seta');

/** @typedef {{ cabeca: string, corpo: string, anuncio: string }} Vista */
/** @typedef {{ limites: LimitesDaData, valor: string, mes: Date, anoInicial: number }} SituacaoDoCalendario */

/** @param {(string | false)[]} classes @returns {string} */
const juntarClasses = (classes) => classes.filter(Boolean).join(' ');
/** @param {boolean} permitido @returns {string} */
const desabilitar = (permitido) => (permitido ? '' : 'disabled');

/** @param {string} atributos @param {string} rotulo @param {boolean} permitido @param {string} seta @returns {string} */
function botaoDeNavegacao(atributos, rotulo, permitido, seta) {
  return `<button type="button" class="cal-nav" ${atributos} aria-label="${rotulo}" ${desabilitar(permitido)}>${seta}</button>`;
}

/** @param {SituacaoDoCalendario} situacao @returns {Vista} */
export function vistaDeMeses({ limites, valor, mes }) {
  const ano = mes.getFullYear();
  const escolhido = valor ? valor.slice(0, 7) : '';
  const agora = hojeEmIso().slice(0, 7);
  const celulas = MESES_CURTOS.map((nome, posicao) => {
    const chave = `${ano}-${doisDigitos(posicao + 1)}`;
    const classes = juntarClasses(['cal-celula', chave === escolhido && 'selecionado', chave === agora && 'hoje']);
    return `<button type="button" class="${classes}" data-mes-escolhido="${posicao}" tabindex="-1" aria-pressed="${chave === escolhido}"
        aria-label="${MESES[posicao]} de ${ano}${chave === agora ? ', mês atual' : ''}" ${desabilitar(mesPermitido(limites, ano, posicao))}>${nome}</button>`;
  }).join('');
  return {
    anuncio: `Meses de ${ano}`,
    cabeca: botaoDeNavegacao('data-passo="-12"', 'Ano anterior', anoPermitido(limites, ano - 1), SETA_ANTERIOR)
      + `<button type="button" class="cal-titulo" data-vista="anos" aria-label="${ano}, escolher o ano">${ano}${SETA_ABAIXO}</button>`
      + botaoDeNavegacao('data-passo="12"', 'Próximo ano', anoPermitido(limites, ano + 1), SETA_PROXIMA),
    corpo: `<div class="cal-grade-3" role="group" aria-label="Meses de ${ano}">${celulas}</div>`,
  };
}

/** @param {SituacaoDoCalendario} situacao @returns {Vista} */
export function vistaDeAnos({ limites, valor, anoInicial }) {
  const ultimo = anoInicial + ANOS_POR_PAGINA - 1;
  const anoEscolhido = Number(valor.slice(0, 4));
  const anoAtual = new Date().getFullYear();
  const anuncio = `Anos de ${anoInicial} a ${ultimo}`;
  const celulas = Array.from({ length: ANOS_POR_PAGINA }, (_, posicao) => {
    const ano = anoInicial + posicao;
    const classes = juntarClasses(['cal-celula', ano === anoEscolhido && 'selecionado', ano === anoAtual && 'hoje']);
    return `<button type="button" class="${classes}" data-ano-escolhido="${ano}" tabindex="-1" aria-pressed="${ano === anoEscolhido}"
        aria-label="${ano}${ano === anoAtual ? ', ano atual' : ''}" ${desabilitar(anoPermitido(limites, ano))}>${ano}</button>`;
  }).join('');
  return {
    anuncio,
    cabeca: botaoDeNavegacao('data-anos="-1"', 'Anos anteriores', anoPermitido(limites, anoInicial - 1), SETA_ANTERIOR)
      + `<span class="cal-titulo estatico">${anoInicial} – ${ultimo}</span>`
      + botaoDeNavegacao('data-anos="1"', 'Próximos anos', anoPermitido(limites, ultimo + 1), SETA_PROXIMA),
    corpo: `<div class="cal-grade-3" role="group" aria-label="${anuncio}">${celulas}</div>`,
  };
}

/** @param {Date} dia @param {Date} mes @param {SituacaoDoCalendario} situacao @returns {string} */
function celulaDoDia(dia, mes, { limites, valor }) {
  const iso = paraIso(dia);
  const hoje = hojeEmIso();
  const classes = juntarClasses(['cal-dia', dia.getMonth() !== mes.getMonth() && 'fora', iso === hoje && 'hoje', iso === valor && 'selecionado', dia.getDay() === 0 && 'domingo']);
  return `<button type="button" class="${classes}" data-iso="${iso}" tabindex="-1" aria-pressed="${iso === valor}"
        aria-label="${rotuloDaData(iso).principal}${iso === hoje ? ', hoje' : ''}" ${desabilitar(dentroDoLimite(limites, iso))}>${dia.getDate()}</button>`;
}

/** @param {SituacaoDoCalendario} situacao @returns {Vista} */
export function vistaDeDias(situacao) {
  const { limites, mes } = situacao;
  const nomeDoMes = MESES[mes.getMonth()];
  const anuncio = `${nomeDoMes} de ${mes.getFullYear()}`;
  const ultimoDoMes = `${mes.getFullYear()}-${doisDigitos(mes.getMonth() + 1)}-${doisDigitos(ultimoDiaDoMes(mes.getFullYear(), mes.getMonth()))}`;
  const semana = DIAS_DA_SEMANA.map((dia) => `<span class="cal-sem" aria-hidden="true">${dia}</span>`).join('');
  const titulos = `<span class="cal-titulos">
        <button type="button" class="cal-titulo" data-vista="meses" aria-label="${nomeDoMes}, escolher o mês">${nomeDoMes}${SETA_ABAIXO}</button>
        <button type="button" class="cal-titulo" data-vista="anos" aria-label="${mes.getFullYear()}, escolher o ano">${mes.getFullYear()}${SETA_ABAIXO}</button>
      </span>`;
  return {
    anuncio,
    cabeca: botaoDeNavegacao('data-passo="-1"', 'Mês anterior', !limites.min || paraIso(mes) > limites.min, SETA_ANTERIOR)
      + titulos + botaoDeNavegacao('data-passo="1"', 'Próximo mês', !limites.max || ultimoDoMes < limites.max, SETA_PROXIMA),
    corpo: `<div class="cal-dias" role="group" aria-label="${anuncio}">${semana}${diasDaGrade(mes).map((dia) => celulaDoDia(dia, mes, situacao)).join('')}</div>`,
  };
}

/** Atalhos em ordem cronológica; os que ficam fora do limite do campo não aparecem. @param {LimitesDaData} limites @returns {string} */
export function rodapeDeAtalhos(limites) {
  const hoje = hojeEmIso();
  const atalhos = [['ontem', 'Ontem', somarDias(hoje, -1)], ['hoje', 'Hoje', hoje], ['amanha', 'Amanhã', somarDias(hoje, 1)]]
    .filter(([, , iso]) => dentroDoLimite(limites, iso));
  if (!atalhos.length) return '';
  return `<div class="cal-rodape">${atalhos.map(([chave, texto]) => `<button type="button" class="cal-atalho" data-ir="${chave}">${texto}</button>`).join('')}</div>`;
}

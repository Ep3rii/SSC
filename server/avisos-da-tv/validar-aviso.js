/** @import { CorpoDaRequisicao, DadosDoAviso } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirDataIso, exigirOpcao, exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { validarProgramacaoDoAviso } = require('./validar-programacao-do-aviso');

const DURACAO_PADRAO_S = 10;
/** Texto e imagem: até 1 minuto. O vídeo fica o tempo dele (medido pelo painel ao escolher o arquivo), até 5 minutos. */
const DURACAO_MAXIMA_S = { texto: 60, imagem: 60, video: 300 };

/** @param {unknown} valor @param {'texto' | 'imagem' | 'video'} tipo @returns {number} */
function exigirDuracao(valor, tipo) {
  if (valor === undefined || valor === null || valor === '') return DURACAO_PADRAO_S;
  const segundos = Number(valor);
  const maximo = DURACAO_MAXIMA_S[tipo];
  if (Number.isInteger(segundos) && segundos >= 5 && segundos <= maximo) return segundos;
  throw new ErroHttp(400, `Duração do aviso inválida: recebido "${String(valor).slice(0, 10)}", esperado de 5 a ${maximo} segundos.`);
}

/** @param {unknown} valor @returns {string | null} */
const dataOuNula = (valor) => (valor === undefined || valor === null || valor === '' ? null : exigirDataIso(String(valor)));

/** @param {unknown} valor @param {Set<number>} idsDasTvs @returns {number[] | null} null = todas as TVs */
function exigirTvs(valor, idsDasTvs) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (!Array.isArray(valor)) throw new ErroHttp(400, `TVs do aviso inválidas: esperada uma lista de ids, recebido ${typeof valor}.`);
  const ids = [...new Set(valor.map(Number))];
  const desconhecida = ids.find((id) => !idsDasTvs.has(id));
  if (desconhecida !== undefined) throw new ErroHttp(400, `TV do aviso não encontrada (id ${desconhecida}).`);
  return ids.length ? ids : null;
}

/** @typedef {(nome: string, tipo: 'imagem' | 'video') => boolean} MidiaExiste */

/** @type {Record<'imagem' | 'video', string>} */
const FALTA_A_MIDIA = {
  imagem: 'Envie a imagem do aviso (PNG, JPEG ou WebP) antes de salvar.',
  video: 'Envie o vídeo do aviso (MP4 ou WebM) antes de salvar.',
};

/**
 * O arquivo do aviso de imagem ou de vídeo, já enviado e do tipo certo.
 * @param {'texto' | 'imagem' | 'video'} tipo @param {CorpoDaRequisicao} corpo @param {MidiaExiste} midiaExiste
 * @returns {{ imagem: string | null, video: string | null }}
 */
function exigirMidia(tipo, corpo, midiaExiste) {
  if (tipo === 'texto') return { imagem: null, video: null };
  const nome = textoOuNulo(corpo[tipo], 40);
  if (!nome || !midiaExiste(nome, tipo)) throw new ErroHttp(400, FALTA_A_MIDIA[tipo]);
  return tipo === 'imagem' ? { imagem: nome, video: null } : { imagem: null, video: nome };
}

/**
 * @param {CorpoDaRequisicao} corpo
 * @param {{ idsDasTvs: Set<number>, midiaExiste: MidiaExiste }} contexto
 * @returns {DadosDoAviso}
 */
function validarAviso(corpo, { idsDasTvs, midiaExiste }) {
  const tipo = /** @type {'texto' | 'imagem' | 'video'} */ (exigirOpcao(corpo.tipo, ['texto', 'imagem', 'video'], 'Tipo do aviso'));
  const titulo = textoOuNulo(corpo.titulo, 60);
  if (tipo === 'texto') exigirPreenchido(titulo, 'o título do aviso');
  const { imagem, video } = exigirMidia(tipo, corpo, midiaExiste);
  const [inicio, fim] = [dataOuNula(corpo.inicio), dataOuNula(corpo.fim)];
  if (inicio && fim && fim < inicio) throw new ErroHttp(400, `Período do aviso inválido: o fim (${fim}) é antes do início (${inicio}).`);
  return {
    tipo, titulo, imagem, video, inicio, fim,
    mensagem: tipo === 'texto' ? textoOuNulo(corpo.mensagem, 200) : null,
    duracao: exigirDuracao(corpo.duracao, tipo),
    tvs: exigirTvs(corpo.tvs, idsDasTvs),
    ...validarProgramacaoDoAviso(corpo),
    ativo: situacaoAtivo(corpo.ativo),
  };
}

module.exports = { validarAviso };

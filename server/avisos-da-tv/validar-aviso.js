/** @import { CorpoDaRequisicao, DadosDoAviso } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirDataIso, exigirOpcao, exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');

const DURACAO_PADRAO_S = 10;

/** @param {unknown} valor @returns {number} */
function exigirDuracao(valor) {
  if (valor === undefined || valor === null || valor === '') return DURACAO_PADRAO_S;
  const segundos = Number(valor);
  if (Number.isInteger(segundos) && segundos >= 5 && segundos <= 60) return segundos;
  throw new ErroHttp(400, `Duração do aviso inválida: recebido "${String(valor).slice(0, 10)}", esperado de 5 a 60 segundos.`);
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

/** @param {CorpoDaRequisicao} corpo @param {{ idsDasTvs: Set<number>, imagemExiste: (nome: string) => boolean }} contexto @returns {DadosDoAviso} */
function validarAviso(corpo, { idsDasTvs, imagemExiste }) {
  const tipo = /** @type {'texto' | 'imagem'} */ (exigirOpcao(corpo.tipo, ['texto', 'imagem'], 'Tipo do aviso'));
  const titulo = textoOuNulo(corpo.titulo, 60);
  const imagem = tipo === 'imagem' ? textoOuNulo(corpo.imagem, 40) : null;
  if (tipo === 'texto') exigirPreenchido(titulo, 'o título do aviso');
  if (tipo === 'imagem' && !(imagem && imagemExiste(imagem))) throw new ErroHttp(400, 'Envie a imagem do aviso (PNG, JPEG ou WebP) antes de salvar.');
  const [inicio, fim] = [dataOuNula(corpo.inicio), dataOuNula(corpo.fim)];
  if (inicio && fim && fim < inicio) throw new ErroHttp(400, `Período do aviso inválido: o fim (${fim}) é antes do início (${inicio}).`);
  return {
    tipo, titulo, imagem, inicio, fim,
    mensagem: tipo === 'texto' ? textoOuNulo(corpo.mensagem, 200) : null,
    duracao: exigirDuracao(corpo.duracao),
    tvs: exigirTvs(corpo.tvs, idsDasTvs),
    ativo: situacaoAtivo(corpo.ativo),
  };
}

module.exports = { validarAviso };

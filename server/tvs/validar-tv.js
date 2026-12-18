/** @import { CorpoDaRequisicao, DadosDaTv, EstiloDaTv, SomDaTv } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirOpcao, exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');

/** @type {SomDaTv[]} */
const SONS_DA_TV = ['padrao', 'campainha', 'mudo'];
/** @type {EstiloDaTv[]} */
const ESTILOS_DA_TV = ['padrao', 'guiches', 'serena'];
const FORMATO_DO_ENDERECO = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** "TV da Recepção!" vira "tv-da-recepcao": vai no endereço da TV (/tv/?tela=...). @param {string} nome @returns {string} */
function enderecoDoNome(nome) {
  const endereco = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return endereco || 'tv';
}

/** @param {unknown} valor @param {Set<number>} idsDosLocais @returns {number[] | null} null = todos os locais */
function exigirLocais(valor, idsDosLocais) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (!Array.isArray(valor)) throw new ErroHttp(400, `Locais da TV inválidos: esperada uma lista de ids, recebido ${typeof valor}.`);
  const ids = [...new Set(valor.map(Number))];
  const desconhecido = ids.find((id) => !idsDosLocais.has(id));
  if (desconhecido !== undefined) throw new ErroHttp(400, `Local da TV não encontrado (id ${desconhecido}).`);
  return ids.length ? ids : null;
}

/** @param {unknown} valor @returns {string | null} null = gerar do nome */
function exigirEndereco(valor) {
  const endereco = textoOuNulo(valor, 60);
  if (endereco === null) return null;
  if (FORMATO_DO_ENDERECO.test(endereco)) return endereco;
  throw new ErroHttp(400, `Endereço da TV inválido: "${endereco.slice(0, 40)}". Use letras minúsculas sem acento, números e hífens (ex.: recepcao-terreo).`);
}

/** @param {CorpoDaRequisicao} corpo @param {Set<number>} idsDosLocais @returns {DadosDaTv} */
function validarTv(corpo, idsDosLocais) {
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 40), 'o nome da TV'),
    endereco: exigirEndereco(corpo.endereco),
    locais: exigirLocais(corpo.locais, idsDosLocais),
    som: /** @type {SomDaTv} */ (corpo.som === undefined ? 'padrao' : exigirOpcao(corpo.som, SONS_DA_TV, 'Som da TV')),
    mostrar_avisos: situacaoAtivo(corpo.mostrar_avisos),
    ativa: situacaoAtivo(corpo.ativa),
    estilo: /** @type {EstiloDaTv} */ (exigirOpcao(corpo.estilo ?? 'padrao', ESTILOS_DA_TV, 'Estilo da tela')),
  };
}

module.exports = { ESTILOS_DA_TV, enderecoDoNome, validarTv };

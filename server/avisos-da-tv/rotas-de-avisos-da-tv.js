/** @import { Request, Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { AvisoDaTv } from '../tipos' */
const express = require('express');
const { corpoDaRequisicao, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');
const { TAMANHO_MAXIMO_BYTES, TAMANHO_MAXIMO_DO_VIDEO_BYTES } = require('./midia-da-tv');
const { validarAviso } = require('./validar-aviso');

const API = '/api/avisos-da-tv';
const NOME_DO_TIPO = { texto: 'texto', imagem: 'imagem', video: 'vídeo' };
/** Segundos sem chamada antes de os avisos voltarem: de 5 s a 5 min. */
const INTERVALO_MINIMO_S = 5;
const INTERVALO_MAXIMO_S = 300;

/** Para a auditoria: nunca o texto inteiro. @param {AvisoDaTv} aviso @returns {string} */
const descreverAviso = ({ id, tipo, titulo }) => `${NOME_DO_TIPO[tipo]} "${titulo ?? 'sem título'}" (id ${id})`;

/** @param {unknown} valor @returns {number} */
function exigirIntervalo(valor) {
  const segundos = Number(valor);
  if (Number.isInteger(segundos) && segundos >= INTERVALO_MINIMO_S && segundos <= INTERVALO_MAXIMO_S) return segundos;
  throw new ErroHttp(400, `Intervalo inválido: recebido "${String(valor).slice(0, 10)}", esperado de ${INTERVALO_MINIMO_S} a ${INTERVALO_MAXIMO_S} segundos.`);
}

/**
 * Públicas: a TV busca os seus avisos e as imagens. O nome da imagem é o hash do conteúdo, então nunca muda.
 * @param {TipoRouter} rotas @param {Componentes} componentes @returns {void}
 */
function rotasDaTv(rotas, { avisosDaTv, midiaDaTv, relogio, tvs }) {
  rotas.get('/api/tv/avisos', (requisicao, resposta) => {
    const endereco = typeof requisicao.query.tela === 'string' ? requisicao.query.tela.slice(0, 60) : '';
    const tv = endereco ? tvs.ativaPeloEndereco(endereco) : null;
    if (tv && !tv.mostrar_avisos) {
      resposta.json([]);
      return;
    }
    resposta.json(avisosDaTv.vigentes(dataLocal(relogio()), tv?.id ?? null));
  });

  rotas.get('/midia-da-tv/:arquivo', (requisicao, resposta) => {
    const imagem = midiaDaTv.arquivoPeloNome(String(requisicao.params.arquivo));
    if (!imagem) {
      resposta.status(404).end();
      return;
    }
    resposta.set({ 'Content-Type': imagem.tipo, 'Cache-Control': 'public, max-age=31536000, immutable' }).sendFile(imagem.arquivo);
  });
}

/** @param {Request} requisicao @returns {Buffer} o arquivo enviado como corpo */
const arquivoDoCorpo = (requisicao) => (Buffer.isBuffer(requisicao.body) ? requisicao.body : Buffer.alloc(0));

/**
 * Mídias, ordem da lista de reprodução e intervalo depois da chamada (gerente e administrador).
 * @param {TipoRouter} rotas @param {Componentes} componentes @returns {void}
 */
function rotasDaProgramacao(rotas, { auditoria, avisosDaTv, configuracoes, controleDeAcesso, midiaDaTv, notificador }) {
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');
  // o corpo é o arquivo em si; o formato real é conferido pelo conteúdo
  rotas.post(`${API}/imagem`, somenteGerente, express.raw({ type: () => true, limit: TAMANHO_MAXIMO_BYTES + 1 }), (requisicao, resposta) => {
    resposta.json({ imagem: midiaDaTv.guardar(arquivoDoCorpo(requisicao)) });
  });
  rotas.post(`${API}/video`, somenteGerente, express.raw({ type: () => true, limit: TAMANHO_MAXIMO_DO_VIDEO_BYTES + 1 }), (requisicao, resposta) => {
    resposta.json({ video: midiaDaTv.guardarVideo(arquivoDoCorpo(requisicao)) });
  });

  rotas.post(`${API}/ordem`, somenteGerente, (requisicao, resposta) => {
    const { ids } = corpoDaRequisicao(requisicao);
    if (!Array.isArray(ids) || !ids.length) throw new ErroHttp(400, 'Ordem dos avisos inválida: esperada a lista dos ids na ordem nova.');
    const lista = avisosDaTv.ordenar(ids.map(Number));
    auditoria.registrarDaRequisicao(requisicao, 'aviso_alterado', `ordem de ${ids.length} avisos`);
    notificador.configuracoesAlteradas();
    resposta.json(lista);
  });

  rotas.put(`${API}/intervalo`, somenteGerente, (requisicao, resposta) => {
    const segundos = exigirIntervalo(corpoDaRequisicao(requisicao).segundos);
    configuracoes.salvarValor('tv_intervalo_avisos', String(segundos));
    auditoria.registrarDaRequisicao(requisicao, 'aviso_alterado', `intervalo depois da chamada: ${segundos} s`);
    notificador.configuracoesAlteradas();
    resposta.json({ segundos });
  });
}

/** TVs › Avisos: gerente e administrador. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAvisosDaTv(componentes) {
  const { auditoria, avisosDaTv, controleDeAcesso, midiaDaTv, notificador, tvs } = componentes;
  const rotas = express.Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');
  /** @param {Request} requisicao */
  const dadosDoAviso = (requisicao) => validarAviso(corpoDaRequisicao(requisicao), {
    idsDasTvs: new Set(tvs.listar().map(({ id }) => id)), midiaExiste: (nome, tipo) => midiaDaTv.existe(nome, tipo),
  });
  /** As TVs abertas recarregam os avisos com o aviso de configuração. @param {Request} requisicao @param {string} acao @param {AvisoDaTv} aviso */
  const registrar = (requisicao, acao, aviso) => {
    auditoria.registrarDaRequisicao(requisicao, acao, descreverAviso(aviso));
    midiaDaTv.descartarForaDe(avisosDaTv.listar().flatMap(({ imagem, video }) => [imagem, video].filter((nome) => nome !== null)));
    notificador.configuracoesAlteradas();
  };
  rotasDaTv(rotas, componentes);
  rotasDaProgramacao(rotas, componentes);

  rotas.get(API, somenteGerente, (requisicao, resposta) => resposta.json(avisosDaTv.listar()));


  rotas.post(API, somenteGerente, (requisicao, resposta) => {
    const aviso = avisosDaTv.criar(dadosDoAviso(requisicao));
    registrar(requisicao, 'aviso_criado', aviso);
    resposta.json(aviso);
  });

  rotas.put(`${API}/:id`, somenteGerente, (requisicao, resposta) => {
    const aviso = avisosDaTv.alterar(inteiroOuNulo(requisicao.params.id), dadosDoAviso(requisicao));
    registrar(requisicao, 'aviso_alterado', aviso);
    resposta.json(aviso);
  });

  rotas.post(`${API}/:id/mover`, somenteGerente, (requisicao, resposta) => {
    const direcao = /** @type {'cima' | 'baixo'} */ (exigirOpcao(corpoDaRequisicao(requisicao).direcao, ['cima', 'baixo'], 'Direção'));
    const aviso = avisosDaTv.mover(inteiroOuNulo(requisicao.params.id), direcao);
    registrar(requisicao, 'aviso_alterado', aviso);
    resposta.json(avisosDaTv.listar());
  });

  rotas.delete(`${API}/:id`, somenteGerente, (requisicao, resposta) => {
    const aviso = avisosDaTv.excluir(inteiroOuNulo(requisicao.params.id));
    registrar(requisicao, 'aviso_excluido', aviso);
    resposta.json({ ok: true });
  });

  return rotas;
}

module.exports = { criarRotasDeAvisosDaTv };

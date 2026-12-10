/** @import { Request, Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { AvisoDaTv } from '../tipos' */
const express = require('express');
const { corpoDaRequisicao, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { TAMANHO_MAXIMO_BYTES } = require('./midia-da-tv');
const { validarAviso } = require('./validar-aviso');

const API = '/api/avisos-da-tv';

/** Para a auditoria: nunca o texto inteiro. @param {AvisoDaTv} aviso @returns {string} */
const descreverAviso = ({ id, tipo, titulo }) => `${tipo === 'imagem' ? 'imagem' : 'texto'} "${titulo ?? 'sem título'}" (id ${id})`;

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

/** TVs › Avisos: gerente e administrador. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAvisosDaTv(componentes) {
  const { auditoria, avisosDaTv, controleDeAcesso, midiaDaTv, notificador, tvs } = componentes;
  const rotas = express.Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');
  /** @param {Request} requisicao */
  const dadosDoAviso = (requisicao) => validarAviso(corpoDaRequisicao(requisicao), {
    idsDasTvs: new Set(tvs.listar().map(({ id }) => id)), imagemExiste: (nome) => Boolean(midiaDaTv.arquivoPeloNome(nome)),
  });
  /** As TVs abertas recarregam os avisos com o aviso de configuração. @param {Request} requisicao @param {string} acao @param {AvisoDaTv} aviso */
  const registrar = (requisicao, acao, aviso) => {
    auditoria.registrarDaRequisicao(requisicao, acao, descreverAviso(aviso));
    midiaDaTv.descartarForaDe(avisosDaTv.listar().flatMap(({ imagem }) => (imagem ? [imagem] : [])));
    notificador.configuracoesAlteradas();
  };
  rotasDaTv(rotas, componentes);

  rotas.get(API, somenteGerente, (requisicao, resposta) => resposta.json(avisosDaTv.listar()));

  // o corpo é a imagem em si; o formato real é conferido pelo conteúdo
  const corpoDaImagem = express.raw({ type: () => true, limit: TAMANHO_MAXIMO_BYTES + 1 });
  rotas.post(`${API}/imagem`, somenteGerente, corpoDaImagem, (requisicao, resposta) => {
    resposta.json({ imagem: midiaDaTv.guardar(Buffer.isBuffer(requisicao.body) ? requisicao.body : Buffer.alloc(0)) });
  });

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

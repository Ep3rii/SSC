/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Local, Senha } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, exigirOpcao, exigirPreenchido, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { validarNovaSenha } = require('./validar-nova-senha');

const STATUS_PELO_PAINEL = /** @type {const} */ (['aguardando', 'em_atendimento', 'finalizada', 'ausente', 'cancelada']);

/** @param {Senha} senha @returns {string} */
function descreverEmissao({ codigo, fila, prioridade, tipo_nome: tipo }) {
  const onde = fila === 'recepcao' ? `recepção, contingência, ${tipo}` : 'consultório';
  // o tipo "Preferencial" já diz a preferência: sem repetir "Preferencial, preferencial"
  const preferencia = prioridade && !/preferencial/i.test(onde) ? ', preferencial' : '';
  return `${codigo} (${onde}${preferencia})`;
}

/** @param {Senha} senha @param {Local} local @returns {string} */
function descreverChamada({ codigo, vezes_chamada: vezes }, local) {
  return `${codigo} em ${local.nome}${vezes > 1 ? ` (${vezes}ª chamada)` : ''}`;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeConsultaEEmissao({ auditoria, controleDeAcesso, locais, senhas, servicoDeSenhas, tiposDeSenha }) {
  const rotas = Router();

  rotas.get('/api/senhas', controleDeAcesso.exigirPerfil(), ({ query }, resposta) => {
    const status = textoOuNulo(query.status, 200)?.split(',') ?? [];
    resposta.json(senhas.listar({ data: textoOuNulo(query.data, 10) ?? senhas.hoje(), fila: textoOuNulo(query.fila, 20), status }));
  });

  rotas.post('/api/senhas', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const nova = validarNovaSenha(corpoDaRequisicao(requisicao), { locais, tiposDeSenha }, requisicao.usuario.id);
    const senha = servicoDeSenhas.emitir(nova);
    const [acao, detalhe] = nova.senhaOrigemId
      ? ['senha_encaminhada', `senha de origem id ${nova.senhaOrigemId} → ${senha.codigo}`] : ['senha_emitida', descreverEmissao(senha)];
    auditoria.registrarDaRequisicao(requisicao, acao, detalhe);
    resposta.json(senha);
  });

  return rotas;
}

/**
 * A senha atual do local como a tela do Atendimento a via (atual_id; null = nenhuma); sem o campo, não confere.
 * @param {Record<string, unknown>} corpo @returns {number | null | undefined}
 */
const atualVistaNaTela = (corpo) => (Object.hasOwn(corpo, 'atual_id') ? inteiroOuNulo(corpo.atual_id) : undefined);

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeChamada({ auditoria, controleDeAcesso, locais, senhas, servicoDeSenhas }) {
  const rotas = Router();

  rotas.post('/api/senhas/proxima', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const corpo = corpoDaRequisicao(requisicao);
    const local = locais.exigirAtivo(exigirPreenchido(inteiroOuNulo(corpo.local_id), 'o local'));
    const chamada = servicoDeSenhas.chamarProxima(local, requisicao.usuario.id, atualVistaNaTela(corpo));
    auditoria.registrarDaRequisicao(requisicao, 'senha_chamada', descreverChamada(chamada, local));
    resposta.json(chamada);
  });

  rotas.post('/api/senhas/:id/chamar', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const senha = senhas.exigirPorId(inteiroOuNulo(requisicao.params.id));
    if (['finalizada', 'cancelada'].includes(senha.status)) throw new ErroHttp(400, `A senha ${senha.codigo} já foi ${senha.status} e não pode ser chamada de novo.`);
    const corpo = corpoDaRequisicao(requisicao);
    const local = locais.exigirAtivo(exigirPreenchido(inteiroOuNulo(corpo.local_id) ?? senha.local_id, 'o local'));
    const chamada = servicoDeSenhas.chamar(senha, local, requisicao.usuario.id, atualVistaNaTela(corpo));
    auditoria.registrarDaRequisicao(requisicao, 'senha_chamada', descreverChamada(chamada, local));
    resposta.json(chamada);
  });

  rotas.post('/api/senhas/:id/status', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const status = exigirOpcao(corpoDaRequisicao(requisicao).status, STATUS_PELO_PAINEL, 'Status');
    const senha = senhas.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const alterada = servicoDeSenhas.mudarStatus(senha, status);
    auditoria.registrarDaRequisicao(requisicao, 'senha_status', `${senha.codigo}: ${senha.status} → ${status}`);
    resposta.json(alterada);
  });

  // o "Desfazer" do aviso depois de Finalizar
  rotas.post('/api/senhas/:id/desfazer-finalizacao', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const senha = senhas.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const anterior = exigirOpcao(corpoDaRequisicao(requisicao).anterior, ['chamada', 'em_atendimento'], 'Situação anterior');
    const reaberta = servicoDeSenhas.desfazerFinalizacao(senha, anterior);
    auditoria.registrarDaRequisicao(requisicao, 'senha_finalizacao_desfeita', `${senha.codigo}: finalizada → ${anterior}`);
    resposta.json(reaberta);
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeSenhas(componentes) {
  return Router().use(criarRotasDeConsultaEEmissao(componentes), criarRotasDeChamada(componentes));
}

module.exports = { criarRotasDeSenhas };

/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Configuracoes, Fila } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { TELAS_COM_LOGO } = require('../aparencia/logo-da-clinica');
const { linkDeAcompanhamento } = require('../acompanhamento/link-de-acompanhamento');
const { chamadaParaTv } = require('../senhas/chamada-para-tv');
const { tipoParaOTotem, tipoPedidoParaARecepcao } = require('../tipos-de-senha/tipo-pedido-para-a-recepcao');

/** Evita senhas repetidas por toque duplo no totem. */
const INTERVALO_DO_TOTEM_MS = 1500;

/** @param {Configuracoes} salvas @returns {Record<string, string>} */
function nomesDasTelas(salvas) {
  const ocultos = salvas.nomes_ocultos.split(',');
  return Object.fromEntries(TELAS_COM_LOGO.map((tela) => [
    tela, ocultos.includes(tela) ? '' : salvas[/** @type {keyof Configuracoes} */ (`nome_${tela}`)]?.trim() || salvas.nome_clinica,
  ]));
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotaDeConfiguracaoPublica({ configuracoes, httpsDaClinica, ambiente, logoDaClinica, primeiroAcesso, tiposDeSenha }) {
  return Router().get('/api/config', (requisicao, resposta) => {
    const salvas = configuracoes.ler();
    const portaHttps = ambiente.tlsProprio ? ambiente.porta : httpsDaClinica.porta();
    resposta.json({
      nome_clinica: salvas.nome_clinica,
      tv_voz: salvas.tv_voz === '1' && salvas.tv_nome_formato !== 'campainha',
      tv_voz_velocidade: Number(salvas.tv_voz_velocidade) || 0.9,
      tv_voz_nome: salvas.tv_voz_nome ?? '',
      tv_intervalo_avisos: Number(salvas.tv_intervalo_avisos) || 20,
      totem_mensagem: salvas.totem_mensagem,
      totem_impressao: salvas.totem_impressao === '1',
      tv_tema: salvas.tv_tema === 'escuro' ? 'escuro' : 'claro',
      totem_tema: salvas.totem_tema === 'escuro' ? 'escuro' : 'claro',
      agenda_inicio: salvas.agenda_inicio,
      agenda_fim: salvas.agenda_fim,
      agenda_intervalo: Number(salvas.agenda_intervalo),
      inatividade_min: configuracoes.minutosDeInatividade(),
      // a tela de login só explica onde está a senha inicial: ela nunca é enviada
      primeiro_acesso: primeiroAcesso.estaPendente(),
      https: portaHttps ? { porta: portaHttps } : null,
      logo_da_clinica: logoDaClinica.endereco(),
      // cada tela usa o próprio logo, ou o geral
      logos: logoDaClinica.enderecosDasTelas(),
      // o nome de cada tela: vazio se marcada "Sem nome"; senão o próprio, ou o geral
      nomes: nomesDasTelas(salvas),
      tipos_de_senha: tiposDeSenha.listar({ incluirInativos: false }).map(tipoParaOTotem),
    });
  });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDaTvEDoTotem({ ambiente, configuracoes, descobrirIpDoServidor, relogio, senhas, servicoDeSenhas, tiposDeSenha, tvs }) {
  const rotas = Router();
  /** @type {Map<string, number>} */
  const ultimaEmissaoPorIp = new Map();

  // ?tela=<endereço>: a TV cadastrada recebe só as chamadas dos seus locais e a própria configuração;
  // não achada (ou inativa), mostra todas e avisa, para nunca ficar em branco
  rotas.get('/api/tv', (requisicao, resposta) => {
    const salvas = configuracoes.ler();
    const enderecoPedido = typeof requisicao.query.tela === 'string' ? requisicao.query.tela.slice(0, 60) : '';
    const tv = enderecoPedido ? tvs.ativaPeloEndereco(enderecoPedido) : null;
    /** @param {Fila} fila @returns {object[]} */
    const ultimas = (fila) => senhas.ultimasChamadas(fila, tv?.locais ?? null).map((senha) => chamadaParaTv(senha, salvas));
    resposta.json({
      recepcao: ultimas('recepcao'), consultorio: ultimas('consultorio'),
      tela: tv && { nome: tv.nome, som: tv.som, mostrar_avisos: Boolean(tv.mostrar_avisos), locais: tv.locais },
      tela_desconhecida: Boolean(enderecoPedido) && !tv,
    });
  });

  rotas.post('/api/totem/senha', async (requisicao, resposta) => {
    const ip = requisicao.ip ?? '';
    const agora = relogio().getTime();
    if (agora - (ultimaEmissaoPorIp.get(ip) ?? 0) < INTERVALO_DO_TOTEM_MS) throw new ErroHttp(429, 'Aguarde um instante.');
    ultimaEmissaoPorIp.set(ip, agora);
    const tipo = tipoPedidoParaARecepcao(corpoDaRequisicao(requisicao), tiposDeSenha);
    const senha = servicoDeSenhas.emitir({ fila: 'recepcao', origem: 'totem', tipo });
    const salvas = configuracoes.ler();
    const ipDoServidor = salvas.totem_qr === '1' && !salvas.endereco_celular ? await descobrirIpDoServidor() : null;
    resposta.json({
      codigo: senha.codigo, prioridade: senha.prioridade, tipo_nome: senha.tipo_nome, tipo_cor: senha.tipo_cor,
      criada_em: senha.criada_em, a_frente: senhas.contarAFrente(senha),
      acompanhar: linkDeAcompanhamento(senha, salvas, { ip: ipDoServidor, porta: ambiente.porta }),
    });
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasPublicas(componentes) {
  return Router().use(criarRotaDeConfiguracaoPublica(componentes), criarRotasDaTvEDoTotem(componentes));
}

module.exports = { criarRotasPublicas };

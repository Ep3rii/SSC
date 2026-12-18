/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Configuracoes, Fila } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { nomesDasTelas } = require('../aparencia/nomes-das-telas');
const { linkDeAcompanhamento } = require('../acompanhamento/link-de-acompanhamento');
const { chamadaParaTv } = require('../senhas/chamada-para-tv');
const { estiloDaTela, postosDaTv } = require('./postos-da-tv');
const { tipoParaOTotem, tipoPedidoParaARecepcao } = require('../tipos-de-senha/tipo-pedido-para-a-recepcao');

/** O mesmo texto do totem: o nome do tipo, ou Normal/Preferencial. @param {{ tipo_nome?: string | null, prioridade: number }} senha @returns {string} */
const nomeDoAtendimento = ({ tipo_nome: nome, prioridade }) => nome || (prioridade ? 'Atendimento Preferencial' : 'Atendimento Normal');

/** Evita senhas repetidas por toque duplo no totem. */
const INTERVALO_DO_TOTEM_MS = 1500;

/**
 * Como o totem imprime a senha: ligada ou não, quem imprime e a largura do papel.
 * @param {Configuracoes} salvas
 * @returns {{ totem_impressao: boolean, totem_modo_impressao: string, totem_papel: string }}
 */
function impressaoNoTotem(salvas) {
  return {
    totem_impressao: salvas.totem_impressao === '1',
    totem_modo_impressao: salvas.totem_modo_impressao === 'rede' ? 'rede' : 'navegador',
    totem_papel: salvas.totem_papel === '58' ? '58' : '80',
  };
}

/**
 * O servidor imprime a senha do totem: no modo "Pelo SSC", ou sempre que o totem é o do app SSC Totem do tablet
 * (lá o navegador não imprime sem janela).
 * @param {Configuracoes} salvas @param {Record<string, unknown>} corpo o pedido da senha
 * @returns {boolean}
 */
const servidorImprimeASenha = (salvas, corpo) => salvas.totem_impressao === '1' && (salvas.totem_modo_impressao === 'rede' || corpo.pelo_app === true);

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotaDeConfiguracaoPublica({ configuracoes, httpsDaClinica, ambiente, logoDaClinica, primeiroAcesso, tiposDeSenha }) {
  return Router().get('/api/config', (requisicao, resposta) => {
    const salvas = configuracoes.ler();
    const portaHttps = ambiente.tlsProprio ? ambiente.porta : httpsDaClinica.porta();
    resposta.json({
      // a TV e o totem recarregam sozinhos quando a versão muda (depois de um "Atualizar agora")
      versao: ambiente.versao,
      nome_clinica: salvas.nome_clinica,
      tv_voz: salvas.tv_voz === '1' && salvas.tv_nome_formato !== 'campainha',
      tv_voz_velocidade: Number(salvas.tv_voz_velocidade) || 0.9,
      tv_voz_nome: salvas.tv_voz_nome ?? '',
      tv_destaque_ms: (Number(salvas.tv_destaque_segundos) || 6) * 1000,
      tv_intervalo_avisos: Number(salvas.tv_intervalo_avisos) || 20,
      totem_mensagem: salvas.totem_mensagem,
      ...impressaoNoTotem(salvas),
      tv_tema: salvas.tv_tema === 'escuro' ? 'escuro' : 'claro',
      totem_tema: salvas.totem_tema === 'escuro' ? 'escuro' : 'claro',
      agenda_inicio: salvas.agenda_inicio,
      agenda_fim: salvas.agenda_fim,
      agenda_intervalo: Number(salvas.agenda_intervalo),
      inatividade_min: configuracoes.minutosDeInatividade(),
      // o painel abre as senhas e os relatórios no dia de atendimento, que pode começar depois da meia-noite
      inicio_do_dia: salvas.inicio_do_dia,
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
function criarRotasDaTvEDoTotem(componentes) {
  const { ambiente, configuracoes, descobrirIpDoServidor, impressaoDaSenha, locais, relogio, senhas, servicoDeSenhas, tiposDeSenha, tvs } = componentes;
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
    const estilo = estiloDaTela(tv, requisicao.query.estilo);
    resposta.json({
      recepcao: ultimas('recepcao'), consultorio: ultimas('consultorio'), estilo,
      tela: tv && { nome: tv.nome, som: tv.som, mostrar_avisos: Boolean(tv.mostrar_avisos), locais: tv.locais, estilo: tv.estilo },
      tela_desconhecida: Boolean(enderecoPedido) && !tv,
      ...(estilo === 'guiches' ? { postos: postosDaTv({ tv, locais, senhas, salvas }) } : {}),
    });
  });

  rotas.post('/api/totem/senha', async (requisicao, resposta) => {
    const ip = requisicao.ip ?? '';
    const agora = relogio().getTime();
    if (agora - (ultimaEmissaoPorIp.get(ip) ?? 0) < INTERVALO_DO_TOTEM_MS) throw new ErroHttp(429, 'Aguarde um instante.');
    ultimaEmissaoPorIp.set(ip, agora);
    const corpo = corpoDaRequisicao(requisicao);
    const senha = servicoDeSenhas.emitir({ fila: 'recepcao', origem: 'totem', tipo: tipoPedidoParaARecepcao(corpo, tiposDeSenha) });
    const salvas = configuracoes.ler();
    const ipDoServidor = salvas.totem_qr === '1' && !salvas.endereco_celular ? await descobrirIpDoServidor() : null;
    const acompanhar = linkDeAcompanhamento(senha, salvas, { ip: ipDoServidor, porta: ambiente.porta });
    const aFrente = senhas.contarAFrente(senha);
    // impressora de rede, do computador ou do tablet (o app SSC Totem sempre pede): o servidor imprime antes de
    // responder, e o totem mostra o motivo se não deu
    const impressao = servidorImprimeASenha(salvas, corpo)
      ? await impressaoDaSenha.imprimirDoTotem({
        codigo: senha.codigo, tipo: nomeDoAtendimento(senha), aFrente,
        linkDoCelular: acompanhar?.endereco ?? null, impressoraId: inteiroOuNulo(corpo.impressora),
      })
      : null;
    resposta.json({
      codigo: senha.codigo, prioridade: senha.prioridade, tipo_nome: senha.tipo_nome, tipo_cor: senha.tipo_cor,
      criada_em: senha.criada_em, a_frente: aFrente, acompanhar, impressao,
    });
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasPublicas(componentes) {
  return Router().use(criarRotaDeConfiguracaoPublica(componentes), criarRotasDaTvEDoTotem(componentes));
}

module.exports = { criarRotasPublicas };

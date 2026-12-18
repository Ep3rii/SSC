// Um único servidor atende as três telas: /painel (PC), /tv (chamadas) e /totem (autoatendimento).
const express = require('express');
const { Server: ServidorDeTempoReal } = require('socket.io');
const { abrirPortas, criarServidorPrincipal } = require('./aplicacao/abrir-portas');
const { agendarTarefas } = require('./aplicacao/agendar-tarefas');
const { comporComponentes } = require('./aplicacao/compor-componentes');
const { lerAmbiente } = require('./aplicacao/ler-ambiente');
const { NotificadorSocketIo } = require('./aplicacao/notificador-socket-io');
const { prepararDadosIniciais } = require('./aplicacao/preparar-dados-iniciais');
const { aplicarPersonalizacaoDaInstalacao } = require('./aparencia/personalizacao-da-instalacao');
const { registrarRotas } = require('./aplicacao/registrar-rotas');
const { abrirBanco } = require('./banco/abrir-banco');
const { LoggerJson } = require('./comum/logger-json');
const { UltimosRegistros } = require('./diagnostico/ultimos-registros');

const relogio = () => new Date();
const ambiente = lerAmbiente(process.env);
const aplicacaoWeb = express();
const servidorPrincipal = criarServidorPrincipal(aplicacaoWeb, ambiente);
const tempoReal = new ServidorDeTempoReal(servidorPrincipal, { serveClient: true, maxHttpBufferSize: 1e5 });

const ultimosRegistros = new UltimosRegistros();
const logger = new LoggerJson({
  relogio,
  escrever: (linha) => {
    process.stdout.write(`${linha}\n`);
    ultimosRegistros.guardar(linha);
  },
});
// última defesa: um erro que escapou de todos os tratadores vai para o log com o nome do evento antes de o processo
// sair (o serviço do sistema reinicia o SSC); uma promessa rejeitada sem tratamento só é registrada
process.on('uncaughtException', (erro) => {
  logger.erro('erro_nao_tratado', erro);
  process.exit(1);
});
process.on('unhandledRejection', (erro) => logger.erro('promessa_sem_tratamento', erro));

const componentes = comporComponentes({
  ambiente,
  banco: abrirBanco(ambiente.pastaDeDados),
  logger,
  notificador: new NotificadorSocketIo({ tempoReal }),
  relogio,
  ultimosRegistros,
});

// o instalador da atualização anterior (se houve) já foi usado
componentes.instaladorDeAtualizacao.limparSobras();
prepararDadosIniciais(componentes);
aplicarPersonalizacaoDaInstalacao(componentes);
componentes.auditoria.registrar({ acao: 'servidor_iniciado', detalhe: `versão ${ambiente.versao}` });
registrarRotas(aplicacaoWeb, componentes);
abrirPortas({ aplicacaoWeb, servidorPrincipal, tempoReal }, componentes);
agendarTarefas(componentes);

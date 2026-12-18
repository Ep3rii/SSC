/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Ambiente, Logger, NotificadorDasTelas, Relogio } from '../tipos' */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { RepositorioDeAgendamentos } = require('../agendamentos/repositorio-de-agendamentos');
const { ConsultaDoAcompanhamento } = require('../acompanhamento/consulta-do-acompanhamento');
const { AcervoDeLogos } = require('../aparencia/acervo-de-logos');
const { MidiaDaTv } = require('../avisos-da-tv/midia-da-tv');
const { RepositorioDeAvisosDaTv } = require('../avisos-da-tv/repositorio-de-avisos-da-tv');
const { LogoDaClinica } = require('../aparencia/logo-da-clinica');
const { LogoImpresso } = require('../aparencia/logo-impresso');
const { PerfisDeAparencia } = require('../aparencia/perfis-de-aparencia');
const { RepositorioDePerfisDeAparencia } = require('../aparencia/repositorio-de-perfis-de-aparencia');
const { ServicoDeCheckin } = require('../agendamentos/servico-de-checkin');
const { ConsultaDeAuditoria } = require('../auditoria/consulta-de-auditoria');
const { TrilhaDeAuditoria } = require('../auditoria/trilha-de-auditoria');
const { ControleDeAcesso } = require('../autenticacao/controle-de-acesso');
const { LimiteDeTentativas } = require('../autenticacao/limite-de-tentativas');
const { PrimeiroAcesso } = require('../autenticacao/primeiro-acesso');
const { RepositorioDeSessoes } = require('../autenticacao/repositorio-de-sessoes');
const { ServicoDeLogin } = require('../autenticacao/servico-de-login');
const { CofreDeCertificados } = require('../certificados/cofre-de-certificados');
const { HttpsDaClinica } = require('../certificados/https-da-clinica');
const { RepositorioDeConfiguracoes } = require('../configuracoes/repositorio-de-configuracoes');
const { RepositorioDeLocais } = require('../locais/repositorio-de-locais');
const { abrirBancoEm } = require('../banco/abrir-banco');
const { criarConsultaAoGitHub } = require('../atualizacoes/ultima-versao-no-github');
const { VerificadorDeAtualizacao } = require('../atualizacoes/verificador-de-atualizacao');
const { InstaladorDeAtualizacao } = require('../atualizacoes/instalador-de-atualizacao');
const { TermosDaAtualizacao } = require('../atualizacoes/termos-da-atualizacao');
const { ImpressaoDaSenha } = require('../impressoras/impressao-da-senha');
const { ImpressoraDeRede } = require('../impressoras/impressora-de-rede');
const { RepositorioDeImpressoras } = require('../impressoras/repositorio-de-impressoras');
const { FilaDosProgramas } = require('../impressoras/fila-dos-programas');
const { RepositorioDeProgramas } = require('../impressoras/repositorio-de-programas');
const { criarInicioDoInstaladorNoWindows, criarInicioSimulado } = require('../atualizacoes/iniciar-instalador-no-windows');
const { BackupDiario } = require('../manutencao/backup-diario');
const { ListaDeBackups } = require('../manutencao/lista-de-backups');
const { RestauracaoDeBackup } = require('../manutencao/restauracao-de-backup');
const { ManutencaoPeriodica } = require('../manutencao/manutencao-periodica');
const { RepositorioDeProfissionais } = require('../profissionais/repositorio-de-profissionais');
const { descobrirIpDaRota, listarEnderecosDoServidor, listarIpsDaMaquina } = require('../rede/enderecos-do-servidor');
const { executarProcesso } = require('../rede/executar-processo');
const { GerenteDoIp } = require('../rede/gerente-do-ip');
const { RedeSimulada } = require('../rede/rede-simulada');
const { ScriptDeRedeDoWindows } = require('../rede/script-de-rede-do-windows');
const { VigiaDoIp } = require('../rede/vigia-do-ip');
const { RepositorioDeSenhas } = require('../senhas/repositorio-de-senhas');
const { RepositorioDeTiposDeSenha } = require('../tipos-de-senha/repositorio-de-tipos-de-senha');
const { ServicoDeSenhas } = require('../senhas/servico-de-senhas');
const { RepositorioDeTvs } = require('../tvs/repositorio-de-tvs');
const { DisponibilidadeDaAgenda } = require('../agendamentos/disponibilidade-da-agenda');
const { ServicoDeSeries } = require('../agendamentos/servico-de-series');
const { RepositorioDeBloqueios } = require('../bloqueios-de-agenda/repositorio-de-bloqueios');
const { RepositorioDeDiasSemAtendimento } = require('../dias-sem-atendimento/repositorio-de-dias-sem-atendimento');
const { RepositorioDaListaDeEspera } = require('../lista-de-espera/repositorio-da-lista-de-espera');
const { CopiaExternaDoBackup } = require('../manutencao/copia-externa-do-backup');
const { devolverArquivosDoBackup, guardarArquivosNoBackup } = require('../manutencao/arquivos-da-instalacao');
const { DiagnosticoDoSistema } = require('../diagnostico/diagnostico-do-sistema');
const { PastaDaCopiaEmThread } = require('../manutencao/pasta-da-copia-em-thread');
const { RelatoriosEmSegundoPlano } = require('../relatorios/relatorios-em-segundo-plano');
const { RemocaoDeCadastros } = require('../cadastros/remocao-de-cadastros');
const { RepositorioDeUsuarios } = require('../usuarios/repositorio-de-usuarios');

/**
 * @typedef {{ ambiente: Ambiente, banco: BancoDeDados, logger: Logger, notificador: NotificadorDasTelas, relogio: Relogio,
 *   ultimosRegistros: import('../diagnostico/ultimos-registros').UltimosRegistros }} Base
 */

/** Rede do servidor: o rede.ps1 no Windows instalado, a simulação nos testes, ou nada (Linux). @param {Ambiente} ambiente */
function scriptDeRedeDoAmbiente(ambiente) {
  const arquivoDeEstado = path.join(ambiente.pastaDeDados, 'rede.json');
  if (ambiente.redeSimulada) return new RedeSimulada({ arquivoDeEstado });
  if (!ambiente.scriptDeRede) return null;
  return new ScriptDeRedeDoWindows({
    caminhoDoScript: ambiente.scriptDeRede, arquivoDeEstado, pastaDeTrabalho: ambiente.pastaDeDados, executarProcesso,
    powershell: ambiente.powershell,
  });
}
/**
 * TVs cadastradas, avisos das TVs e acompanhamento da senha pelo celular.
 * @param {Base} base @param {() => string} hoje o dia de atendimento de agora
 */
function componentesDasTelasPublicas({ ambiente, banco }, hoje) {
  return {
    tvs: new RepositorioDeTvs({ banco }),
    avisosDaTv: new RepositorioDeAvisosDaTv({ banco }),
    midiaDaTv: new MidiaDaTv({ pasta: path.join(ambiente.pastaDeDados, 'midia-da-tv') }),
    consultaDoAcompanhamento: new ConsultaDoAcompanhamento({ banco, hoje }),
    // o link do QR da senha usa o IP atual do servidor (rota da rede), quando a clínica não configurou outro
    descobrirIpDoServidor: descobrirIpDaRota,
  };
}

/**
 * Dias sem atendimento, bloqueios, séries e lista de espera: tudo o que decide se um horário pode receber consulta.
 * @param {BancoDeDados} banco @param {RepositorioDeAgendamentos} agendamentos @param {RepositorioDeProfissionais} profissionais
 */
function componentesDaAgenda(banco, agendamentos, profissionais) {
  const bloqueios = new RepositorioDeBloqueios({ banco });
  const diasSemAtendimento = new RepositorioDeDiasSemAtendimento({ banco });
  const disponibilidade = new DisponibilidadeDaAgenda({ agendamentos, bloqueios, diasSemAtendimento, profissionais });
  return {
    bloqueios, diasSemAtendimento, disponibilidade,
    servicoDeSeries: new ServicoDeSeries({ banco, agendamentos, disponibilidade }),
    listaDeEspera: new RepositorioDaListaDeEspera({ banco }),
  };
}

/** @typedef {ReturnType<typeof comporComponentes>} Componentes */

/**
 * Térmicas de rede do totem: o servidor imprime a senha direto (Configurações › Impressoras do totem).
 * @param {BancoDeDados} banco @param {RepositorioDeConfiguracoes} configuracoes @param {LogoImpresso} logoImpresso
 * @param {Relogio} relogio @param {Logger} logger
 */
function componentesDasImpressoras(banco, configuracoes, logoImpresso, relogio, logger) {
  const impressoras = new RepositorioDeImpressoras({ banco });
  const impressoraDeRede = new ImpressoraDeRede();
  const programasDeImpressao = new RepositorioDeProgramas({ banco, relogio });
  const filaDosProgramas = new FilaDosProgramas();
  const impressaoDaSenha = new ImpressaoDaSenha({
    impressoras, impressora: impressoraDeRede, programas: programasDeImpressao, fila: filaDosProgramas, configuracoes, logoImpresso, relogio, logger,
  });
  return { impressoras, impressoraDeRede, logoImpresso, programasDeImpressao, filaDosProgramas, impressaoDaSenha };
}

/**
 * Aviso de versão nova e "Atualizar agora" (edição AT); o instalador baixado fica em dados/atualizacao.
 * @param {Ambiente} ambiente @param {RepositorioDeConfiguracoes} configuracoes @param {Relogio} relogio @param {Logger} logger
 * @param {ListaDeBackups} listaDeBackups
 */
function componentesDeAtualizacao(ambiente, configuracoes, relogio, logger, listaDeBackups) {
  const pasta = path.join(ambiente.pastaDeDados, 'atualizacao');
  const instaladorDeAtualizacao = new InstaladorDeAtualizacao({
    pasta, origemPermitida: ambiente.origemDosInstaladores, plataforma: process.platform, chavePublica: ambiente.chaveDasVersoes, logger, buscar: fetch,
    // o banco como estava, para voltar se a versão nova der problema (Configurações › Backups)
    guardarBackup: (versao) => listaDeBackups.copiarBancoAtual('antes-da-atualizacao', `Atualizar agora (para a ${versao})`),
    iniciarInstalador: ambiente.atualizacaoSimulada ? criarInicioSimulado(pasta) : criarInicioDoInstaladorNoWindows(executarProcesso),
  });
  return {
    verificadorDeAtualizacao: new VerificadorDeAtualizacao({
      buscarUltimaVersao: ambiente.enderecoDeAtualizacao ? criarConsultaAoGitHub(ambiente.enderecoDeAtualizacao, fetch) : null,
      versaoAtual: ambiente.versao, configuracoes, relogio, logger, plataforma: process.platform, arquitetura: process.arch, edicao: ambiente.edicao,
    }),
    instaladorDeAtualizacao,
    // o mesmo registro em que os instaladores gravam o aceite (server/instalacao/registrar-aceite-dos-termos.js)
    termosDaAtualizacao: new TermosDaAtualizacao({
      baixarConferido: (pacote, arquivo) => instaladorDeAtualizacao.baixarConferido(pacote, arquivo),
      arquivoDoRegistro: path.join(ambiente.pastaDeDados, 'termos-aceitos.txt'), relogio,
    }),
  };
}

/** Os relatórios longos leem o mesmo arquivo do banco, numa thread. @param {Ambiente} ambiente @returns {RelatoriosEmSegundoPlano} */
const relatoriosDoBanco = (ambiente) => new RelatoriosEmSegundoPlano({ caminhoDoBanco: path.join(ambiente.pastaDeDados, 'ssc.db'), pastaTemporaria: os.tmpdir() });

/** @param {Base} base */
function comporComponentesPrincipais(base) {
  const { ambiente, banco, logger, notificador, relogio } = base;
  const configuracoes = new RepositorioDeConfiguracoes({ banco });
  const auditoria = new TrilhaDeAuditoria({ banco, relogio, logger });
  const sessoes = new RepositorioDeSessoes({ banco, configuracoes, relogio });
  const usuarios = new RepositorioDeUsuarios({ banco });
  const limiteDeTentativas = new LimiteDeTentativas({ relogio });
  const agendamentos = new RepositorioDeAgendamentos({ banco });
  const profissionais = new RepositorioDeProfissionais({ banco });
  const senhas = new RepositorioDeSenhas({ banco, relogio, inicioDoDia: () => configuracoes.lerValor('inicio_do_dia') || '00:00' });
  const locais = new RepositorioDeLocais({ banco });
  const servicoDeSenhas = new ServicoDeSenhas({ agendamentos, configuracoes, locais, notificador, senhas, emTransacao: (tarefa) => banco.emTransacao(tarefa) });
  const completar = (/** @type {string} */ copia) => guardarArquivosNoBackup(copia, ambiente.pastaDeDados);
  const backup = new BackupDiario({ banco, pasta: ambiente.pastaDeBackup, diasMantidos: ambiente.diasDeBackup, relogio, completar });
  const copiaDoBackup = new CopiaExternaDoBackup({
    configuracoes, backup, diasMantidos: ambiente.diasDeBackup, relogio, pastaDaCopia: new PastaDaCopiaEmThread() });
  const listaDeBackups = new ListaDeBackups({ banco, pasta: ambiente.pastaDeBackup, relogio, completar });
  const logoDaClinica = new LogoDaClinica({ pastaDeDados: ambiente.pastaDeDados, configuracoes });
  const acervoDeLogos = new AcervoDeLogos({ pasta: path.join(ambiente.pastaDeDados, 'marca', 'perfis') });
  return {
    ...base, acervoDeLogos, agendamentos, auditoria, backup, copiaDoBackup, listaDeBackups, logoDaClinica,
    perfisDeAparencia: new PerfisDeAparencia({
      configuracoes, logoDaClinica, acervo: acervoDeLogos, repositorio: new RepositorioDePerfisDeAparencia({ banco }), relogio, logger,
    }),
    configuracoes, limiteDeTentativas, locais, profissionais, senhas, servicoDeSenhas, sessoes, usuarios,
    consultaDeAuditoria: new ConsultaDeAuditoria({ banco }),
    controleDeAcesso: new ControleDeAcesso({ auditoria, configuracoes, sessoes }),
    httpsDaClinica: new HttpsDaClinica({
      ativo: ambiente.httpsAutomatico, portaHttps: ambiente.portaHttps, enderecos: listarEnderecosDoServidor,
      cofre: () => new CofreDeCertificados({ pasta: path.join(ambiente.pastaDeDados, 'https') }), configuracoes, auditoria, relogio, logger,
    }),
    remocaoDeCadastros: new RemocaoDeCadastros({ banco }), relatoriosEmSegundoPlano: relatoriosDoBanco(ambiente),
    manutencao: new ManutencaoPeriodica({ auditoria, backup, banco, configuracoes, copiaDoBackup, listaDeBackups, logger, relogio, sessoes }),
    primeiroAcesso: new PrimeiroAcesso({ pastaDeDados: ambiente.pastaDeDados }),
    servicoDeCheckin: new ServicoDeCheckin({ agendamentos, profissionais, servicoDeSenhas }),
    servicoDeLogin: new ServicoDeLogin({ limiteDeTentativas, usuarios }),
    tiposDeSenha: new RepositorioDeTiposDeSenha({ banco }),
    ...componentesDasTelasPublicas(base, () => senhas.hoje()),
    ...componentesDaAgenda(banco, agendamentos, profissionais),
    vigiaDoIp: new VigiaDoIp({ configuracoes, listarIps: listarIpsDaMaquina, descobrirIpDaRota }),
    ...componentesDeAtualizacao(ambiente, configuracoes, relogio, logger, listaDeBackups),
    ...componentesDasImpressoras(banco, configuracoes, new LogoImpresso({ pastaDeDados: ambiente.pastaDeDados, logoDaClinica }), relogio, logger),
    gerenteDoIp: new GerenteDoIp({
      script: scriptDeRedeDoAmbiente(ambiente), descobrirIp: descobrirIpDaRota, relogio, logger, auditoria, notificador,
      estadoFixado: { existe: () => fs.existsSync(path.join(ambiente.pastaDeDados, 'rede.json')) },
    }),
  };
}

/**
 * Restaurar devolve também os logos, a mídia da TV e a autoridade da clínica; o HTTPS passa a usar a restaurada.
 * @param {ReturnType<typeof comporComponentesPrincipais>} componentes @returns {RestauracaoDeBackup}
 */
function restauracaoComArquivos({ ambiente, banco, httpsDaClinica, listaDeBackups }) {
  return new RestauracaoDeBackup({
    banco, caminhoDoBanco: path.join(ambiente.pastaDeDados, 'ssc.db'), lista: listaDeBackups, abrirBancoEm,
    devolverArquivos: (restaurado) => {
      const devolvidos = devolverArquivosDoBackup(restaurado, ambiente.pastaDeDados);
      if (devolvidos.certificado) httpsDaClinica.recarregar();
      return devolvidos;
    },
  });
}

/**
 * Único lugar onde as classes são instanciadas e ligadas umas às outras. O diagnóstico vem por último: ele lê a
 * situação de várias peças já ligadas.
 * @param {Base} base
 */
function comporComponentes(base) {
  const componentes = comporComponentesPrincipais(base);
  const diagnosticoDoSistema = new DiagnosticoDoSistema({
    ...componentes, situacaoDaAtualizacao: () => componentes.verificadorDeAtualizacao.situacao(), listarIps: listarIpsDaMaquina,
  });
  return { ...componentes, diagnosticoDoSistema, restauracaoDeBackup: restauracaoComArquivos(componentes) };
}

module.exports = { comporComponentes };

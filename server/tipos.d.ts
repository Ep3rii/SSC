export type Perfil = 'atendente' | 'gerente' | 'admin';
export type TipoDeLocal = 'guiche' | 'consultorio';
export type Fila = 'recepcao' | 'consultorio';
export type StatusDaSenha = 'aguardando' | 'chamada' | 'em_atendimento' | 'finalizada' | 'ausente' | 'cancelada';
export type StatusDoAgendamento = 'agendado' | 'chegou' | 'atendido' | 'faltou' | 'cancelado';
export type Relogio = () => Date;
export type CorpoDaRequisicao = Record<string, unknown>;
export type ValorSql = string | number | null;

export interface Usuario {
  id: number;
  nome: string;
  usuario: string;
  senha_hash: string;
  perfil: Perfil;
  ativo: number;
  trocar_senha: number;
}
export type UsuarioDaSessao = Pick<Usuario, 'id' | 'nome' | 'usuario' | 'perfil' | 'trocar_senha'>;
export type AutorDaAcao = Pick<Usuario, 'id' | 'usuario'>;

export interface Local {
  id: number;
  nome: string;
  tipo: TipoDeLocal;
  profissional: string | null;
  ativo: number;
}
export type DadosDoLocal = Omit<Local, 'id'>;

/** Dia da semana ("0" = domingo) → intervalos [início, fim]; o dia ausente é dia sem atendimento do profissional. */
export type HorarioDoProfissional = Record<string, [string, string][]>;
export interface Profissional {
  id: number;
  nome: string;
  especialidade: string | null;
  consultorio_id: number | null;
  ativo: number;
  /** null: o horário da clínica */
  horario: HorarioDoProfissional | null;
}
export type DadosDoProfissional = Omit<Profissional, 'id'>;

/** Tipo de senha da recepção (cadastrado no painel e mostrado no totem). */
export interface TipoDeSenha {
  id: number;
  nome: string;
  /** uma letra de A a Z, exceto C (reservada às senhas de consultório) */
  letra: string;
  descricao: string | null;
  /** 1: chamado antes dos comuns; entre si, por ordem de chegada */
  preferencial: number;
  ativo: number;
  /** posição do botão no totem */
  ordem: number;
  /** uma de CORES_DOS_TIPOS; null = automática (azul comum, destaque preferencial) */
  cor: string | null;
}
export type DadosDoTipoDeSenha = Omit<TipoDeSenha, 'id'>;
/** O que o totem precisa para desenhar os botões. */
export interface TipoDeSenhaNoTotem {
  id: number;
  nome: string;
  letra: string;
  descricao: string | null;
  preferencial: boolean;
  cor: string | null;
}

/** Linha de `senhas` com os nomes trazidos das tabelas relacionadas. */
export interface Senha {
  id: number;
  codigo: string;
  fila: Fila;
  prioridade: number;
  paciente: string | null;
  consultorio_id: number | null;
  agendamento_id: number | null;
  status: StatusDaSenha;
  criada_em: string;
  chamada_em: string | null;
  local_id: number | null;
  vezes_chamada: number;
  local_nome: string | null;
  local_tipo: TipoDeLocal | null;
  consultorio_profissional: string | null;
  agenda_profissional: string | null;
  tipo_id: number | null;
  tipo_nome: string | null;
  tipo_cor: string | null;
  /** link do acompanhamento pelo celular (/fila/?s=) */
  token_publico: string | null;
}
export interface NovaSenha {
  fila: Fila;
  origem: 'totem' | 'painel';
  prioridade?: boolean;
  /** obrigatório na fila da recepção: define a letra do código e a preferência */
  tipo?: TipoDeSenha | null;
  paciente?: string | null;
  consultorioId?: number | null;
  agendamentoId?: number | null;
  senhaOrigemId?: number | null;
  usuarioId?: number | null;
}
export interface FiltroDeSenhas {
  data: string;
  fila: string | null;
  status: string[];
}

export interface DadosDoAgendamento {
  paciente: string;
  telefone: string | null;
  documento: string | null;
  profissional_id: number;
  consultorio_id: number | null;
  data: string;
  hora: string;
  observacoes: string | null;
}
export interface Agendamento extends DadosDoAgendamento {
  id: number;
  status: StatusDoAgendamento;
  senha_id: number | null;
  /** consultas recorrentes: o id da primeira da série */
  serie_id?: number | null;
  /** trazido da tabela de profissionais pela consulta do repositório */
  profissional_nome?: string | null;
}

/** Situação de um horário para receber consulta (o motivo: a descrição do feriado, do bloqueio ou quem ocupa). */
export interface SituacaoDoHorario {
  situacao: 'livre' | 'ocupada' | 'sem_atendimento' | 'bloqueada' | 'fora_do_horario';
  motivo: string | null;
}
export interface DataDaSerie extends SituacaoDoHorario {
  data: string;
  hora: string;
}
/** Consulta atingida por um feriado ou bloqueio novo: o painel lista para remarcar. */
export interface ConsultaEmConflito {
  id: number;
  paciente: string;
  data: string;
  hora: string;
  profissional_nome: string | null;
}
export interface HorarioLiberado {
  profissional_id: number;
  profissional_nome: string | null;
  data: string;
  hora: string;
  /** pessoas da lista de espera que aceitariam o horário */
  interessados: number;
}
export interface DadosDoDiaSemAtendimento {
  data: string;
  descricao: string;
  /** 1: repete o dia e o mês todo ano */
  todo_ano: number;
}
export interface DiaSemAtendimento extends DadosDoDiaSemAtendimento {
  id: number;
}
export interface DiaSemAtendimentoNoPeriodo {
  data: string;
  descricao: string;
}
export interface DadosDoBloqueio {
  profissional_id: number;
  data_inicio: string;
  data_fim: string;
  /** sem horas: o dia inteiro */
  hora_inicio: string | null;
  hora_fim: string | null;
  motivo: string;
}
export interface BloqueioDeAgenda extends DadosDoBloqueio {
  id: number;
  profissional_nome: string | null;
}
export type SituacaoDoPedidoDeEspera = 'aguardando' | 'encaixado' | 'desistiu';
export interface DadosDoPedidoDeEspera {
  paciente: string;
  telefone: string | null;
  /** null: qualquer profissional */
  profissional_id: number | null;
  periodo: 'qualquer' | 'manha' | 'tarde';
  /** "1,3" (0 = domingo), ou null para qualquer dia */
  dias_semana: string | null;
  observacoes: string | null;
}
export interface PedidoDeEspera extends DadosDoPedidoDeEspera {
  id: number;
  situacao: SituacaoDoPedidoDeEspera;
  agendamento_id: number | null;
  criado_em: string;
  encerrado_em: string | null;
  profissional_nome: string | null;
}

export interface EspacoEmDisco {
  livre: number;
  total: number;
}
export interface AlertaDoBackup {
  tipo: 'copia_falhou' | 'copia_atrasada' | 'copia_sem_resposta' | 'disco_cheio_servidor' | 'disco_cheio_destino';
  mensagem: string;
}
/** Um backup na pasta da cópia externa (SSC-backups). */
export interface CopiaDoBackupListada {
  nome: string;
  criadoEm: string;
  tamanho: number;
}
/** Cópia do backup num pen drive ou numa pasta da rede (Configurações › Backups). */
export interface SituacaoDaCopiaDoBackup {
  /** vazio: cópia desligada */
  destino: string;
  ultima_copia: string | null;
  erro: string | null;
  espaco: { servidor: EspacoEmDisco | null; destino: EspacoEmDisco | null };
  /** as cópias saem cifradas com a senha da cópia */
  cifrada: boolean;
  alertas: AlertaDoBackup[];
}

export interface Configuracoes {
  nome_clinica: string;
  /** nome próprio de cada tela; vazio = usa o nome_clinica */
  nome_painel: string;
  nome_tv: string;
  nome_totem: string;
  nome_inicio: string;
  nome_impressao: string;
  /** página do celular (/fila) */
  nome_celular: string;
  /** telas sem nome nenhum, separadas por vírgula (ex.: "tv,impressao") */
  nomes_ocultos: string;
  tv_nome_formato: string;
  tv_voz: string;
  /** '0.75' a '1.3' */
  tv_voz_velocidade: string;
  /** segundos mínimos da chamada em destaque: '4' a '20' */
  tv_destaque_segundos: string;
  /** segundos sem chamada antes de os avisos voltarem à TV (5 a 300) */
  tv_intervalo_avisos: string;
  /** nome da voz do sistema; vazio = automática */
  tv_voz_nome: string;
  totem_mensagem: string;
  totem_impressao: string;
  /** quem imprime a senha do totem: o navegador dele ou o servidor, na térmica de rede */
  totem_modo_impressao: string;
  totem_papel: string;
  /** 'claro' ou 'escuro' */
  tv_tema: string;
  totem_tema: string;
  agenda_inicio: string;
  agenda_fim: string;
  agenda_intervalo: string;
  retencao_dias: string;
  inatividade_min: string;

  /** HH:MM em que começa o dia de atendimento das senhas (clínicas 24 h); "00:00" é o calendário */

  inicio_do_dia: string;
  /** id de uma paleta pronta ou 'personalizada' */
  paleta: string;
  /** #RRGGBB; usadas só com a paleta 'personalizada': primária, secundária e terciária */
  cor_principal: string;
  cor_destaque: string;
  /** vazia nas instalações de antes das três cores: vale a terciária da paleta padrão */
  cor_terciaria: string;
  /** '1' consulta a última versão publicada a cada 12 horas; '0' não consulta */
  verificar_atualizacoes: string;
  /** versão escondida com "Agora não" no aviso de atualização */
  atualizacao_dispensada: string;
  /** hash curto do logo da clínica; vazio = sem logo */
  logo_versao: string;
  logo_formato: string;
  /** JSON com os logos próprios de cada tela: { tv: { versao, formato } } */
  logos_das_telas: string;
  /** id do perfil de aparência aplicado ou salvo por último; vazio = nenhum */
  perfil_ativo: string;
  /** '1' imprime e mostra no totem o QR para acompanhar a senha pelo celular; '0' (padrão) não */
  totem_qr: string;
  /** início do link do QR (ex.: http://192.168.0.10:3000); vazio = o IP atual do servidor e a porta HTTP */
  endereco_celular: string;
  /** nome do Wi-Fi impresso junto do QR; opcional */
  wifi_paciente: string;
}

/** Som de uma TV: o das Configurações (campainha e voz), só a campainha, ou nenhum. */
export type SomDaTv = 'padrao' | 'campainha' | 'mudo';
/** O desenho da tela: o de sempre, o painel de guichês (um bloco por local) ou a recepção serena (avisos em primeiro plano). */
export type EstiloDaTv = 'padrao' | 'guiches' | 'serena';

/** TV cadastrada (Cadastros › TVs). locais null = todos os guichês e consultórios. */
export interface TvCadastrada {
  id: number;
  nome: string;
  endereco: string;
  locais: number[] | null;
  som: SomDaTv;
  mostrar_avisos: number;
  ativa: number;
  estilo: EstiloDaTv;
}
export type DadosDaTv = Omit<TvCadastrada, 'id' | 'endereco'> & { endereco: string | null };

/** O que a própria TV recebe da sua configuração, em /api/tv?tela=. */
export interface ConfiguracaoDaTv {
  nome: string;
  som: SomDaTv;
  mostrar_avisos: boolean;
  locais: number[] | null;
  estilo: EstiloDaTv;
}

/** Aviso das TVs (TVs › Avisos). tvs null = todas; inicio e fim AAAA-MM-DD, opcionais. */
export interface AvisoDaTv {
  id: number;
  tipo: 'texto' | 'imagem' | 'video';
  titulo: string | null;
  mensagem: string | null;
  /** arquivo em midia-da-tv (hash.formato) */
  imagem: string | null;
  /** vídeo em midia-da-tv (hash.mp4 ou hash.webm), tocado sem som */
  video: string | null;
  /** segundos na tela: de 5 a 60; vídeo, o tempo dele, até 300 */
  duracao: number;
  inicio: string | null;
  fim: string | null;
  tvs: number[] | null;
  /** dias da semana (0 = domingo); null = todos */
  dias: number[] | null;
  /** intervalos [início, fim] em HH:MM; null = o dia todo */
  horarios: [string, string][] | null;
  /** vezes por rodada, de 1 a 3 */
  frequencia: number;
  ativo: number;
  ordem: number;
}
export type DadosDoAviso = Omit<AvisoDaTv, 'id' | 'ordem'>;
/** O que a TV recebe de cada aviso: os dias já vêm filtrados; o horário a TV confere pelo relógio dela. */
export type AvisoNaTv = Pick<AvisoDaTv, 'id' | 'tipo' | 'titulo' | 'mensagem' | 'imagem' | 'video' | 'duracao' | 'horarios' | 'frequencia'>;

/** O que a página do celular (/fila) mostra de uma senha: nunca o nome do paciente. */
export interface SituacaoParaOCelular {
  codigo: string;
  situacao: 'aguardando' | 'chamada' | 'encaminhada' | 'em_atendimento' | 'concluida' | 'ausente' | 'cancelada';
  /** senhas que serão chamadas antes (aguardando ou encaminhada) */
  a_frente: number;
  local: string | null;
  espera_media_min: number;
  /** quantas vezes a senha atual foi chamada (a rechamada aumenta) */
  chamadas: number;
}

/** Um logo guardado: hash curto do conteúdo e formato reconhecido (png, jpeg, webp ou svg). */
export interface DadosDoLogo {
  versao: string;
  formato: string;
}

/** A aparência num instante: os valores das configurações de aparência e os logos ('geral' e os de cada tela). */
export interface FotografiaDaAparencia {
  valores: Record<string, string>;
  logos: Record<string, DadosDoLogo>;
}

export interface PerfilDeAparencia {
  id: number;
  nome: string;
  aparencia: FotografiaDaAparencia;
  atualizado_em: string;
}

/** O que o painel mostra de cada perfil, sem a fotografia inteira. */
export interface ResumoDoPerfilDeAparencia {
  id: number;
  nome: string;
  atualizado_em: string;
  nome_clinica: string;
  /** primária, secundária e terciária, já resolvidas da paleta */
  cores: string[];
  modos: { tv: string, totem: string };
  /** endereço do logo geral guardado no perfil */
  logo: string | null;
}

export interface SituacaoDosPerfisDeAparencia {
  perfis: ResumoDoPerfilDeAparencia[];
  ativo: number | null;
  /** a aparência mudou depois que o perfil ativo foi aplicado ou salvo */
  alterado: boolean;
}

/** Cores das telas, já com os tons derivados, e o que foi ajustado para manter a leitura. */
export interface TemaDaClinica {
  variaveis: Record<string, string>;
  /** as mesmas variáveis no modo escuro (server/aparencia/tema-escuro.js) */
  escuras: Record<string, string>;
  ajustes: string[];
}

export interface EventoDeAuditoria {
  acao: string;
  detalhe?: string;
  autor?: AutorDaAcao | null;
  ip?: string | null;
}
export interface RegistroDeAuditoria {
  id: number;
  quando: string;
  usuario_id: number | null;
  usuario: string | null;
  acao: string;
  detalhe: string | null;
  ip: string | null;
  hash_anterior: string | null;
  hash: string | null;
}
export interface FiltroDeAuditoria {
  de: string;
  ate: string;
  categoria: string | null;
  usuario: string | null;
  busca: string | null;
  acao: string | null;
  pagina: number;
}

export interface Logger {
  info(evento: string, campos?: Record<string, unknown>): void;
  erro(evento: string, erro: unknown, campos?: Record<string, unknown>): void;
}

export interface NotificadorDasTelas {
  filaAtualizada(fila?: Fila | 'agenda'): void;
  senhaChamada(chamada: object): void;
  configuracoesAlteradas(): void;
  redeAlterada(): void;
}

export interface ParTls {
  key: string | Buffer;
  cert: string | Buffer;
}
export interface ParPem {
  certificado: string;
  chave: string;
}
export interface EnderecosDoServidor {
  ips: string[];
  nomes: string[];
}
export interface AlertaDeIp {
  anterior: string;
  atual: string;
}

type Minutos = number | null;

/** Relatórios › período escolhido: só números, sem dados de pacientes. */
/** Relatórios: null = todos. */
export interface FiltrosDoRelatorio {
  fila: 'recepcao' | 'consultorio' | null;
  tipo_id: number | null;
  local_id: number | null;
  usuario_id: number | null;
  profissional_id: number | null;
}
export interface IndicadoresDoPeriodo {
  porStatus: { fila: string; status: string; total: number }[];
  espera: { fila: string; atendidas: number; espera_media_min: Minutos; espera_max_min: Minutos }[];
  atendimento: { fila: string; atendimento_medio_min: Minutos }[];
  agenda: { status: string; total: number }[];
}
export interface RelatorioDoPeriodo {
  de: string;
  ate: string;
  filtros: FiltrosDoRelatorio;
  /** a data de hoje no servidor, e as senhas aguardando hoje por fila (o resto do período: dias anteriores não encerrados) */
  hoje: string | null;
  aguardando_hoje: { fila: string; total: number }[];
  /** o dia da senha ou da consulta mais antiga até hoje (início de "Todo o histórico"); null sem dados ou sem "hoje" */
  primeiro_dia: string | null;
  /** o período anterior do mesmo tamanho, com os mesmos filtros (só na tela) */
  anterior: (IndicadoresDoPeriodo & { de: string; ate: string }) | null;
  porStatus: { fila: string; status: string; total: number }[];
  espera: { fila: string; atendidas: number; espera_media_min: Minutos; espera_max_min: Minutos }[];
  atendimento: { fila: string; atendimento_medio_min: Minutos }[];
  porUsuario: { nome: string; fila: string; chamadas: number }[];
  porHora: { hora: string; fila: string; emitidas: number }[];
  agenda: { status: string; total: number }[];
  porDia: { data: string; emitidas: number; finalizadas: number; ausentes: number; espera_media_min: Minutos; atendimento_medio_min: Minutos }[];
  porTipo: { tipo: string; letra: string; emitidas: number; chamadas: number; espera_media_min: Minutos; espera_max_min: Minutos; atendimento_medio_min: Minutos }[];
  porProfissional: { profissional: string; agendados: number; atendidos: number; faltas: number; cancelados: number; espera_media_min: Minutos }[];
  porConsultorio: { local: string; emitidas: number; chamadas: number; espera_media_min: Minutos; atendimento_medio_min: Minutos }[];
}

/** O que a thread de relatórios recebe (relatorios-em-segundo-plano.js → trabalho-de-relatorio.js). */
export type PedidoDeRelatorio =
  | { tipo: 'relatorio'; caminhoDoBanco: string; periodo: { de: string; ate: string }; filtros: FiltrosDoRelatorio;
      opcoes: { comparar?: boolean; hoje?: string } }
  | { tipo: 'csv'; caminhoDoBanco: string; periodo: { de: string; ate: string }; filtros: FiltrosDoRelatorio; arquivo: string };

/** Uma senha no CSV de dados (Relatórios › Exportar dados): sem o nome do paciente. */
export interface SenhaParaExportar {
  data: string;
  codigo: string;
  fila: string;
  tipo: string | null;
  preferencial: number;
  origem: string;
  consultorio: string | null;
  local_da_chamada: string | null;
  situacao: string;
  emitida_em: string;
  chamada_em: string | null;
  finalizada_em: string | null;
  espera_min: number | null;
  atendimento_min: number | null;
  vezes_chamada: number;
  atendente: string | null;
}

/** A versão mais recente publicada (GitHub Releases). */
export interface UltimaVersaoPublicada {
  /** sem o "v": 2.14.0 */
  versao: string;
  /** página da versão, com as notas */
  pagina: string;
  publicadaEm: string | null;
  /** notas da versão (Markdown) */
  novidades: string;
  arquivos: ArquivoDaVersao[];
}

/** Um instalador anexado à versão publicada. tamanho e sha256 vêm do GitHub, para conferir o download. */
export interface ArquivoDaVersao {
  nome: string;
  endereco: string;
  tamanho: number | null;
  /** SHA-256 em hexadecimal, quando o GitHub informa */
  sha256: string | null;
}

/**
 * "Atualizar agora" (edição AT): baixando → instalando (Windows) ou pronta (Linux: o painel mostra o comando).
 * comando: o que rodar como root no Linux.
 */
export interface SituacaoDaInstalacao {
  etapa: 'parada' | 'baixando' | 'instalando' | 'pronta' | 'erro';
  versao: string | null;
  erro: string | null;
  comando: string | null;
}

/** Térmica de rede do totem (Configurações › Impressoras do totem). */
export interface ImpressoraDoTotem {
  id: number;
  nome: string;
  /** IP ou nome na rede local */
  endereco: string;
  porta: number;
  /** papel de 58 ou 80 mm */
  largura: 58 | 80;
  padrao: number;
  /** a última impressão: ok, pouco_papel, sem_resposta ou erro */
  ultima_situacao: string | null;
  ultimo_erro: string | null;
  ultima_em: string | null;
  /** impressora num computador do totem: o programa de impressão dele (nulo = térmica de rede) */
  programa_id: string | null;
  /** o nome da impressora no computador do totem, como o sistema a chama */
  impressora_local: string | null;
  /** como o programa do computador imprime: automatico, driver, escpos, epl, zpl ou tspl (térmica de rede: automatico) */
  linguagem: string;
}
export type DadosDaImpressora = Pick<ImpressoraDoTotem, 'nome' | 'endereco' | 'porta' | 'largura' | 'programa_id' | 'impressora_local' | 'linguagem'> & { padrao: boolean };
/** Uma impressora instalada no computador do totem, como o programa de impressão informa. */
export interface ImpressoraDoComputador {
  nome: string;
  padrao: boolean;
  /** pronta, desligada, sem_papel, pouco_papel, com_erro */
  situacao: string;
}
/** O programa de impressão de um computador do totem, como o painel o vê (sem o segredo). */
export interface ProgramaDeImpressao {
  id: string;
  computador: string;
  /** windows, linux ou android (o app SSC Totem) */
  sistema: string;
  versao: string | null;
  impressoras: ImpressoraDoComputador[];
  aprovado: boolean;
  /** conectado agora: esperando senhas ou visto há pouco */
  conectado: boolean;
  visto_em: string;
  /** de onde se apresentou da última vez */
  ip: string | null;
  /** se apresentou pela porta HTTPS da clínica, com o certificado fixado (programa e app a partir da 2.42) */
  conexao_segura: boolean;
  /** só no tablet com conexão segura: o mesmo código aparece nas configurações do app (GET da lista) */
  codigo_de_verificacao?: string | null;
}
/** Uma senha a caminho do programa de impressão. */
export interface TrabalhoDeImpressao {
  id: string;
  impressora: string;
  senha: SenhaDesenhada;
  /** como imprimir (ver linguagens-de-impressao.js); ausente nos servidores antes da 2.33: automático */
  linguagem?: string;
}
/** O que o programa responde depois de imprimir (ou não). */
export interface ResultadoDoPrograma {
  ok: boolean;
  erro?: string | null;
  /** ok ou pouco_papel */
  situacao?: string;
}
/** O que o totem recebe junto com a senha quando o servidor imprime (null quando quem imprime é o navegador). */
export interface ResultadoDaImpressao {
  ok: boolean;
  erro: string | null;
}

/** Uma janela do atalho do modo quiosque: qual tela do SSC, o endereço dela e em que monitor do computador abre. */
export interface JanelaDoQuiosque {
  tela: 'totem' | 'tv';
  endereco: string;
  monitor: 'principal' | 'segunda';
}

/** Um trecho da senha desenhada: texto centralizado, o QR ou a linha tracejada de corte. */
/** O logo da senha impressa em pontos (1 = preto), desenhado pelo painel a 12 pontos por mm (pontos-do-logo.js). */
export interface PontosDoLogo {
  largura: number;
  altura: number;
  /** base64: linha a linha, 8 pontos por byte, o primeiro no bit mais alto */
  pontos: string;
}
export type BlocoDaSenha =
  | { tipo: 'texto'; texto: string; pt: number; negrito: boolean; antesMm: number; espacado?: boolean }
  | { tipo: 'qr'; modulos: string[]; ladoMm: number; antesMm: number }
  | { tipo: 'tracejado'; antesMm: number }
  | ({ tipo: 'imagem'; larguraMm: number; alturaMm: number; antesMm: number } & PontosDoLogo);
/** A senha que o programa de impressão do totem desenha pelo driver: papel, margem e os trechos de cima para baixo. */
export interface SenhaDesenhada {
  largura: 58 | 80;
  margemMm: number;
  blocos: BlocoDaSenha[];
}

/** AT: com atualização em um clique; MN: manual, nunca consulta versões novas. */
export type EdicaoDoSsc = 'AT' | 'MN';

/** O que o painel mostra sobre atualizações (só administrador). */
export interface SituacaoDaAtualizacao {
  atual: string;
  edicao: EdicaoDoSsc;
  /** a consulta está ligada (Configurações) e há para onde consultar */
  ligado: boolean;
  /** ISO 8601 da última consulta */
  verificadoEm: string | null;
  erro: string | null;
  /** versão escondida com "Agora não" */
  dispensada: string | null;
  disponivel: {
    versao: string; pagina: string; publicadaEm: string | null; novidades: string;
    /** o instalador do sistema deste servidor (Windows, Linux x64 ou arm64) */
    instalador: ArquivoDaVersao | null;
    /** o manifesto com o SHA-256 dos pacotes e a assinatura dele (desde a 2.40); sem eles, "Atualizar agora" recusa */
    manifesto: ArquivoDaVersao | null;
    assinatura: ArquivoDaVersao | null;
    /** os Termos de Licença de Uso da versão (desde a 2.53), conferidos pelo manifesto antes de aparecer no painel */
    termos: ArquivoDaVersao | null;
  } | null;
}

/** Os Termos da versão nova, para o aceite no "Atualizar agora" (GET /api/admin/atualizacao/termos). */
export interface TermosDaVersaoNova {
  /** a linha "Versão dos termos" (ex.: 1.3) */
  versao: string;
  /** o TERMOS-DE-LICENCA.md da versão nova, conferido com o manifesto assinado */
  texto: string;
  /** a última versão dos Termos aceita nesta instalação (termos-aceitos.txt); null: nenhum aceite registrado */
  aceitaAqui: string | null;
  /** os Termos mudaram desde o último aceite: o painel mostra o texto e pede o aceite */
  precisaAceitar: boolean;
}

/** O que o "Atualizar agora" baixa: o instalador e o manifesto assinado que o confere. */
export interface PacoteDaVersao {
  instalador: ArquivoDaVersao;
  manifesto: ArquivoDaVersao | null;
  assinatura: ArquivoDaVersao | null;
}

/** Um arquivo da pasta de backups, como o painel o mostra. */
export interface ItemDeBackup {
  nome: string;
  /** diário, feito pelo painel, guardado antes de uma restauração ou de uma atualização, ou enviado de outro computador */
  tipo: 'automatico' | 'manual' | 'seguranca' | 'atualizacao' | 'enviado';
  /** ISO 8601 */
  criadoEm: string;
  /** bytes */
  tamanho: number;
  /** "Nome (usuario)" de quem fez; null: o sistema (backup automático) */
  autor: string | null;
}
/** Na lista do painel: onde o arquivo está (no servidor, na cópia externa ou nos dois). */
export interface BackupNaLista extends ItemDeBackup {
  locais: ('servidor' | 'copia')[];
}

/** Rede principal do servidor, como o rede.ps1 a descreve. */
export interface DescricaoDaRede {
  nome: string;
  ip: string;
  gateway: string;
  /** recebe o IP do roteador (automático) */
  dhcp: boolean;
  /** VPN, WSL, máquina virtual: não se fixa por aqui */
  virtual: boolean;
  semFio: boolean;
}

export interface LeituraDaRede {
  rede: DescricaoDaRede | null;
  erro: string | null;
}

/** Código de saída do rede.ps1 (0 certo, 1 falhou, 2 não se aplica, 3 falhou e foi desfeito) e a mensagem dele. */
export interface ResultadoDoScriptDeRede {
  codigo: number;
  mensagem: string;
}

/** Quem lê e muda a rede: o rede.ps1 no Windows, ou a simulação dos testes. */
export interface ScriptDeRede {
  ler(): Promise<LeituraDaRede>;
  fixar(ipEsperado: string): Promise<ResultadoDoScriptDeRede>;
  voltarAoAutomatico(): Promise<ResultadoDoScriptDeRede>;
}

export interface OperacaoDeIp {
  acao: 'fixar' | 'automatico';
  situacao: 'andamento' | 'ok' | 'falhou' | 'nao_aplicavel' | 'desfeito';
  mensagem: string;
  /** ISO 8601 */
  inicio: string;
}

/** O que a seção Rede das Configurações mostra. */
export interface SituacaoDoIp {
  /** false fora do Windows instalado: a rede não é mudada pelo painel */
  suportado: boolean;
  rede: DescricaoDaRede | null;
  fixadoPeloSsc: boolean;
  podeFixar: boolean;
  operacao: OperacaoDeIp | null;
  erro: string | null;
  /** o IP que a TV e o totem usam, também quando a rede não é mudada pelo painel */
  ipDoServidor: string | null;
}

export interface Ambiente {
  pastaDeDados: string;
  pastaDeBackup: string;
  diasDeBackup: number;
  host: string;
  porta: number;
  portaHttps: number;
  httpsAutomatico: boolean;
  tlsProprio: ParTls | null;
  senhaInicial: string | null;
  portasDedicadas: { tela: string; porta: number }[];
  versao: string;
  /** sistema do servidor, como o Node informa (win32, linux...) */
  sistema: NodeJS.Platform;
  /** onde ficam os arquivos do SSC: os Termos, a documentação e os avisos de terceiros */
  pastaDoAplicativo: string;
  /** caminho do rede.ps1 (só no Windows instalado) */
  scriptDeRede: string | null;
  redeSimulada: boolean;
  /** Windows PowerShell 5.1 de 64 bits, que roda o rede.ps1 */
  powershell: string;
  /** onde consultar a última versão publicada; null = nunca consulta */
  edicao: EdicaoDoSsc;
  enderecoDeAtualizacao: string | null;
  /** começo do endereço de onde o "Atualizar agora" aceita baixar */
  origemDosInstaladores: string;
  /** testes: baixa e confere, mas não instala */
  atualizacaoSimulada: boolean;
  /** a chave pública (PEM) que confere a assinatura das versões; só os testes trocam (com SSC_URL_DE_ATUALIZACAO) */
  chaveDasVersoes: string;
  /** testes: os endereços que "Procurar na rede" tenta, no lugar da rede local do servidor */
  buscaDeImpressoras: { endereco: string; porta: number }[] | null;
}

declare global {
  namespace Express {
    interface Request {
      usuario: UsuarioDaSessao;
      token: string;
    }
  }
}

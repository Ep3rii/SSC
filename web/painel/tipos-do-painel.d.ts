export type Perfil = 'atendente' | 'gerente' | 'admin';
export type Fila = 'recepcao' | 'consultorio';

export interface UsuarioDoPainel {
  id: number;
  nome: string;
  usuario: string;
  perfil: Perfil;
  trocar_senha: boolean | number;
  ativo?: number;
}
export interface LocalDeAtendimento {
  id: number;
  nome: string;
  tipo: 'guiche' | 'consultorio';
  profissional: string | null;
  ativo: number;
}
export interface Profissional {
  id: number;
  nome: string;
  especialidade: string | null;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  ativo: number;
  /** dia da semana ("0" = domingo) → intervalos [início, fim]; null: o horário da clínica */
  horario?: Record<string, [string, string][]> | null;
}
export interface Senha {
  id: number;
  codigo: string;
  fila: Fila;
  prioridade: number;
  paciente: string | null;
  status: string;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  agendamento_id: number | null;
  local_id: number | null;
  local_nome: string | null;
  chamada_por_nome: string | null;
  criada_em: string;
  chamada_em: string | null;
  vezes_chamada: number;
  /** nome do tipo cadastrado (senhas da recepção desde a v2.7) */
  tipo_nome?: string | null;
  tipo_cor?: string | null;
}
/** Tipo de senha da recepção, cadastrado em Cadastros › Tipos de senha. */
export interface TipoDeSenha {
  id: number;
  nome: string;
  letra: string;
  descricao: string | null;
  preferencial: number | boolean;
  ativo?: number;
  ordem?: number;
  /** null = automática */
  cor?: string | null;
}
export interface Agendamento {
  id: number;
  paciente: string;
  telefone: string | null;
  documento: string | null;
  observacoes: string | null;
  profissional_id: number;
  profissional_nome: string | null;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  data: string;
  hora: string;
  status: string;
  senha_id: number | null;
  senha_codigo: string | null;
  senha_status: string | null;
  /** consultas recorrentes: o id da primeira da série */
  serie_id?: number | null;
}
/** Como o servidor envia (server/tipos.d.ts). */
export interface DiaSemAtendimento {
  id: number;
  data: string;
  descricao: string;
  todo_ano: number;
}
export interface DiaSemAtendimentoNoPeriodo {
  data: string;
  descricao: string;
}
export interface FeriadoSugerido {
  data: string;
  descricao: string;
  todo_ano: boolean;
  ja_cadastrado: boolean;
}
export interface BloqueioDeAgenda {
  id: number;
  profissional_id: number;
  profissional_nome: string | null;
  data_inicio: string;
  data_fim: string;
  hora_inicio: string | null;
  hora_fim: string | null;
  motivo: string;
}
export interface ConsultaEmConflito {
  id: number;
  paciente: string;
  data: string;
  hora: string;
  profissional_nome: string | null;
}
export interface DataDaSerie {
  data: string;
  hora: string;
  situacao: 'livre' | 'ocupada' | 'sem_atendimento' | 'bloqueada' | 'fora_do_horario';
  motivo: string | null;
}
export interface HorarioLiberado {
  profissional_id: number;
  profissional_nome: string | null;
  data: string;
  hora: string;
  interessados: number;
}
export interface PedidoDeEspera {
  id: number;
  paciente: string;
  telefone: string | null;
  profissional_id: number | null;
  profissional_nome: string | null;
  periodo: 'qualquer' | 'manha' | 'tarde';
  dias_semana: string | null;
  observacoes: string | null;
  situacao: 'aguardando' | 'encaixado' | 'desistiu';
  criado_em: string;
}
/** O que abre a janela de nova consulta já preenchida (encaixe da lista de espera). */
export interface ConsultaPreenchida {
  paciente?: string;
  telefone?: string | null;
  profissional_id?: number | null;
  data?: string;
  hora?: string;
  lista_de_espera_id?: number;
  documento?: string | null;
  observacoes?: string | null;
  /** série: voltar da prévia mantém a repetição escolhida */
  repetir?: string;
  vezes?: number;
}
export interface ConfiguracaoPublica {
  nome_clinica?: string;
  agenda_inicio?: string;
  agenda_fim?: string;
  agenda_intervalo?: number;
  inatividade_min?: number;
  /** HH:MM em que começa o dia de atendimento das senhas (clínicas 24 h) */
  inicio_do_dia?: string;
  primeiro_acesso?: boolean;
  /** endereço do logo da clínica, ou null para o logo do SSC */
  logo_da_clinica?: string | null;
  /** o logo de cada tela, já resolvido (o próprio ou o geral) */
  logos?: Record<string, string | null>;
  /** o nome de cada tela, já resolvido (o próprio ou o geral) */
  nomes?: Record<string, string>;
  tipos_de_senha?: TipoDeSenha[];
}
export interface FiltroDaAuditoria {
  de: string;
  ate: string;
  usuario: string;
  categoria: string;
  q: string;
  pagina: number;
}
export interface ResultadoDaIntegridade {
  integra: boolean;
  verificados: number;
  problema_id: number | null;
  motivo?: string;
}

/** Uma tela do menu lateral. */
export interface TelaDoPainel {
  id: string;
  nome: string;
  /** 1 = atendente, 2 = gerente, 3 = administrador */
  nivel: number;
  desenhar: () => void | Promise<void>;
  /** redesenha sozinha quando a fila ou a agenda mudam */
  aoVivo?: boolean;
}
export interface GrupoDoMenu {
  grupo: string;
  nivel?: number;
}

/** Ação disparada por um elemento com data-acao; recebe o data-* do elemento. */
/** Pode devolver uma promessa: enquanto ela não termina, novos cliques na mesma ação são ignorados (acoes-de-clique.js). */
export type AcaoDeClique = (dados: DOMStringMap, elemento: HTMLElement) => void | Promise<void>;
export type DadosDoFormulario = Record<string, string | boolean>;


/** Configurações › Rede (GET /api/admin/rede/ip). Mesmo formato de SituacaoDoIp em server/tipos.d.ts. */
export interface SituacaoDoIp {
  suportado: boolean;
  rede: { nome: string; ip: string; gateway: string; dhcp: boolean; virtual: boolean; semFio: boolean } | null;
  fixadoPeloSsc: boolean;
  podeFixar: boolean;
  operacao: { acao: 'fixar' | 'automatico'; situacao: 'andamento' | 'ok' | 'falhou' | 'nao_aplicavel' | 'desfeito'; mensagem: string; inicio: string } | null;
  erro: string | null;
  ipDoServidor: string | null;
}

/** Configurações › Backups (GET /api/admin/backups). Mesmo formato de ItemDeBackup em server/tipos.d.ts. */
export interface ItemDeBackup {
  nome: string;
  tipo: 'automatico' | 'manual' | 'seguranca' | 'atualizacao' | 'enviado';
  criadoEm: string;
  tamanho: number;
  /** "Nome (usuario)" de quem fez; null: o sistema */
  autor: string | null;
  /** onde o arquivo está: no servidor, na cópia externa ou nos dois */
  locais: ('servidor' | 'copia')[];
}

/** Configurações › Backups › Cópia fora do servidor. Mesmo formato de server/tipos.d.ts. */
export interface EspacoEmDisco {
  livre: number;
  total: number;
}
export interface AlertaDoBackup {
  tipo: 'copia_falhou' | 'copia_atrasada' | 'copia_sem_resposta' | 'disco_cheio_servidor' | 'disco_cheio_destino';
  mensagem: string;
}
export interface SituacaoDaCopiaDoBackup {
  destino: string;
  ultima_copia: string | null;
  erro: string | null;
  espaco: { servidor: EspacoEmDisco | null; destino: EspacoEmDisco | null };
  /** as cópias saem cifradas com a senha da cópia */
  cifrada: boolean;
  alertas: AlertaDoBackup[];
}

/** Cadastros › TVs (GET /api/tvs). Mesmo formato de TvCadastrada em server/tipos.d.ts. */
export interface TvCadastrada {
  id: number;
  nome: string;
  endereco: string;
  locais: number[] | null;
  som: 'padrao' | 'campainha' | 'mudo';
  mostrar_avisos: number;
  ativa: number;
  /** o desenho da tela: padrao, guiches ou serena */
  estilo: 'padrao' | 'guiches' | 'serena';
}

/** TVs › Avisos (GET /api/avisos-da-tv). Mesmo formato de AvisoDaTv em server/tipos.d.ts. */
export interface AvisoDaTv {
  id: number;
  tipo: 'texto' | 'imagem' | 'video';
  titulo: string | null;
  mensagem: string | null;
  imagem: string | null;
  /** vídeo em midia-da-tv, tocado sem som */
  video: string | null;
  /** segundos na tela; vídeo, o tempo dele */
  duracao: number;
  inicio: string | null;
  fim: string | null;
  tvs: number[] | null;
  /** dias da semana (0 = domingo); null = todos */
  dias: number[] | null;
  /** [início, fim] em HH:MM; null = o dia todo */
  horarios: [string, string][] | null;
  /** vezes por rodada (1 a 3) */
  frequencia: number;
  ativo: number;
  ordem: number;
}

/** Configurações › Perfis de aparência. Mesmo formato de ResumoDoPerfilDeAparencia em server/tipos.d.ts. */
export interface ResumoDoPerfilDeAparencia {
  id: number;
  nome: string;
  atualizado_em: string;
  nome_clinica: string;
  cores: string[];
  modos: { tv: string, totem: string };
  logo: string | null;
}

/** GET /api/admin/aparencia/perfis. Mesmo formato de SituacaoDosPerfisDeAparencia em server/tipos.d.ts. */
export interface SituacaoDosPerfisDeAparencia {
  perfis: ResumoDoPerfilDeAparencia[];
  ativo: number | null;
  alterado: boolean;
}

type MinutosDoRelatorio = number | null;
/** Relatórios (GET /api/relatorios?de=&ate=). Mesmo formato de RelatorioDoPeriodo em server/tipos.d.ts. */
export interface IndicadoresDoPeriodo {
  porStatus: { fila: string; status: string; total: number }[];
  espera: { fila: string; atendidas: number; espera_media_min: MinutosDoRelatorio; espera_max_min: MinutosDoRelatorio }[];
  atendimento: { fila: string; atendimento_medio_min: MinutosDoRelatorio }[];
  agenda: { status: string; total: number }[];
}
export interface RelatorioDoPeriodo {
  de: string;
  ate: string;
  /** o período anterior do mesmo tamanho, com os mesmos filtros */
  anterior: (IndicadoresDoPeriodo & { de: string; ate: string }) | null;
  /** hoje no servidor e as senhas aguardando hoje, por fila */
  hoje: string | null;
  aguardando_hoje: { fila: string; total: number }[];
  /** o dia da senha ou consulta mais antiga até hoje: o início de "Todo o histórico" */
  primeiro_dia: string | null;
  porStatus: { fila: string; status: string; total: number }[];
  espera: { fila: string; atendidas: number; espera_media_min: MinutosDoRelatorio; espera_max_min: MinutosDoRelatorio }[];
  atendimento: { fila: string; atendimento_medio_min: MinutosDoRelatorio }[];
  porUsuario: { nome: string; fila: string; chamadas: number }[];
  porHora: { hora: string; fila: string; emitidas: number }[];
  agenda: { status: string; total: number }[];
  porDia: { data: string; emitidas: number; finalizadas: number; ausentes: number; espera_media_min: MinutosDoRelatorio; atendimento_medio_min: MinutosDoRelatorio }[];
  porTipo: { tipo: string; letra: string; emitidas: number; chamadas: number; espera_media_min: MinutosDoRelatorio; espera_max_min: MinutosDoRelatorio;
    atendimento_medio_min: MinutosDoRelatorio }[];
  porProfissional: { profissional: string; agendados: number; atendidos: number; faltas: number; cancelados: number; espera_media_min: MinutosDoRelatorio }[];
  porConsultorio: { local: string; emitidas: number; chamadas: number; espera_media_min: MinutosDoRelatorio; atendimento_medio_min: MinutosDoRelatorio }[];
}

/** Aviso de versão nova (GET /api/admin/atualizacao). Mesmo formato de SituacaoDaAtualizacao em server/tipos.d.ts. */
export interface SituacaoDaAtualizacao {
  atual: string;
  /** AT: atualiza pelo painel; MN: manual, nunca procura versões novas */
  edicao: 'AT' | 'MN';
  ligado: boolean;
  verificadoEm: string | null;
  erro: string | null;
  dispensada: string | null;
  disponivel: {
    versao: string; pagina: string; publicadaEm: string | null; novidades: string;
    instalador: { nome: string; endereco: string; tamanho: number | null; sha256: string | null } | null;
    /** os Termos de Licença de Uso da versão, publicados à parte (desde a 2.53) */
    termos?: { nome: string } | null;
  } | null;
  /** "Atualizar agora": baixando, instalando (Windows), pronta (Linux, com o comando) ou erro */
  instalacao?: { etapa: 'parada' | 'baixando' | 'instalando' | 'pronta' | 'erro'; versao: string | null; erro: string | null; comando: string | null };
}

/** Os Termos da versão nova (GET /api/admin/atualizacao/termos). Mesmo formato de TermosDaVersaoNova em server/tipos.d.ts. */
export interface TermosDaVersaoNova {
  /** null: versão publicada sem os Termos à parte */
  versao: string | null;
  texto: string | null;
  aceitaAqui: string | null;
  precisaAceitar: boolean;
}

/** Configurações › Impressoras do totem (GET /api/admin/impressoras). Mesmo formato de ImpressoraDoTotem em server/tipos.d.ts. */
export interface ImpressoraDoTotem {
  id: number;
  nome: string;
  endereco: string;
  porta: number;
  largura: 58 | 80;
  padrao: number;
  ultima_situacao: string | null;
  ultimo_erro: string | null;
  ultima_em: string | null;
  /** impressora num computador do totem (nulo = térmica de rede) */
  programa_id: string | null;
  impressora_local: string | null;
  /** como o programa do computador imprime: automatico, driver, escpos, epl, zpl ou tspl */
  linguagem: string;
}

/** Uma impressora instalada no computador do totem. Mesmo formato de server/tipos.d.ts. */
export interface ImpressoraDoComputador {
  nome: string;
  padrao: boolean;
  /** pronta, desligada, sem_papel, pouco_papel, com_erro */
  situacao: string;
}

/** Computador do totem com o programa de impressão (GET /api/admin/programas-de-impressao). */
export interface ProgramaDeImpressao {
  id: string;
  computador: string;
  sistema: string;
  versao: string | null;
  impressoras: ImpressoraDoComputador[];
  aprovado: boolean;
  conectado: boolean;
  visto_em: string;
  /** de onde se apresentou da última vez */
  ip: string | null;
  /** se apresentou pela porta HTTPS da clínica, com o certificado fixado (programa e app a partir da 2.42) */
  conexao_segura: boolean;
  /** só no tablet com conexão segura: o mesmo código aparece nas configurações do app (GET da lista) */
  codigo_de_verificacao?: string | null;
}

/** "Procurar na rede" (POST /api/admin/impressoras/procurar). */
export interface ImpressoraEncontrada {
  endereco: string;
  porta: number;
  modelo: string | null;
  cadastrada: boolean;
}

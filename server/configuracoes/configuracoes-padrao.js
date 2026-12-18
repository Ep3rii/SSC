/** @import { Configuracoes } from '../tipos' */

const FORMATOS_DO_NOME_NA_TV = ['abreviado', 'completo', 'oculto', 'campainha'];
/** Velocidade da fala na TV (1 = a do sistema); 0,9 era a fixa até a v2.22. */
const VELOCIDADES_DA_VOZ = ['0.75', '0.9', '1', '1.15', '1.3'];
/** Tempo mínimo da chamada em destaque na TV; 6 era o fixo até a v2.36. */
const DURACOES_DO_DESTAQUE_S = ['4', '6', '8', '10', '15', '20'];
const INTERVALOS_DA_AGENDA_MIN = [10, 15, 20, 30, 40, 45, 60];
const INATIVIDADES_MIN = [5, 10, 15, 30, 60];
/** De meia-noite ao meio-dia, de hora em hora: depois disso o "dia" já seria a tarde. */
const INICIOS_DO_DIA = Array.from({ length: 13 }, (_, hora) => `${String(hora).padStart(2, '0')}:00`);
/** LGPD: prazo até anonimizar pacientes; 0 = nunca. */
const RETENCOES_DIAS = [0, 90, 180, 365, 730, 1825];

/** @type {Configuracoes} */
const CONFIGURACOES_PADRAO = {
  // neutro: o SSC já aparece na marca discreta; a clínica põe o próprio nome na instalação ou nas configurações
  nome_clinica: 'Clínica',
  // nome próprio de cada tela; vazio = usa o nome_clinica (o mesmo esquema dos logos por tela)
  nome_painel: '',
  nome_tv: '',
  nome_totem: '',
  nome_inicio: '',
  nome_impressao: '',
  // página do celular (/fila), aberta pelo QR da senha
  nome_celular: '',
  // telas que não mostram nome nenhum ("Sem nome"), separadas por vírgula: ex. "tv,impressao"
  nomes_ocultos: '',
  tv_nome_formato: 'abreviado',
  tv_voz: '1',
  tv_voz_velocidade: '0.9',
  // segundos mínimos da chamada em destaque (a voz pode estender)
  tv_destaque_segundos: '6',
  // segundos sem chamada antes de os avisos voltarem à TV
  tv_intervalo_avisos: '20',
  // nome da voz do sistema (ex.: "Microsoft Maria"); vazio ou ausente na TV = a automática
  tv_voz_nome: '',
  totem_mensagem: 'Toque na opção desejada para retirar sua senha',
  totem_impressao: '1',
  // navegador: a janela de impressão do totem (ou o modo quiosque); rede: o servidor imprime na térmica de rede
  totem_modo_impressao: 'navegador',
  // largura do papel da senha impressa pelo navegador (58 ou 80 mm): o driver da impressora não informa ao navegador
  totem_papel: '80',
  // QR na senha do totem para acompanhar a fila pelo celular: desligado, porque a rede de visitantes costuma isolar os celulares
  totem_qr: '0',
  endereco_celular: '',
  wifi_paciente: '',
  agenda_inicio: '07:00',
  agenda_fim: '18:00',
  agenda_intervalo: '30',
  retencao_dias: '365',
  inatividade_min: '15',
  // o dia de atendimento das senhas começa nesta hora: clínicas 24 h escolhem, por exemplo, 06:00 (dia-de-atendimento.js)
  inicio_do_dia: '00:00',
  // modo da TV e do totem: 'claro' ou 'escuro' (no painel, cada pessoa escolhe no próprio computador)
  tv_tema: 'claro',
  totem_tema: 'claro',
  paleta: 'ssc',
  cor_principal: '',
  cor_destaque: '',
  cor_terciaria: '',
  // consulta à última versão publicada (GitHub), uma vez a cada 12 horas; '0' desliga
  verificar_atualizacoes: '1',
  // mantidas pelo próprio SSC; nunca vindas do formulário de configurações
  atualizacao_dispensada: '',
  logo_versao: '',
  // logos próprios de cada tela: { tv: { versao, formato }, ... } (LogoDaClinica)
  logos_das_telas: '{}',
  logo_formato: '',
  // id do perfil de aparência aplicado ou salvo por último; vazio = nenhum (PerfisDeAparencia)
  perfil_ativo: '',
};

module.exports = {
  CONFIGURACOES_PADRAO, FORMATOS_DO_NOME_NA_TV, VELOCIDADES_DA_VOZ, DURACOES_DO_DESTAQUE_S, INTERVALOS_DA_AGENDA_MIN, INATIVIDADES_MIN, INICIOS_DO_DIA,
  RETENCOES_DIAS,
};

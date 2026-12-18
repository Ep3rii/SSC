/** @import { CorpoDaRequisicao } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirHoraMinuto, exigirOpcao, textoOuNulo } = require('../comum/campos-da-requisicao');
const { PALETAS_ACEITAS } = require('../aparencia/paletas-prontas');
const { FORMATO_HEX } = require('../aparencia/cores-acessiveis');
const {
  DURACOES_DO_DESTAQUE_S, FORMATOS_DO_NOME_NA_TV, INICIOS_DO_DIA, INTERVALOS_DA_AGENDA_MIN, INATIVIDADES_MIN, RETENCOES_DIAS, VELOCIDADES_DA_VOZ,
} = require('./configuracoes-padrao');

/** Telas que podem ter nome próprio ou ficar sem nome (as mesmas dos logos por tela). */
const TELAS_COM_NOME = ['painel', 'tv', 'totem', 'inicio', 'impressao', 'celular'];

/** @type {{ chave: string, opcoes: (string | number)[], nome: string }[]} */
const CAMPOS_COM_OPCOES = [
  { chave: 'agenda_intervalo', opcoes: INTERVALOS_DA_AGENDA_MIN, nome: 'Intervalo da agenda' },
  { chave: 'retencao_dias', opcoes: RETENCOES_DIAS, nome: 'Prazo de retenção' },
  { chave: 'inatividade_min', opcoes: INATIVIDADES_MIN, nome: 'Tempo de inatividade' },
  { chave: 'inicio_do_dia', opcoes: INICIOS_DO_DIA, nome: 'Início do dia de atendimento' },
  { chave: 'tv_nome_formato', opcoes: FORMATOS_DO_NOME_NA_TV, nome: 'Formato do nome na TV' },
  { chave: 'tv_voz_velocidade', opcoes: VELOCIDADES_DA_VOZ, nome: 'Velocidade da voz da TV' },
  { chave: 'tv_destaque_segundos', opcoes: DURACOES_DO_DESTAQUE_S, nome: 'Tempo da chamada em destaque' },
  { chave: 'paleta', opcoes: PALETAS_ACEITAS, nome: 'Paleta de cores' },
  { chave: 'verificar_atualizacoes', opcoes: ['0', '1'], nome: 'Verificar novas versões' },
  { chave: 'tv_tema', opcoes: ['claro', 'escuro'], nome: 'Modo da TV' },
  { chave: 'totem_tema', opcoes: ['claro', 'escuro'], nome: 'Modo do totem' },
  { chave: 'totem_qr', opcoes: ['0', '1'], nome: 'QR para acompanhar pelo celular' },
  { chave: 'totem_modo_impressao', opcoes: ['navegador', 'rede'], nome: 'Quem imprime a senha do totem' },
  { chave: 'totem_papel', opcoes: ['58', '80'], nome: 'Largura do papel do totem' },
];
const CAMPOS_DE_COR = [
  { chave: 'cor_principal', nome: 'Cor primária' }, { chave: 'cor_destaque', nome: 'Cor secundária' }, { chave: 'cor_terciaria', nome: 'Cor terciária' },
];
/** Só o envio do logo, os perfis de aparência e o "Agora não" do aviso de versão mudam estas chaves. */
const CHAVES_INTERNAS = [
  'logo_versao', 'logo_formato', 'logos_das_telas', 'atualizacao_dispensada', 'perfil_ativo',
  // o gerente muda na tela dos avisos (TVs), que confere o valor
  'tv_intervalo_avisos',
  // a cópia do backup tem rota própria, que confere a pasta antes de gravar
  'backup_destino', 'backup_destino_em', 'backup_copia_em', 'backup_copia_erro',
];

/** As cores vão para uma folha de estilo: só #RRGGBB, nada que possa virar CSS. @param {CorpoDaRequisicao} corpo @returns {void} */
function validarCores(corpo) {
  for (const { chave, nome } of CAMPOS_DE_COR) {
    const valor = corpo[chave];
    if (valor === undefined || valor === '' || FORMATO_HEX.test(String(valor))) continue;
    throw new ErroHttp(400, `${nome} inválida: recebido "${String(valor).slice(0, 30)}", esperado o formato #RRGGBB.`);
  }
}
const CAMPOS_DE_TEXTO = [
  { chave: 'nome_clinica', tamanhoMaximo: 80 }, { chave: 'totem_mensagem', tamanhoMaximo: 120 }, { chave: 'wifi_paciente', tamanhoMaximo: 40 }, { chave: 'tv_voz_nome', tamanhoMaximo: 100 },
  ...TELAS_COM_NOME.map((tela) => ({ chave: `nome_${tela}`, tamanhoMaximo: 80 })),
];

/** @param {CorpoDaRequisicao} corpo @returns {void} */
function validarNomesOcultos({ nomes_ocultos: ocultos }) {
  if (ocultos === undefined || ocultos === '') return;
  const desconhecidas = String(ocultos).split(',').filter((tela) => !TELAS_COM_NOME.includes(tela));
  if (!desconhecidas.length) return;
  throw new ErroHttp(400, `Telas sem nome inválidas: recebido "${desconhecidas.join(',').slice(0, 30)}", esperado ${TELAS_COM_NOME.join(', ')}.`);
}

/** Vai num link impresso e no QR: só http(s), sem espaços nem aspas. */
const ENDERECO_PARA_O_CELULAR = /^https?:\/\/[^\s"'<>]{1,120}$/;

/** @param {CorpoDaRequisicao} corpo @returns {void} */
function validarEnderecoParaOCelular({ endereco_celular: endereco }) {
  if (endereco === undefined || endereco === '' || ENDERECO_PARA_O_CELULAR.test(String(endereco))) return;
  throw new ErroHttp(400, `Endereço para o celular inválido: recebido "${String(endereco).slice(0, 40)}", esperado http://IP:PORTA (ex.: http://192.168.0.10:3000).`);
}

/** @param {CorpoDaRequisicao} corpo @returns {void} */
function validarHorarioDaAgenda({ agenda_inicio: inicio, agenda_fim: fim }) {
  if (inicio === undefined && fim === undefined) return;
  if (exigirHoraMinuto(inicio) < exigirHoraMinuto(fim)) return;
  throw new ErroHttp(400, `Horário da agenda inválido: o início (${inicio}) deve ser antes do fim (${fim}).`);
}

/** @param {CorpoDaRequisicao} corpo @returns {CorpoDaRequisicao} valores prontos para salvar */
function validarConfiguracoes(corpo) {
  validarHorarioDaAgenda(corpo);
  validarCores(corpo);
  validarNomesOcultos(corpo);
  validarEnderecoParaOCelular(corpo);
  const comOpcoes = CAMPOS_COM_OPCOES.filter(({ chave }) => corpo[chave] !== undefined);
  for (const { chave, opcoes, nome } of comOpcoes) exigirOpcao(corpo[chave], opcoes, nome);
  const textos = CAMPOS_DE_TEXTO.filter(({ chave }) => corpo[chave] !== undefined)
    .map(({ chave, tamanhoMaximo }) => [chave, textoOuNulo(corpo[chave], tamanhoMaximo) ?? '']);
  const semInternas = Object.fromEntries(Object.entries(corpo).filter(([chave]) => !CHAVES_INTERNAS.includes(chave)));
  return { ...semInternas, ...Object.fromEntries(textos) };
}

module.exports = { validarConfiguracoes };

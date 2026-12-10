/** @import { ConfiguracaoPublica, FiltroDaAuditoria, LocalDeAtendimento, Perfil } from '../tipos-do-painel' */
/** @import { Profissional, ResultadoDaIntegridade, TipoDeSenha, UsuarioDoPainel } from '../tipos-do-painel' */
import { dataIsoLocal } from '../../shared/formatos-de-data.js';

/** @type {Record<Perfil, number>} */
export const NIVEL_DO_PERFIL = { atendente: 1, gerente: 2, admin: 3 };
/** @type {Record<Perfil, string>} */
export const ROTULO_DO_PERFIL = { admin: 'Administrador', gerente: 'Gerente', atendente: 'Atendente' };

/** Compartilhado entre as telas; o local e a tela abertos ficam salvos neste computador. */
export const estadoDoPainel = {
  /** @type {UsuarioDoPainel | null} */
  usuario: null,
  /** @type {ConfiguracaoPublica} */
  configuracao: {},
  /** @type {LocalDeAtendimento[]} */
  locais: [],
  /** @type {Profissional[]} */
  profissionais: [],
  /** @type {TipoDeSenha[]} */
  tiposDeSenha: [],
  // atalhos do app instalado abrem uma tela direto (/painel/?aba=agenda)
  telaAtual: new URLSearchParams(location.search).get('aba') || localStorage.getItem('ssc_aba') || 'atendimento',
  /** @type {number | null} */
  localId: Number(localStorage.getItem('ssc_local')) || null,
  conectado: true,
  dataDaAgenda: dataIsoLocal(),
  profissionalFiltrado: '',
  dataDasSenhas: dataIsoLocal(),
  filaFiltrada: '',
  buscaDasSenhas: '',
  // Relatórios: começa no dia de hoje; os atalhos e os campos De/Até mudam o período
  periodoDoRelatorio: { de: dataIsoLocal(), ate: dataIsoLocal() },
  /** Relatórios: vazio = todos. Os ids ficam como texto, como vêm dos seletores. */
  filtrosDoRelatorio: { fila: '', tipo_id: '', local_id: '', usuario_id: '', profissional_id: '' },
  /** @type {FiltroDaAuditoria | null} */
  filtroDaAuditoria: null,
  /** @type {ResultadoDaIntegridade | null} */
  integridadeDaAuditoria: null,
};

/** @param {Perfil} perfilMinimo @returns {boolean} */
export function usuarioTemPerfil(perfilMinimo) {
  const perfil = estadoDoPainel.usuario?.perfil;
  return Boolean(perfil) && NIVEL_DO_PERFIL[/** @type {Perfil} */ (perfil)] >= NIVEL_DO_PERFIL[perfilMinimo];
}

/** @param {number} [nivel] @returns {Perfil} */
export function perfilDoNivel(nivel = 1) {
  const perfis = /** @type {Perfil[]} */ (Object.keys(NIVEL_DO_PERFIL));
  return perfis.find((perfil) => NIVEL_DO_PERFIL[perfil] === nivel) ?? 'atendente';
}

/** @returns {LocalDeAtendimento | null} guichê ou consultório escolhido neste computador */
export function localDesteComputador() {
  return estadoDoPainel.locais.find(({ id, ativo }) => id === estadoDoPainel.localId && ativo) ?? null;
}

/** @param {number} localId @returns {string} nomes dos profissionais do consultório */
export function profissionaisDoConsultorio(localId) {
  return estadoDoPainel.profissionais.filter(({ ativo, consultorio_id: consultorio }) => ativo && consultorio === localId).map(({ nome }) => nome).join(', ');
}

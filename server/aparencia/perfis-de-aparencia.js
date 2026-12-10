/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { AcervoDeLogos } from './acervo-de-logos' */
/** @import { LogoDaClinica } from './logo-da-clinica' */
/** @import { RepositorioDePerfisDeAparencia } from './repositorio-de-perfis-de-aparencia' */
/** @import { FotografiaDaAparencia, Logger, PerfilDeAparencia, Relogio, ResumoDoPerfilDeAparencia, SituacaoDosPerfisDeAparencia } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { textoOuNulo } = require('../comum/campos-da-requisicao');
const { validarConfiguracoes } = require('../configuracoes/validar-configuracoes');
const { nomeNoAcervo } = require('./acervo-de-logos');
const { TELAS_COM_LOGO } = require('./logo-da-clinica');
const { coresEscolhidas } = require('./tema-da-clinica');

/** O que um perfil guarda além dos logos. Os modos da TV e do totem entram: um perfil "Noite" pode trazer o escuro. */
const CHAVES_DA_APARENCIA = [
  'nome_clinica', 'nome_painel', 'nome_tv', 'nome_totem', 'nome_inicio', 'nome_impressao', 'nome_celular', 'nomes_ocultos',
  'paleta', 'cor_principal', 'cor_destaque', 'cor_terciaria', 'tv_tema', 'totem_tema',
];
const TAMANHO_MAXIMO_DO_NOME = 40;
/** Mais que isso vira uma lista difícil de usar com um clique. */
const MAXIMO_DE_PERFIS = 20;

/** @param {unknown} pedido @returns {string} */
function exigirNomeDoPerfil(pedido) {
  const bruto = String(pedido ?? '').trim();
  if (bruto.length > TAMANHO_MAXIMO_DO_NOME) {
    throw new ErroHttp(400, `Nome do perfil longo demais: ${bruto.length} caracteres, máximo ${TAMANHO_MAXIMO_DO_NOME}.`);
  }
  const nome = textoOuNulo(bruto, TAMANHO_MAXIMO_DO_NOME);
  if (!nome) throw new ErroHttp(400, 'Dê um nome ao perfil de aparência (ex.: "Dia a dia" ou "Campanha de vacinação").');
  return nome;
}

/**
 * Perfis de aparência: conjuntos salvos de nome da clínica (geral e por tela), cores, modos da TV e do totem
 * e logos, trocados com um clique. Um ativo por vez: o último aplicado ou salvo (configuração perfil_ativo).
 */
class PerfisDeAparencia {
  /**
   * @param {{ configuracoes: RepositorioDeConfiguracoes, logoDaClinica: LogoDaClinica, acervo: AcervoDeLogos,
   *   repositorio: RepositorioDePerfisDeAparencia, relogio: Relogio, logger: Logger }} dependencias
   */
  constructor({ configuracoes, logoDaClinica, acervo, repositorio, relogio, logger }) {
    this.configuracoes = configuracoes;
    this.logoDaClinica = logoDaClinica;
    this.acervo = acervo;
    this.repositorio = repositorio;
    this.relogio = relogio;
    this.logger = logger;
  }

  /** @returns {FotografiaDaAparencia} sempre na mesma ordem: comparar duas é comparar o JSON */
  fotografar() {
    const salvas = /** @type {Record<string, string>} */ (/** @type {unknown} */ (this.configuracoes.ler()));
    const valores = Object.fromEntries(CHAVES_DA_APARENCIA.map((chave) => [chave, String(salvas[chave] ?? '')]));
    return { valores, logos: this.logoDaClinica.fotografia() };
  }

  /** A fotografia de agora, com uma cópia de cada logo no acervo. @returns {FotografiaDaAparencia} */
  fotografarGuardandoLogos() {
    const fotografia = this.fotografar();
    for (const [tela, dados] of Object.entries(fotografia.logos)) this.acervo.guardar(this.logoDaClinica.arquivoDa(tela), dados);
    return fotografia;
  }

  /** @param {number} id @returns {void} */
  marcarAtivo(id) {
    this.configuracoes.salvarValor('perfil_ativo', String(id));
  }

  /** @param {unknown} nomePedido @returns {PerfilDeAparencia} */
  salvarAtualComo(nomePedido) {
    const nome = exigirNomeDoPerfil(nomePedido);
    this.repositorio.exigirNomeLivre(nome, null);
    if (this.repositorio.contar() >= MAXIMO_DE_PERFIS) {
      throw new ErroHttp(400, `Limite de ${MAXIMO_DE_PERFIS} perfis de aparência: exclua um que não use mais.`);
    }
    const id = this.repositorio.criar(nome, this.fotografarGuardandoLogos(), this.relogio().toISOString());
    this.marcarAtivo(id);
    return this.repositorio.exigirPorId(id);
  }

  /** Regrava o perfil com a aparência de agora. @param {number | null} id @returns {PerfilDeAparencia} */
  atualizar(id) {
    const perfil = this.repositorio.exigirPorId(id);
    this.repositorio.regravar(perfil.id, this.fotografarGuardandoLogos(), this.relogio().toISOString());
    this.marcarAtivo(perfil.id);
    this.descartarLogosSemUso();
    return perfil;
  }

  /** @param {number | null} id @param {unknown} nomePedido @returns {{ antes: string, depois: string }} */
  renomear(id, nomePedido) {
    const perfil = this.repositorio.exigirPorId(id);
    const nome = exigirNomeDoPerfil(nomePedido);
    this.repositorio.exigirNomeLivre(nome, perfil.id);
    this.repositorio.renomear(perfil.id, nome);
    return { antes: perfil.nome, depois: nome };
  }

  /** Troca nome, cores, modos e logos pelos do perfil. @param {number | null} id @returns {PerfilDeAparencia} */
  aplicar(id) {
    const perfil = this.repositorio.exigirPorId(id);
    // passa pela mesma validação do formulário: só #RRGGBB chega à folha de estilo, mesmo vindo de um banco restaurado
    this.configuracoes.salvar(validarConfiguracoes(perfil.aparencia.valores));
    for (const tela of ['geral', ...TELAS_COM_LOGO]) this.aplicarLogo(tela, perfil);
    this.marcarAtivo(perfil.id);
    return perfil;
  }

  /** @param {string} tela @param {PerfilDeAparencia} perfil @returns {void} */
  aplicarLogo(tela, perfil) {
    const dados = perfil.aparencia.logos[tela];
    const copia = dados ? this.acervo.arquivoDe(dados) : null;
    if (dados && copia) {
      this.logoDaClinica.instalarCopia(tela, copia, dados);
      return;
    }
    // sem a cópia (banco restaurado de um backup mais antigo que o acervo), a tela fica com o logo geral ou o do SSC
    if (dados) this.logger.info('perfil_de_aparencia_sem_logo', { perfil: perfil.id, tela });
    this.logoDaClinica.remover(tela);
  }

  /** O perfil ativo excluído deixa a aparência como está, sem perfil ativo. @param {number | null} id @returns {PerfilDeAparencia} */
  excluir(id) {
    const perfil = this.repositorio.exigirPorId(id);
    this.repositorio.excluir(perfil.id);
    if (this.idAtivo() === perfil.id) this.configuracoes.salvarValor('perfil_ativo', '');
    this.descartarLogosSemUso();
    return perfil;
  }

  /** @returns {void} */
  descartarLogosSemUso() {
    this.acervo.descartarForaDe(this.repositorio.listar().flatMap(({ aparencia }) => Object.values(aparencia.logos)));
  }

  /** @returns {number | null} */
  idAtivo() {
    const salvo = Number(this.configuracoes.lerValor('perfil_ativo') || NaN);
    return Number.isInteger(salvo) ? salvo : null;
  }

  /** @returns {SituacaoDosPerfisDeAparencia} */
  situacao() {
    const perfis = this.repositorio.listar();
    const ativo = perfis.find(({ id }) => id === this.idAtivo()) ?? null;
    const alterado = Boolean(ativo) && JSON.stringify(this.fotografar()) !== JSON.stringify(ativo?.aparencia);
    return { perfis: perfis.map(resumoDoPerfil), ativo: ativo?.id ?? null, alterado };
  }
}

/** @param {PerfilDeAparencia} perfil @returns {ResumoDoPerfilDeAparencia} */
function resumoDoPerfil({ id, nome, aparencia: { valores, logos }, atualizado_em: atualizadoEm }) {
  const { principal, destaque, terciaria } = coresEscolhidas({
    paleta: valores.paleta, cor_principal: valores.cor_principal, cor_destaque: valores.cor_destaque, cor_terciaria: valores.cor_terciaria,
  });
  return {
    id, nome, atualizado_em: atualizadoEm, nome_clinica: valores.nome_clinica, cores: [principal, destaque, terciaria],
    modos: { tv: valores.tv_tema, totem: valores.totem_tema }, logo: logos.geral ? `/marca/perfis/${nomeNoAcervo(logos.geral)}` : null,
  };
}

module.exports = { PerfisDeAparencia };

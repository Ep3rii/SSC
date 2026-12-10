// Página inicial: aplica a marca da clínica (logo, nome e cores) sobre a escolha da tela do equipamento e lista
// as TVs cadastradas, cada uma com o seu endereço.
import { chamarApi } from '../shared/cliente-da-api.js';
import { escaparHtml } from '../shared/escapar-html.js';
import { registrarErroNoConsole } from '../shared/erros-no-console.js';
import { aplicarMarcaDaClinica } from '../shared/marca-da-clinica.js';

/** @returns {Promise<void>} */
async function mostrarMarcaDaClinica() {
  try {
    /** @type {{ nome_clinica: string, logo_da_clinica: string | null, nomes?: Record<string, string> }} */
    const publica = await chamarApi('/config');
    aplicarMarcaDaClinica(publica, { tela: 'inicio' });
    const nome = publica.nomes?.inicio ?? publica.nome_clinica;
    /** @type {HTMLElement} */ (document.getElementById('nome-clinica')).textContent = nome;
    document.title = `${nome || publica.nome_clinica} - SSC`;
  } catch (erro) {
    // sem a configuração, a página continua útil com a marca do SSC
    registrarErroNoConsole('inicio_configuracao_falhou', erro);
  }
}

/** @param {{ nome: string, endereco: string, locais: string[] | null }} tv @returns {string} */
const linkDaTv = ({ nome, endereco, locais }) => `
        <li><a href="/tv/?tela=${encodeURIComponent(endereco)}">
          <strong>${escaparHtml(nome)}</strong><span>${escaparHtml(locais ? locais.join(', ') : 'Todos os guichês e consultórios')}</span>
        </a></li>`;

/** Sem TVs cadastradas, fica só o cartão "TV de chamadas", que já abre a TV com todas as chamadas. @returns {Promise<void>} */
async function mostrarTvsCadastradas() {
  try {
    /** @type {{ nome: string, endereco: string, locais: string[] | null }[]} */
    const tvs = await chamarApi('/tvs/publicas');
    if (!tvs.length) return;
    const secao = /** @type {HTMLElement} */ (document.getElementById('tvs-cadastradas'));
    /** @type {HTMLElement} */ (secao.querySelector('.lista-das-tvs')).innerHTML = tvs.map(linkDaTv).join('');
    secao.classList.remove('oculto');
  } catch (erro) {
    registrarErroNoConsole('inicio_tvs_falharam', erro);
  }
}

mostrarMarcaDaClinica();
mostrarTvsCadastradas();

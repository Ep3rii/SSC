// Página inicial: aplica a marca da clínica (logo, nome e cores) sobre a escolha da tela do equipamento.
import { chamarApi } from '../shared/cliente-da-api.js';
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

mostrarMarcaDaClinica();

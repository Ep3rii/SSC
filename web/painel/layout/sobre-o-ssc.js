// "Sobre o SSC", no menu do usuário: versão, titular, licença e os documentos (Termos, Privacidade, terceiros).
// Os documentos abrem numa aba nova, em páginas públicas do servidor (server/sobre/rotas-do-sobre.js).
import { chamarApi } from '../../shared/cliente-da-api.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { abrirJanela } from '../nucleo/janela-modal.js';

const DOCUMENTOS = [
  ['Termos de Licença de Uso', '/sobre/termos'],
  ['Privacidade (LGPD)', '/sobre/privacidade'],
  ['Componentes de terceiros', '/sobre/terceiros'],
];

const NOME_DA_EDICAO = { AT: 'com atualização pelo painel', MN: 'manual, sem procurar versões novas' };

/** @param {{ versao: string, edicao: 'AT' | 'MN', sistema: string, titular: string }} sobre @returns {string} */
const corpoDoSobre = ({ versao, edicao, sistema, titular }) => `
      <div class="sobre-o-ssc">
        <img src="/shared/marca/ssc-logo-horizontal-subtitulo-cor.svg" alt="SSC — Sistema de Senhas de Consultórios/Clínicas" class="logo-do-sobre">
        <p><strong>Versão ${escaparHtml(versao)} ${escaparHtml(edicao)}</strong> · servidor ${escaparHtml(sistema)}</p>
        <p class="dica">Edição ${escaparHtml(edicao)}: ${NOME_DA_EDICAO[edicao] ?? ''}.</p>
        <p>© 2026 ${escaparHtml(titular)}. Todos os direitos reservados.</p>
        <p class="dica">Licença de uso perpétua, por unidade. Manutenção e suporte em contrato à parte.</p>
        <ul class="documentos-do-sobre">
          ${DOCUMENTOS.map(([rotulo, endereco]) => `<li><a href="${endereco}" target="_blank" rel="noopener">${rotulo}</a></li>`).join('')}
        </ul>
      </div>`;

/** @returns {Promise<void>} */
export async function abrirSobreOSsc() {
  const sobre = /** @type {{ versao: string, edicao: 'AT' | 'MN', sistema: string, titular: string }} */ (await chamarApi('/sobre'));
  abrirJanela({ titulo: 'Sobre o SSC', corpo: corpoDoSobre(sobre), ok: 'Fechar', semCancelar: true, aoConfirmar: async () => {} });
}

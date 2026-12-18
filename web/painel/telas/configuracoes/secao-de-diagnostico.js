// Configurações › Diagnóstico: um arquivo com a situação do servidor, para mandar ao suporte quando algo não funciona.
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** @returns {string} */
export const secaoDeDiagnostico = () => `
    <section id="secao-diagnostico" class="cartao">
      <div class="topo-da-secao">
        <h2>Diagnóstico para o suporte</h2>
        <div class="acoes-da-secao"><button type="button" class="btn secundario" data-diagnostico="baixar">Baixar diagnóstico</button></div>
      </div>
      <p class="dica">Um arquivo com as versões, as portas, os certificados, o espaço em disco, os backups, os computadores e tablets do totem
        e as últimas linhas do registro do servidor. Não leva senhas nem dados de pacientes. Mande-o ao suporte junto com a descrição do problema.</p>
    </section>`;

/** @returns {void} */
export function ligarSecaoDeDiagnostico() {
  document.querySelector('#secao-diagnostico [data-diagnostico="baixar"]')?.addEventListener('click', () => executarComTratamento(async () => {
    const quando = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    await baixarArquivoDaApi('/api/admin/diagnostico', `ssc-diagnostico-${quando}.json`);
    mostrarAviso('Diagnóstico baixado. Mande o arquivo ao suporte.', 'ok');
  }));
}

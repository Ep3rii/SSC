// Textos que acompanham o instalador do Windows: LEIA-ME, licença do WinSW e os termos em texto simples.
// No Windows, os .txt usam CRLF e começam com BOM para o Bloco de Notas abrir com acentos.

const LICENCA_DO_WINSW = `${'-'.repeat(100)}

WinSW 2.12.0 (serviço do Windows: C:\\SSC\\ssc-servico.exe) — licença MIT
https://github.com/winsw/winsw

MIT License

Copyright (c) 2008-2020 Kohsuke Kawaguchi, Sun Microsystems, Inc., CloudBees, Inc., Oleg Nenashev and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;

const CORPO_DO_LEIA_ME = `=====================================================================

O SSC está instalado em C:\\SSC e funciona como serviço do Windows ("SSC"):
inicia sozinho junto com o computador, mesmo sem ninguém logado.

PRIMEIRO ACESSO
  Usuário: admin. A senha inicial foi mostrada no fim da instalação e está em
  C:\\SSC\\dados\\PRIMEIRO-ACESSO.txt (o arquivo é apagado quando o administrador troca a senha).
  No primeiro login o sistema pede uma senha nova.

ENDEREÇOS (troque IP pelo IP deste computador)
  Painel: http://IP:3000/painel     TV: http://IP:3000/tv     Totem: http://IP:3000/totem
  Endereço seguro (HTTPS) e app instalável: https://IP:3443/painel
  Para usar o HTTPS, cada aparelho confia uma vez no certificado da clínica: http://IP:3000/certificado
  (neste computador isso já foi feito pelo instalador).

APARÊNCIA
  Logo, cores e nome da clínica: no painel, Configurações > Aparência.
  Tipos de senha do totem (ex.: Exames, Retorno): Gestão > Tipos de senha.

IP DESTE COMPUTADOR
  Reserve o IP no roteador (reserva de DHCP) para ele não mudar.
  Se você marcou "Manter sempre este IP" na instalação e a clínica trocou de roteador,
  use Menu Iniciar > SSC > Voltar ao IP automático.
  Só aparelhos da mesma rede local (sub-rede) acessam o SSC.

SERVIÇO
  Parar/iniciar: services.msc > "SSC - Sistema de Senhas", ou, como administrador:
    C:\\SSC\\ssc-servico.exe stop   |   C:\\SSC\\ssc-servico.exe start
  Registros: C:\\SSC\\dados\\logs

ATUALIZAR
  Edição AT: o painel avisa a versão nova; clique em "Atualizar agora" (Configurações ›
  Atualizações). Edição MN (manual): rode o instalador da versão nova.
  Nas duas, os dados são mantidos. A edição está no nome do instalador (…-AT.exe ou …-MN.exe).
  Para começar do zero, marque "Instalação limpa" (vem desmarcada): os dados atuais
  ficam guardados em C:\\SSC\\dados-antes-da-instalacao-limpa-(data e hora).

BACKUP
  O SSC faz backup automático todos os dias em C:\\SSC\\dados\\backups (últimos 14 dias).
  Copie essa pasta regularmente para fora deste computador (HD externo ou nuvem da clínica).

DESINSTALAR
  Configurações > Aplicativos > "SSC - Sistema de Senhas" > Desinstalar.
  O desinstalador pergunta se os dados também devem ser apagados.

LICENÇA E SEGURANÇA
  Uso sujeito aos Termos de Licença (TERMOS-DE-LICENCA.md) e à licença (LICENSE).
  Componentes de terceiros: THIRD-PARTY-NOTICES.txt.
  Segurança e privacidade: pasta app\\docs (SEGURANCA.md e PRIVACIDADE-LGPD.md).
`;

/** @param {string} texto @returns {string} */
export const comQuebrasDoWindows = (texto) => texto.replace(/\r?\n/g, '\r\n');

/** Os avisos da aplicação mais o do WinSW, que só vai no instalador do Windows. @param {string} avisosDaAplicacao @returns {string} */
export const avisosComWinsw = (avisosDaAplicacao) => `${avisosDaAplicacao}\n${LICENCA_DO_WINSW}`;

/** @param {string} versao @returns {string} */
export const leiaMeDoWindows = (versao) => comQuebrasDoWindows(`\uFEFFSSC ${versao} — Sistema de Senhas de Consultórios/Clínicas (Windows)\n${CORPO_DO_LEIA_ME}`);

/** Página de licença do instalador: o NSIS mostra texto puro, então sai a marcação do Markdown. @param {string} markdown @returns {string} */
export function termosEmTextoSimples(markdown) {
  const semMarcacao = markdown.replace(/^#+\s*/gm, '').replace(/\*\*/g, '').replace(/`/g, '');
  return `\uFEFF${comQuebrasDoWindows(semMarcacao)}`;
}

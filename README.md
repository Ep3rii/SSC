<p align="center">
  <img src="web/shared/marca/ssc-logo-horizontal-subtitulo-cor.svg" alt="SSC — Sistema de Senhas de Consultórios/Clínicas" width="420">
</p>

<p align="center">
  <a href="https://github.com/Ep3rii/SSC/releases/latest"><img alt="Versão mais recente" src="https://img.shields.io/github/v/release/Ep3rii/SSC?label=vers%C3%A3o&color=0FA08A"></a>
  <a href="https://github.com/Ep3rii/SSC/actions/workflows/verificacao.yml"><img alt="Verificação" src="https://github.com/Ep3rii/SSC/actions/workflows/verificacao.yml/badge.svg"></a>
  <img alt="Windows e Linux" src="https://img.shields.io/badge/Windows%20%7C%20Linux-instalador%20offline-0B2A4A">
  <a href="TERMOS-DE-LICENCA.md"><img alt="Licença proprietária" src="https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-5B6B80"></a>
</p>

# SSC — Sistema de Senhas de Consultórios/Clínicas

**Senha chamada, paciente avisado.** O paciente retira a senha no **totem**, a recepção chama pelo **painel** e a **TV** da sala de espera mostra e fala quem é a vez. Tudo roda num computador da própria clínica: sem internet, sem banco de dados externo, e os dados dos pacientes não saem de lá.

**[⬇ Baixar a versão mais recente](https://github.com/Ep3rii/SSC/releases/latest)** · [Página do SSC](https://ep3rii.github.io/SSC/) · [Instalação](#instalação) · [Como funciona](#como-funciona) · [Guia de instalação](docs/INSTALACAO.md) · [Guia da recepção](docs/GUIA-DA-RECEPCAO.md) · [Segurança](docs/SEGURANCA.md) · [Privacidade (LGPD)](docs/PRIVACIDADE-LGPD.md)

<p align="center">
  <img src="site/imagens/painel.png" alt="Painel de atendimento: a senha P002 chamada no Guichê 1, a fila de espera e as consultas de hoje" width="100%">
</p>

<table>
  <tr>
    <td width="36%" rowspan="2"><img src="site/imagens/totem.png" alt="Totem com os botões Atendimento Normal, Preferencial e Exames"></td>
    <td width="64%"><img src="site/imagens/tv.png" alt="TV de chamadas: senha C001, Maria S., Consultório 2"></td>
  </tr>
  <tr>
    <td><img src="site/imagens/tv-personalizada.png" alt="A mesma TV com o logo e as cores de uma clínica"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub>O paciente retira a senha no totem · a TV chama com voz, com a identidade do SSC ou com o logo e as cores da clínica</sub></td>
  </tr>
</table>

## Destaques

### Atendimento

- **Tipos de senha** cadastrados pela clínica (Normal, Preferencial, Exames…), cada um com o seu prefixo de 1 ou 2 letras (E001, EX001) e a sua ordem no totem; preferenciais são chamados primeiro.
- **Recepção pelo teclado:** no Atendimento, **P** chama a próxima, **R** rechama, **E** encaminha, **A** marca ausente e **F** finaliza (no consultório, **I** inicia o atendimento). A fila mostra há quantos minutos cada um espera. O Rechamar espera a TV terminar de anunciar antes de chamar de novo, e sem conexão com o servidor o painel avisa e para os botões até a conexão voltar.
- **Clínicas 24 h:** em *Configurações › Clínica*, o dia de atendimento pode começar às 6h (ou outra hora até o meio-dia): a fila não some à meia-noite, a numeração só recomeça na hora escolhida e os relatórios contam cada senha no dia de atendimento dela.
- **TV com voz** em português, campainha e nome do paciente abreviado ("Maria S."), como pede a LGPD. Entre as chamadas, a TV mostra os **avisos e as campanhas** da clínica: textos, imagens e **vídeos** (MP4 ou WebM, sem som), com **programação** por dias da semana, horários, TVs e frequência na rodada, numa lista de reprodução que se reordena arrastando.
- **Várias TVs:** cada uma mostra e anuncia só as chamadas dos seus guichês e consultórios (uma no térreo e outra no 2º andar, por exemplo).
- **TV que avisa quando perde a conexão:** sem o servidor por mais de alguns segundos, as chamadas na tela esmaecem e um aviso em letra grande diz que podem estar atrasadas, com a hora da última atualização.
- **Acompanhar pelo celular (opcional):** a senha impressa traz um QR code, e o paciente vê quantas pessoas estão na frente, sem nome de paciente na tela.
- **Senha impressa sem janela:** o servidor imprime direto na térmica de rede, achada sozinha na rede; ou o programa **SSC Impressão do Totem**, no computador do totem, imprime pelo driver de qualquer impressora (térmica, etiqueta ou comum), no tamanho exato do papel; ou o app **SSC Totem**, no tablet Android, imprime em térmicas e Zebra por Bluetooth, USB ou rede. Sempre com aviso quando a senha não sai.

### Agenda

<img src="site/imagens/agenda.png" alt="Agenda com o calendário do mês e as consultas do dia de dois profissionais" width="100%">

- **Consultas por profissional**, cada um com o seu horário de atendimento, e **check-in** que gera a senha do consultório.
- **Consultas que se repetem**, **feriados e dias sem atendimento**, **horários bloqueados** e **lista de espera**.

### Relatórios

<img src="site/imagens/relatorios.png" alt="Relatórios dos últimos 30 dias: tempo médio de espera, pessoas aguardando, senhas emitidas e atendimentos concluídos" width="100%">

- Espera e atendimento médios, senhas emitidas, ausentes e faltas, **por dia, tipo de senha, profissional, consultório e atendente**.
- Períodos de hoje até **todo o histórico**, filtros por fila, tipo, local, atendente e profissional, e comparação com o período anterior.
- Exportação em **planilha do Excel**, **dados em CSV** (sem nome de paciente) e **PDF** com o cabeçalho da clínica.

### Identidade da clínica

<table>
  <tr>
    <td width="50%"><img src="site/imagens/painel-escuro.png" alt="O painel de atendimento no modo escuro"></td>
    <td width="50%"><img src="site/imagens/inicio-personalizado.png" alt="Página inicial com o logo da clínica e os atalhos para o painel, a TV e o totem"></td>
  </tr>
</table>

- **Logo, nome e três cores** (primária, secundária e terciária), escolhidos na instalação ou depois no painel. Cada tela pode ter logo e nome próprios; o SSC aparece só numa assinatura discreta.
- **Modo claro e escuro:** cada pessoa escolhe o do seu painel; a TV e o totem seguem o definido em Configurações. O escuro é gerado a partir das cores da clínica, com contraste garantido.
- **Perfis de aparência:** salve a aparência de agora com um nome ("Dia a dia", "Campanha de vacinação") e troque com um clique.
- **Qualquer tela:** painel de 1280×600 a 2K, TV deitada ou em pé, totem de tablets pequenos a monitores 4K.

### Instalação e cuidado com os dados

- **Instalador offline** para Windows e Linux, que já traz tudo, atualiza sem perder os dados e tem a opção de **instalação limpa** (desmarcada por padrão).
- **Backups** automáticos diários, com cópia para um pen drive ou uma pasta da rede (que pode ser **protegida com senha**), restauração pelo painel e prazo de retenção da LGPD também para os backups. Cada backup leva também os logos, a mídia da TV e o certificado da clínica: num computador novo, restaurar o último backup traz tudo de volta, e as TVs, os tablets e o totem continuam confiando no servidor (roteiro em `docs/SEGURANCA.md`). A cópia roda em segundo plano: um pen drive tirado ou uma pasta da rede fora do ar viram aviso no painel, sem travar as chamadas.
- **Diagnóstico para o suporte:** em *Configurações*, **Baixar diagnóstico** gera um arquivo com as versões, as portas, os certificados, o disco, os backups, os computadores do totem e o fim do registro do servidor, sem senhas nem dados de pacientes.
- **Cadastros:** inativos sem histórico podem ser excluídos; os com histórico são arquivados, e os relatórios continuam completos.
- **Duas edições:** **AT** avisa a versão nova e atualiza com um clique no painel (o servidor baixa, confere e instala; se os Termos de Licença mudaram, o painel mostra o texto novo e só atualiza com o aceite, registrado com quem aceitou); **MN** (manual) nunca procura versões novas, e a atualização é rodar o instalador da versão nova. As duas mantêm os dados.
- **Seguro por padrão:** HTTPS automático, senhas fortes, bloqueio por inatividade, perfis de acesso e auditoria com verificação de integridade.

## As três telas

| Tela | Endereço | Onde usar | Para que serve |
|---|---|---|---|
| **Painel** | `http://IP:3000/painel` | PCs da recepção e dos consultórios | Atendimento (chamar, rechamar, finalizar), agenda por profissional, check-in, emissão de senhas, relatórios e cadastros. Exige login. |
| **TV** | `http://IP:3000/tv` | TV ou monitor da sala de espera | Mostra e anuncia as senhas chamadas, com campainha e voz em português, e os avisos da clínica nos intervalos. Uma TV cadastrada em *TVs* abre em `/tv/?tela=<endereço>` e mostra só as chamadas dos seus locais; a página inicial (`http://IP:3000/`) lista cada uma, com os seus locais. |
| **Totem** | `http://IP:3000/totem` | Tela touch com impressora térmica | O paciente retira a senha num dos tipos cadastrados pela clínica (por padrão, Normal e Preferencial) para ser atendido na recepção. |

`IP` é o endereço do computador onde o SSC está instalado. O instalador mostra esse endereço no final.

As portas 3000 e 3443 são as padrão: a instalação permite trocá-las e, se outro programa já usar uma delas, sugere a próxima livre (nos exemplos, troque pela porta escolhida). As três telas também funcionam pelo **endereço seguro** `https://IP:3443/…` e podem ser **instaladas como aplicativo** (PWA), depois que cada aparelho confia uma vez no certificado da clínica em `http://IP:3000/certificado`.

---

## Instalação

Instale o SSC em **um computador da clínica**, que funciona como servidor. Use um PC que fique ligado durante o expediente e tenha **IP fixo**. Os outros PCs, a TV e o totem só abrem o endereço no navegador.

Baixe o instalador na **[página da versão mais recente](https://github.com/Ep3rii/SSC/releases/latest)**. Os instaladores são **offline**: já trazem o Node.js e o SSC e não precisam de internet para instalar. Também podem ser levados à clínica num pen drive.

Cada versão sai em **duas edições**, com a sigla no nome do arquivo:

| Edição | Atualizações |
|---|---|
| **AT** | O painel avisa a versão nova e o administrador clica em **Atualizar agora**: o servidor confere a **assinatura própria da versão** (o SHA-256 de cada pacote, assinado com a chave das versões do SSC), baixa o instalador da mesma edição, confere com a assinatura, guarda um backup do banco ("Antes da atualização") e instala, ficando fora do ar por cerca de 1 minuto. Versão sem assinatura válida é recusada. A versão nova é montada ao lado da atual: se não subir, a anterior volta sozinha, com os mesmos dados, e o motivo fica em `C:\SSC\instalacao.log`. TV e totem recarregam sozinhos depois. No Linux, o painel baixa o instalador para o servidor e mostra o comando, porque instalar exige `sudo`. |
| **MN** | Manual: o servidor nunca procura versões novas. Para atualizar, rode o instalador da versão nova por cima do SSC instalado. |

As duas mantêm os dados ao atualizar, e trocar de edição é só instalar a outra.

| Sistema | Pacote (ex.: versão 2.27.0, edição AT) | Como instalar |
|---|---|---|
| **Windows 10 ou 11** (64 bits) | `SSC-Instalador-Windows-2.27.0-AT.exe` | Dois cliques e **Avançar** |
| **Linux** (PC comum, 64 bits) | `SSC-Linux-x64-2.27.0-AT.run` | `sudo sh SSC-Linux-x64-2.27.0-AT.run` |
| **Linux** (ARM, ex.: Raspberry Pi 4/5 com sistema 64 bits) | `SSC-Linux-arm64-2.27.0-AT.run` | `sudo sh SSC-Linux-arm64-2.27.0-AT.run` |

### Windows: um único instalador

Dê dois cliques no **`SSC-Instalador-Windows-<versão>-<edição>.exe`**, aceite o pedido de administrador e os Termos de Licença, e clique em **Instalar**. O instalador:

- copia o SSC para `C:\SSC` (o Node.js já vem junto);
- registra o **serviço do Windows "SSC"**, que inicia sozinho com o computador, mesmo sem ninguém logado, e reinicia em caso de falha;
- pergunta (opcional) o **nome da clínica**, o **logo** e a **paleta de cores**: uma das prontas ou a **Personalizada**, com as cores primária, secundária e terciária no formato `#RRGGBB` (o instalador confere o formato antes de seguir);
- mostra a rede e o IP atuais, com a opção (desmarcada) **Manter sempre este IP**;
- pergunta as **portas** (já vêm 3000 e 3443, ou as de antes numa atualização). Se outro programa usar uma delas, oferece a próxima livre;
- libera as portas escolhidas no Firewall do Windows, **só para a rede local** (a TV, o totem e os outros PCs);
- confia no certificado HTTPS da clínica neste computador;
- cria o atalho **"SSC - Painel"** na área de trabalho e no menu Iniciar;
- mostra no final o **usuário e a senha inicial do administrador**.

O SSC aparece em **Configurações › Aplicativos**, de onde pode ser desinstalado.

> Na primeira vez, o Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações › Executar assim mesmo**. O instalador não tem assinatura digital paga.

#### IP do servidor

O mais seguro é **reservar o IP no roteador** (reserva de DHCP). A opção *Manter sempre este IP* fixa no Windows o IP que o computador tem na hora da instalação, então instale com ele já ligado à rede principal da clínica. Se a rede não voltar depois da mudança, o instalador desfaz. Depois da instalação, as duas opções ficam no painel, em **Configurações › Rede** (só para o administrador, com a senha confirmada e registro na auditoria): *Manter sempre este IP* e, se a clínica trocar de roteador, *Voltar ao IP automático*. O atalho *Menu Iniciar › SSC › Voltar ao IP automático* continua valendo, e o desinstalador também volta ao automático. No Linux, a seção mostra o IP do servidor para ser reservado no roteador.

Se o IP do servidor mudar, o painel avisa o administrador e mostra os endereços novos.

**Clínica com mais de uma sub-rede ou com VPN:** o firewall só aceita aparelhos da mesma sub-rede do servidor. Para liberar outra, rode como administrador, com a faixa certa (use outro nome, porque as atualizações recriam a regra `SSC`):

```
netsh advfirewall firewall add rule name="SSC - outra rede" dir=in action=allow protocol=TCP localport=3000,3443 remoteip=192.168.20.0/24
```

### Linux (Ubuntu, Debian, Mint, Fedora e derivados): um único comando

Copie o arquivo `.run` para o computador e, na pasta dele, rode:

```bash
sudo sh SSC-Linux-x64-2.27.0-AT.run
```

O instalador coloca o Node.js só para o SSC (em `/opt/ssc`, sem mexer no resto do sistema), cria o serviço **`ssc`** (inicia junto com o computador e reinicia sozinho em caso de falha), guarda os dados em `/var/lib/ssc`, libera as portas no firewall (`ufw` ou `firewalld`, se estiverem ativos) e mostra no final os endereços e o **usuário e a senha inicial do administrador**.

Antes de instalar, o terminal pede o **aceite dos Termos de Licença de Uso** (com a opção de lê-los ali mesmo); numa atualização, só pede de novo se os Termos mudaram. Sem o aceite, nada é instalado. Para instalar sem perguntas, quem já leu e aceita os Termos usa `SSC_ACEITAR_TERMOS=1`.

Durante a instalação, o terminal também pergunta o **nome da clínica**, o **arquivo do logo** e a **paleta de cores**; na Personalizada, também as cores primária, secundária e terciária (Enter pula; numa atualização, mantém o que já estava). Para instalar sem perguntas, use variáveis:

```bash
sudo SSC_SEM_PERGUNTAS=1 SSC_ACEITAR_TERMOS=1 SSC_NOME_CLINICA="Clínica Sol" SSC_LOGO=/home/ana/logo.png SSC_PALETA=vinho sh SSC-Linux-x64-2.27.0-AT.run
```

Paletas: `ssc` (padrão), `oceano`, `verde`, `vinho`, `grafite`, `violeta`, `terracota` ou `personalizada` (com `SSC_COR_PRINCIPAL`, `SSC_COR_DESTAQUE` e `SSC_COR_TERCIARIA` no formato `#RRGGBB`: primária, secundária e terciária).

O terminal também pergunta as **portas** (Enter mantém 3000 e 3443, ou as de antes numa atualização). Se outro programa usar uma delas, sugere a próxima livre; sem perguntas, assume a próxima livre sozinho. Para escolher por variável: `sudo SSC_PORTA=8080 SSC_PORTA_HTTPS=8443 sh SSC-Linux-x64-2.27.0-AT.run`

**Instalação limpa** (para começar do zero num computador que já tem o SSC): no Windows, marque a opção "Instalação limpa" (vem desmarcada); no Linux, responda "s" à pergunta (o padrão é não) ou use `SSC_INSTALACAO_LIMPA=1`. Os dados atuais não são apagados: ficam guardados em `C:\SSC\dados-antes-da-instalacao-limpa-AAAAMMDD-HHMMSS` ou `/var/lib/ssc-antes-da-instalacao-limpa-AAAAMMDD-HHMMSS`, e o SSC começa com uma senha nova de administrador.

### Primeiro acesso

Cada instalação gera uma **senha inicial aleatória** para o usuário **`admin`** (ex.: `aB3k-9xYp-Qr7m`). Ela aparece:

- no **fim da instalação** (tela final no Windows, quadro destacado no terminal no Linux);
- no arquivo **`PRIMEIRO-ACESSO.txt`** da pasta de dados (`C:\SSC\dados` ou `/var/lib/ssc`), que só administradores conseguem abrir.

Entre no painel com esse usuário e senha. O sistema **obriga** a criar uma senha nova (mínimo de 8 caracteres, com letras e números) e então apaga o `PRIMEIRO-ACESSO.txt`. Enquanto isso não acontece, a tela de login mostra onde encontrar a senha inicial. Depois:

1. **Configurações**: nome da clínica, **aparência** (logo e nome de cada tela, paleta de cores, modo da TV e do totem e **perfis de aparência**), como o nome do paciente aparece na TV, quanto tempo a chamada fica em destaque na TV (de 4 a 20 segundos), os horários da agenda, os **backups** (fazer na hora, baixar, enviar e restaurar) e a **rede** (IP do servidor; no Windows, manter o IP fixo).
2. **Guichês e consultórios**: cadastre os guichês e consultórios com os nomes que devem aparecer na TV. A instalação começa sem nenhum.
3. **Tipos de senha**: os botões do totem. Já vêm **Atendimento Normal** (N) e **Preferencial** (P); acrescente outros, como Exames (E), Retorno (R) ou Pediatria (PD), cada um com o seu prefixo de 1 ou 2 letras e, se quiser, a sua cor no totem (de uma lista de cores sempre legíveis).
4. **Profissionais**: cadastre médicos, dentistas e outros profissionais, cada um com o seu consultório. Isso é necessário para a agenda.
5. **Usuários**: crie um login para cada pessoa da equipe. Cada um cria a própria senha no primeiro acesso.
6. **Configurações › Privacidade**: escolha por quanto tempo guardar os nomes dos pacientes (padrão: 1 ano).

### Atualizar, fazer backup e desinstalar

| | Windows | Linux |
|---|---|---|
| **Atualizar** | Rode o instalador da versão nova | Rode o `.run` da versão nova |
| **Backup** (automático, diário) | Fica em `C:\SSC\dados\backups`. Baixe pelo painel e guarde fora do computador | Fica em `/var/lib/ssc/backups`. Baixe pelo painel e guarde fora do computador |
| **Ver o serviço** | *Serviços* (`services.msc`) › **SSC - Sistema de Senhas** · logs em `C:\SSC\dados\logs` | `sudo systemctl status ssc` · logs: `journalctl -u ssc -f` |
| **Desinstalar** | *Configurações › Aplicativos* › **SSC - Sistema de Senhas** (pergunta se apaga os dados) | `sudo sh /opt/ssc/desinstalar.sh` (mantém os dados; `--apagar-dados` remove tudo) |

As atualizações **preservam os dados**. Quando é preciso, o banco é atualizado sozinho ao iniciar a versão nova.

---

## Configuração da TV e do totem

O recomendado é usar o **Google Chrome em modo quiosque** (tela cheia, sem barra de endereço). O painel gera o atalho pronto, para Windows ou Linux, em *Configurações › Impressoras do totem › Modo quiosque* (só o totem, só a TV, ou os dois, cada um no seu monitor; a TV pode ser uma das cadastradas, com os locais e o estilo dela). Ou crie um atalho com um dos comandos abaixo.

**TV** (som automático, sem precisar tocar na tela):
```
chrome.exe --kiosk --autoplay-policy=no-user-gesture-required "http://IP:3000/tv?som=auto"
```
Sem essas opções, os navegadores bloqueiam o áudio até haver uma interação: a TV continua mostrando as chamadas e uma faixa pequena, abaixo do cabeçalho, pede um toque (ou uma tecla) para ligar o som. A voz usa o sintetizador do sistema operacional. No Windows, instale o pacote de voz em **Português (Brasil)**.

Para usar **duas TVs**, uma para cada fila:
- `/tv?fila=recepcao`: só as senhas do totem e dos guichês;
- `/tv?fila=consultorio`: só as senhas dos consultórios.

**Totem: impressão sem a janela de impressão.** Em *Configurações › Totem*, o campo *Impressão da senha* tem dois caminhos:

- **Pelo SSC**, sem janela, de dois jeitos (dá para misturar):
  - **Impressora no computador do totem** (USB ou instalada no Windows/Linux): instale nele o **SSC Impressão do Totem** (`SSC-Impressao-do-Totem-Windows-<versão>.exe`, ou `sudo sh SSC-Impressao-do-Totem-Linux-<arq>-<versão>.run`, que usa o CUPS). O programa roda como serviço, acha o servidor do SSC na rede sozinho e aparece em *Configurações › Impressoras do totem › Computadores do totem*. Clique em **Aprovar** e escolha a impressora e o papel (58 ou 80 mm). A senha sai no tamanho exato, com acentos e QR. No Windows, o campo **Como imprimir** escolhe o caminho: no **automático**, as impressoras de etiqueta (Zebra, TSC, Elgin L42, Xprinter de etiqueta e Argox) recebem a senha direto, como imagem, em EPL, ZPL ou TSPL e em papel contínuo, e as demais vão pelo driver; se a senha sair errada (cortada, com papel a mais ou com caracteres estranhos), escolha **pelo driver** ou a linguagem da impressora (**ESC/POS**, **EPL**, **ZPL** ou **TSPL**, no manual dela) e use **Imprimir teste**, que mostra na própria senha a linguagem e o papel usados. Os drivers das impressoras de etiqueta tratam o papel de tamanho exato como etiqueta e avançam papel procurando o espaço entre etiquetas; por isso o caminho direto. O **logo** da senha impressa (o da clínica ou o do SSC) sai em todos os caminhos: o painel o prepara em pontos pretos e brancos ao abrir as Configurações e sempre que um logo muda (programas e apps a partir da 2.33). No Linux, a senha vai pelo CUPS; antes, o programa confere se a impressora está ligada e com papel, e uma senha que não sai é cancelada, para não imprimir depois. Se o servidor usar outra porta que não a 3000, defina `SSC_PORTAS_DO_SERVIDOR` (ou `SSC_SERVIDOR=http://IP:porta`) no serviço. A partir da 2.42, o programa fixa o certificado da clínica no primeiro contato e fala com o servidor só por HTTPS (veja `docs/SEGURANCA.md`); para ligá-lo a outro servidor, desinstale e instale de novo.
  - **Tablet Android**: instale nele o app **SSC Totem** (`SSC-Totem-Android-<versão>.apk`; no Android, permita instalar apps de fora da Play Store). O app abre o totem em tela cheia, acha o servidor na rede sozinho (ou pelo endereço digitado) e aparece em *Computadores e tablets do totem*. Clique em **Aprovar** e escolha a impressora do tablet: Bluetooth pareada, USB (cabo OTG) ou de rede cadastrada no app. A senha sai como imagem, sem janela, em **ESC/POS** (térmicas de cupom), **EPL** (Zebra TLP/LP 2844, Argox), **ZPL** (Zebra ZD, GK, GC) ou **TSPL** (TSC, Elgin L42, Xprinter de etiqueta); o app deduz a linguagem pelo nome, e o **Imprimir teste** das configurações do app confere. As configurações do app abrem com **5 toques seguidos no canto de cima, à esquerda** e, a partir da 2.51, podem pedir um **PIN** (definido nelas; 5 erros seguidos travam por 1 minuto). Para o tablet virar um totem: escolha o SSC Totem como **app de início** do Android (abre sozinho ao ligar) e use **Fixar o totem na tela**. A partir da 2.42, o app fala com o servidor por HTTPS, com o certificado da clínica fixado; antes de aprovar, confira se o **código de verificação** nas configurações do app é o mesmo que o painel mostra.
  - **Térmica de rede** (cabo ou Wi-Fi, porta 9100): o próprio servidor imprime a senha, em qualquer totem, inclusive tablet. Em *Configurações › Impressoras do totem*, **Procurar na rede** acha as térmicas da rede local e mostra o modelo; **Imprimir teste** confere. A primeira cadastrada é a padrão; um totem pode usar outra pelo endereço `/totem/?impressora=<número>`. Antes de imprimir, o SSC pergunta pelo papel: sem papel, o totem mostra a senha com o aviso, e a situação aparece na lista.
- **Pelo navegador do totem**, com a impressora ligada no computador do totem: em *Configurações › Impressoras do totem*, baixe o **atalho do modo quiosque** (Windows ou Linux). Ele abre o totem em tela cheia e imprime direto na **impressora padrão** do sistema (deixe a térmica de 58 ou 80 mm como padrão, com o papel do driver nessa largura, em pé). É o mesmo que abrir `chrome.exe --kiosk --kiosk-printing "http://IP:3000/totem"`.

Com o programa de impressão, o atalho do modo quiosque continua útil para abrir o totem em tela cheia.

**TV e totem no mesmo computador** (dois monitores): no mesmo lugar, escolha **Abrir: A TV e o totem** e o monitor de cada um (por exemplo, a TV na segunda tela e o totem na principal). O atalho, um só, abre as duas janelas em tela cheia, cada uma no seu monitor, com a TV já com som. Também há o atalho só da TV. O monitor é consultado na hora de abrir: se a segunda tela estiver desligada, a janela abre na principal. No Linux, a posição vem do `xrandr` (sessões Wayland abrem no principal). Com monitor de toque no totem, indique ao Windows qual é a tela de toque em *Painel de Controle › Configurações do Tablet PC › Configurar*.

A impressão pode ser desligada em *Configurações*.

**App instalável (PWA)**: abra `http://IP:3000/certificado` em cada aparelho, instale o certificado da clínica seguindo o passo a passo da página e use o endereço `https://IP:3443/…`. No Chrome ou no Edge aparece a opção de **instalar** (no painel, botão **Instalar app** no topo). A TV e o totem instalados abrem em tela cheia.

**Painel**: abre em qualquer navegador, em cada PC. Cada computador escolhe o seu **local** (Guichê 1, Consultório 2…) no topo da tela de Atendimento, e a escolha fica salva nele.

---

## Como funciona

```
 Paciente ──► TOTEM ──► senha N001 / P001 (fila RECEPÇÃO)
                              │
                 TV chama: "Senha N 1, Guichê 1"
                              │
                  ATENDENTE (painel, guichê)
                  └─ "Encaminhar ao consultório" (paciente agendado ou avulso)
                              │
                     senha C001 (fila CONSULTÓRIO)  ◄── também: check-in da agenda
                              │                              ou "Emitir senha"
                 TV chama: "Maria, senha C 1, Consultório 2"
                              │
                  CONSULTÓRIO (painel) ─► Finalizar
```

- O **totem** emite só senhas da **recepção** (paciente → atendente).
- Senhas para **consultório** saem só do **painel**: check-in de agendamento, encaminhamento a partir do guichê ou emissão avulsa.
- Cada **tipo de senha** tem o seu prefixo de 1 ou 2 letras (N001, P001, PD001…). O C é das senhas de consultório. Os tipos marcados como **preferenciais** são chamados antes dos comuns; dentro de cada grupo, vale a ordem de chegada. A numeração recomeça todo dia.
- A **TV** mostra a chamada atual em destaque e as últimas chamadas ao lado. Cada TV cadastrada em *Cadastros › TVs* escolhe o seu **estilo da tela**:
  - **Padrão:** a chamada em tela cheia, com o logo e o nome da clínica no alto, e, entre as chamadas, os avisos da clínica.
  - **Painel de guichês:** um bloco fixo por guichê ou consultório, com a última senha de cada um. Na chamada, o bloco do local cresce até cobrir a tela. Boa para recepções com muitos guichês.
  - **Recepção serena:** os avisos ficam sempre na tela e uma faixa lateral mostra a chamada atual e as anteriores. Na chamada, um cartão aparece sobre os avisos e o vídeo pausa.

  Numa TV sem cadastro, o estilo vem do endereço: `/tv/?estilo=guiches` ou `/tv/?estilo=serena`.

### Agenda

A agenda é um calendário interno do painel, organizado por **profissional**. Ao marcar uma consulta, o painel mostra os horários livres do profissional no dia escolhido. Os horários ocupados aparecem riscados, e também é possível marcar um encaixe. No dia da consulta, o **check-in** (pela Agenda ou por "Agendados hoje", no Atendimento do guichê) gera a senha na fila do consultório do profissional.

### Perfis de usuário

| Perfil | Pode |
|---|---|
| **Administrador** | Tudo, inclusive configurações do sistema, criação de gerentes e administradores e a **Auditoria** (acessos, ações administrativas, atendimento, agenda e eventos do sistema, com filtros, exportação CSV e verificação de integridade). |
| **Gerente** | Tudo o que o atendente faz, mais relatórios, profissionais, guichês e consultórios, tipos de senha, cadastro de atendentes e encerramento de senhas pendentes. |
| **Atendente** | Atendimento (chamar, rechamar, finalizar), agenda, check-in e emissão de senhas. |

### Privacidade (LGPD)

- **Dados:** ficam só no computador da clínica. Nada é enviado ao fornecedor. A única saída para a internet é a da edição AT, que consulta no GitHub se há versão nova e, quando alguém clica em **Atualizar agora**, baixa o instalador, sem levar dados da clínica nem de pacientes (dá para desligar em *Configurações › Atualizações*).
- **Nome na TV:** aparece **abreviado** ("Maria S.") por padrão, e a voz fala só o primeiro nome. Em *Configurações* é possível mostrar o nome completo, ocultar o nome ou usar **apenas campainha** (só a senha, sem voz).
- **Retenção:** depois do prazo escolhido em *Configurações › Privacidade* (padrão: 1 ano), nomes e contatos de pacientes antigos são apagados automaticamente.

Detalhes em [docs/PRIVACIDADE-LGPD.md](docs/PRIVACIDADE-LGPD.md).

---

## Segurança

Os principais controles do SSC:
- **Senhas:** guardadas com *scrypt*; troca obrigatória da senha inicial e de senhas definidas por outra pessoa.
- **Login:** bloqueio progressivo contra tentativas de adivinhar a senha.
- **Sessões:** bloqueio da tela por inatividade (padrão 15 min, configurável), senha pedida de novo ao reabrir o navegador e no máximo 12 horas por login.
- **Perfis de acesso:** verificados pelo servidor em cada operação.
- **Navegador:** cabeçalhos de segurança, com CSP sem scripts embutidos.
- **Auditoria:** acessos, ações administrativas, atendimento, agenda e sistema, com filtros, exportação CSV e cadeia de hashes contra adulteração.
- **Backup:** automático, todos os dias; pelo painel, o administrador faz um na hora, baixa, envia e restaura (com a senha confirmada e cópia de segurança antes).
- **HTTPS automático:** certificado próprio da clínica, renovado sozinho, e app instalável (PWA).
- **Senha inicial aleatória** por instalação, com troca obrigatória.
- **Instaladores:** reforçados no Windows e no Linux.

Veja [SECURITY.md](SECURITY.md), que traz a política e como relatar vulnerabilidades, e [docs/SEGURANCA.md](docs/SEGURANCA.md), com os detalhes técnicos, a lista de verificação da clínica e como restaurar um backup.

## Licença

O SSC é um **produto comercial** e um software **proprietário**, não de código aberto. Copyright © 2026 Euzébio Pereira da Silva Filho. Todos os direitos reservados.

- **Para usar**, a clínica adquire uma **licença perpétua por unidade**, paga uma vez, nos [Termos de Licença de Uso](TERMOS-DE-LICENCA.md). A instalação só continua depois que os Termos são aceitos, no Windows e no Linux, e o aceite fica registrado no servidor (`termos-aceitos.txt`, na pasta de dados).
- **Manutenção e suporte** (versões novas, correções e atendimento) são um contrato à parte, renovável. Sem ele, o SSC continua funcionando na versão instalada. Os modelos do contrato e do termo de entrega estão em [comercial/](comercial).
- **O código está visível** neste repositório para consulta e transparência, mas isso não é uma licença: sem contrato, não é permitido usar, instalar, copiar, modificar ou distribuir o SSC. Veja o [LICENSE](LICENSE).
- **Para contratar** ou tirar dúvidas sobre o licenciamento, fale com [@Ep3rii](https://github.com/Ep3rii).

Os componentes de código aberto incluídos (Node.js, Express, Socket.IO, fontes Poppins e Lexend) seguem as próprias licenças, listadas no `THIRD-PARTY-NOTICES.txt` que acompanha os instaladores.

---

## Para desenvolvedores

Requisitos: **Node.js 22.13 ou superior**. O SSC usa o SQLite embutido no Node, sem banco externo.

```bash
npm install
npm start          # ou: npm run dev (reinicia ao salvar)
```

O log (uma linha JSON por evento) mostra os endereços da rede local e o arquivo com a senha inicial. Antes de enviar uma mudança, rode `npm run verificar` (estilo, tipos e testes). As regras de código estão em [CLAUDE.md](CLAUDE.md). Os dados ficam em `data/ssc.db`, que **não** vai para o Git.

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta principal (todas as telas). |
| `HOST` | `0.0.0.0` | Interface de rede. |
| `SSC_DATA_DIR` | `./data` | Pasta do banco de dados. |
| `SSC_BACKUP_DIR` | `<SSC_DATA_DIR>/backups` | Pasta dos backups automáticos diários. |
| `SSC_BACKUP_DIAS` | `14` | Quantos backups diários manter. |
| `SSC_HTTPS` | — | `auto` liga o HTTPS automático (certificado próprio da clínica). Os instaladores já ligam. |
| `SSC_PORTA_HTTPS` | `3443` | Porta do HTTPS automático. |
| `SSC_TLS_CERT`, `SSC_TLS_KEY` | — | Certificado e chave (PEM) próprios: o servidor passa a usar só **HTTPS**. |
| `SSC_SENHA_INICIAL` | aleatória | Senha inicial do `admin` na criação do banco (útil em testes automáticos). |
| `PORTA_PAINEL`, `PORTA_TV`, `PORTA_TOTEM` | — | Porta dedicada por tela. Exemplo: `PORTA_TV=8082` faz `http://IP:8082` abrir a TV. |

**Gerar os instaladores**: `npm run empacotar` (precisa do **Docker** em execução). O comando baixa o Node.js LTS oficial e o WinSW 2.12.0 (ambos conferidos pelo SHA-256) e cria em `dist/`:

- `SSC-Instalador-Windows-<versão>-AT.exe` e `…-MN.exe`: instalador único do Windows (NSIS), um por edição, com o Node.js embutido, o serviço do Windows e o desinstalador. É compilado dentro do Docker (imagem `ssc-empacotador`, criada sozinha a partir de `scripts/instalador/Dockerfile`);
- `SSC-Linux-x64-<versão>-<edição>.run` e `SSC-Linux-arm64-<versão>-<edição>.run`: instaladores offline do Linux (script `install.sh` + Node.js + SSC num arquivo só), um por edição;
- `ssc-app.tar.gz`: a aplicação com as dependências, que já vai dentro dos `.run`;
- `SSC-Impressao-do-Totem-Windows-<versão>.exe` e `SSC-Impressao-do-Totem-Linux-<arq>-<versão>.run`: o programa de impressão do computador do totem (`programa-de-impressao/`), com o Node.js embutido;
- `SSC-Totem-Android-<versão>.apk`: o app do totem para tablets Android (`app-android/`, Kotlin, sem bibliotecas além do Android);
- `SSC-<versão>-SHA256SUMS.txt` e `.sig`: o SHA-256 de cada pacote e a assinatura Ed25519 desse manifesto. Para conferir à mão: `sha256sum -c SSC-<versão>-SHA256SUMS.txt`.

**Chave das versões**: o manifesto é assinado com a chave das versões do titular, que fica fora do repositório, em `~/.ssc/versoes/chave-privada.pem` (ou no caminho em `SSC_CHAVE_DAS_VERSOES`). A chave pública correspondente está em `server/atualizacoes/assinatura-das-versoes.js`, e o "Atualizar agora" só instala o que confere com ela. Sem a chave, o `npm run empacotar` para, porque as clínicas da edição AT recusariam a versão. **Guarde uma cópia da chave em lugar seguro**: se ela se perder, as instalações AT deixam de aceitar versões novas pelo painel e precisam ser atualizadas à mão uma vez, com uma versão que traga a chave pública nova.

**App Android**: precisa do SDK do Android (`ANDROID_HOME`, ou o da instalação padrão do Android Studio) e da **chave do app**, que assina todas as versões: com outra chave, o Android não instala por cima e cada tablet precisa ser reinstalado e aprovado de novo. A chave fica fora do repositório, em `~/.ssc/android/ssc-totem.jks`, com a senha em `senha.txt` na mesma pasta (ou nas variáveis `SSC_ANDROID_KEYSTORE` e `SSC_ANDROID_SENHA`). **Guarde uma cópia das duas em lugar seguro.** Sem o SDK ou sem a chave, o `.apk` não é gerado e os outros pacotes saem normalmente. Os testes e o lint do app: `npm run verificar:android`.

**Assinatura digital do instalador do Windows** (evita o aviso "Editor desconhecido"): o `npm run empacotar` assina o instalador, o desinstalador e o serviço (Authenticode SHA-256 com carimbo de tempo, pelo [jsign](https://github.com/ebourg/jsign) dentro do Docker) quando recebe a chave por variáveis de ambiente:

| Onde está a chave | Variáveis |
|---|---|
| Arquivo `.pfx` | `SSC_ASSINATURA_PFX=C:\caminho\chave.pfx` e `SSC_ASSINATURA_SENHA` |
| Azure Trusted Signing (Artifact Signing) | `SSC_ASSINATURA_TIPO=TRUSTEDSIGNING`, `SSC_ASSINATURA_KEYSTORE=<região>.codesigning.azure.net`, `SSC_ASSINATURA_ALIAS=<conta>/<perfil>`, `SSC_ASSINATURA_SENHA=<token de acesso>` |
| SSL.com eSigner, DigiCert ONE, Azure Key Vault, Google Cloud KMS, AWS KMS | `SSC_ASSINATURA_TIPO` (`ESIGNER`, `DIGICERTONE`, `AZUREKEYVAULT`, `GOOGLECLOUD`, `AWS`), `SSC_ASSINATURA_KEYSTORE`, `SSC_ASSINATURA_ALIAS`, `SSC_ASSINATURA_SENHA` e, se o serviço pedir, `SSC_ASSINATURA_CERTFILE` (conforme a [documentação do jsign](https://ebourg.github.io/jsign/)) |

Opcional: `SSC_ASSINATURA_TIMESTAMP` (padrão: `http://timestamp.digicert.com`). As senhas e tokens só passam pelo ambiente, nunca por arquivos ou pela linha de comando. Sem essas variáveis, o instalador sai sem assinatura.

**Imagens de apresentação** (README e [página do SSC](https://ep3rii.github.io/SSC/)): `npm run capturar-telas` sobe um servidor de teste com uma clínica fictícia, abre as telas no Chrome instalado e grava as imagens em `site/imagens`. Rode a cada versão que mude o visual. A página fica em `site/` e é publicada no GitHub Pages pelo workflow `.github/workflows/pagina.yml` a cada envio que mude `site/`.

Anexe os pacotes ao release da versão no GitHub: eles ficam disponíveis em [Releases](https://github.com/Ep3rii/SSC/releases). O `install.sh` também funciona sozinho, baixando tudo da internet: `curl -fsSL https://raw.githubusercontent.com/Ep3rii/SSC/main/install.sh | sudo bash`.

### Estrutura

```
server/
  index.js        monta e inicia o servidor
  aplicacao/      ambiente, composição dos componentes, rotas, portas e tarefas periódicas
  autenticacao/   login, sessões, política de senhas, perfis e primeiro acesso
  auditoria/      trilha com cadeia de hashes, consulta, integridade e CSV
  banco/          acesso ao SQLite, esquema e migrações
  senhas/  agendamentos/  locais/  profissionais/  usuarios/  relatorios/  configuracoes/
  telas-publicas/ dados da TV e do totem
  tipos-de-senha/ tipos cadastráveis da recepção (botões do totem)
  aparencia/      logos, paletas, tema claro e escuro e perfis de aparência (cores com contraste garantido)
  instalacao/     personalização escolhida no instalador (Windows e Linux)
  certificados/   HTTPS automático da clínica
  rede/           endereços do servidor e aviso de mudança de IP
  manutencao/     backups (diário, manual e restauração), anonimização (LGPD) e limpeza
  comum/          datas, validação de campos, erros e log estruturado
  tipos.d.ts      tipos do servidor
programa-de-impressao/  o programa "SSC Impressão do Totem" do computador do totem (Windows e Linux)
app-android/      o app "SSC Totem" para tablets Android (Kotlin): totem em tela cheia e impressão Bluetooth, USB e rede
test/             testes de API (api/), de unidade (unidade/) e do painel no navegador (navegador/)
web/
  painel/         tela do PC: principal.js liga as partes
    nucleo/       estado, janelas, redesenho, ações de clique, tempo real
    sessao/       login, troca de senha, bloqueio por inatividade, aviso de rede
    layout/       menu lateral, gaveta (telas estreitas) e botão de instalar o app
    componentes/  seletor de opções e campo de data com calendário
    telas/        uma pasta por tela (atendimento, agenda, emitir, cadastros, auditoria…)
    estilos/      CSS por assunto, carregado em ordem pelo index.html
  tv/             tela da TV: chamadas na tela, fila de anúncios, campainha e voz
  totem/          tela do totem: emissão, tela de resultado e impressão
  inicio/         página inicial (escolha da tela do equipamento), com a marca da clínica
  certificado/    página para instalar o certificado da clínica em cada aparelho
  shared/         CSS da marca, cliente da API, formatos, avisos, logos (marca/), fontes Poppins e Lexend (fontes/) e PWA (pwa.js, ícones)
  sw.js           service worker (PWA): rede primeiro; offline.html quando o servidor não responde
install.sh        instalador do Linux (funções chamadas por principal)
docs/             SEGURANCA.md (segurança) e PRIVACIDADE-LGPD.md (privacidade)
.github/          verificação automática (GitHub Actions), Dependabot e as imagens deste README
scripts/
  empacotar.mjs   gera os pacotes de instalação (npm run empacotar)
  empacotamento/  etapas: aplicação, Node.js oficial, .run do Linux, .exe do Windows (NSIS no Docker) e assinatura
  instalador/     instalador do Windows: script NSIS (ssc.nsi e a página de aparência pagina-aparencia.nsh), serviço (WinSW), ícone e Dockerfile do empacotador
```

### Identidade visual

As telas seguem o pacote de identidade visual SSC v1.1. As cores são Marinho `#0B2A4A`, Azul Chamada `#1F5FD6`, Verde-água `#0FA08A`, Aqua `#2DD4BF`, Noite `#071A30`, Névoa `#EEF3F8` e Cinza `#5B6B80`, e a fonte é a Poppins. Os códigos das senhas usam a Lexend, em que o 1 tem pé e o I tem barras, para não se confundirem: na TV, no totem e na senha impressa. Na impressão pelo servidor (térmica de rede), pelo programa do computador e pelo app do tablet, o código vai desenhado pelo servidor; programas e apps anteriores à 2.39 continuam imprimindo o código na letra da impressora. As cores são variáveis em `web/shared/base.css`, com tons derivados para texto pequeno que atendem ao contraste WCAG AA. Cada clínica pode trocar o logo e a paleta (Configurações › Aparência). A paleta tem três cores: a primária (títulos, textos, menu e fundo da TV, e que tinge também fundos, bordas e textos de apoio), a secundária (botões, seleções e senha preferencial) e a terciária (chamadas, senha normal, links e foco). Por tipo de senha: comum na terciária, preferencial na secundária e agendada na primária, salvo quando o tipo tem cor própria. O logo da clínica ocupa o lugar do SSC na página inicial, no painel, na TV e no totem, com o nome escrito ao lado; o SSC fica numa assinatura discreta. As cores são ajustadas automaticamente quando ficariam difíceis de ler. A senha impressa sai só em preto, para impressoras térmicas. O painel se ajusta ao tamanho do monitor, de 1280×600 a 2K; a TV funciona deitada ou em pé, e o totem de tablets de 320 px a monitores 4K.

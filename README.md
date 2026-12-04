# SSC — Sistema de Senhas de Consultórios/Clínicas

Sistema de senhas para clínicas e consultórios, com **três telas** servidas por **um único servidor** na rede local. Sem internet, sem banco de dados externo e sem mensalidade.

| Tela | Endereço | Onde usar | Para que serve |
|---|---|---|---|
| **Painel** | `http://IP:3000/painel` | PCs da recepção e dos consultórios | Atendimento (chamar, rechamar, finalizar), agenda por profissional, check-in, emissão de senhas, relatórios e cadastros. Exige login. |
| **TV** | `http://IP:3000/tv` | TV ou monitor da sala de espera | Mostra e anuncia as senhas chamadas, com campainha e voz em português. |
| **Totem** | `http://IP:3000/totem` | Tela touch com impressora térmica | O paciente retira a senha (Normal ou Preferencial) para ser atendido na recepção. |

`IP` é o endereço do computador onde o SSC está instalado. O instalador mostra esse endereço no final.

---

## Instalação

Instale o SSC em **um computador da clínica**, que funciona como servidor. Use um PC que fique ligado durante o expediente e tenha **IP fixo**. Os outros PCs, a TV e o totem só abrem o endereço no navegador.

### Windows (10 ou 11): um único pacote

1. Baixe **[SSC-Windows-x64.zip](https://github.com/Ep3rii/ssc/releases/latest/download/SSC-Windows-x64.zip)**.
2. Extraia o arquivo (botão direito › **Extrair tudo…**).
3. Dê dois cliques em **`Instalar.bat`** e aceite o pedido de administrador.

Pronto: o painel abre no navegador. O pacote já traz tudo o que é preciso (não é necessário instalar o Node.js). O instalador:

- copia o SSC para `C:\SSC`;
- faz o SSC **iniciar sozinho com o Windows**, mesmo sem ninguém logado;
- libera a porta 3000 no Firewall do Windows (para a TV, o totem e os outros PCs);
- cria o atalho **"SSC - Painel"** na área de trabalho e mostra os endereços da rede.

> Na primeira vez, o Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações › Executar assim mesmo**. O pacote não tem assinatura digital paga.

### Linux (Ubuntu, Debian, Mint, Fedora e derivados; x64 ou arm64): um único comando

```bash
curl -fsSL https://raw.githubusercontent.com/Ep3rii/ssc/main/install.sh | sudo bash
```

O comando baixa o Node.js só para o SSC (em `/opt/ssc`, sem mexer no resto do sistema), instala a versão mais recente, cria o serviço **`ssc`** (que inicia junto com o computador), libera a porta no firewall (`ufw` ou `firewalld`, se estiverem ativos) e mostra os endereços no final.

Opções: `SSC_PORTA=8080` (outra porta) e `SSC_VERSAO=v2.2.1` (versão específica). Exemplo:
`curl -fsSL https://raw.githubusercontent.com/Ep3rii/ssc/main/install.sh | sudo SSC_PORTA=8080 bash`

### Primeiro acesso

Abra o painel e entre com o **usuário `admin` e a senha `admin123`**. **Troque a senha** logo em seguida ("Trocar senha", no menu). Depois:

1. **Configurações**: nome da clínica, como o nome do paciente aparece na TV e os horários da agenda.
2. **Guichês e consultórios**: ajuste os nomes como devem aparecer na TV.
3. **Profissionais**: cadastre médicos, dentistas e outros profissionais, cada um com o seu consultório. Isso é necessário para a agenda.
4. **Usuários**: crie um login para cada atendente.

### Atualizar, fazer backup e desinstalar

| | Windows | Linux |
|---|---|---|
| **Atualizar** | Baixe o pacote novo e rode `Instalar.bat` de novo | Rode o mesmo comando de instalação de novo |
| **Backup** (dados dos pacientes) | Copie a pasta `C:\SSC\dados` | Copie a pasta `/var/lib/ssc` |
| **Ver o serviço** | Agendador de Tarefas › tarefa **SSC** | `sudo systemctl status ssc` · logs: `journalctl -u ssc -f` |
| **Desinstalar** | Rode `C:\SSC\Desinstalar.bat` (mantém os dados) | `sudo systemctl disable --now ssc && sudo rm -rf /opt/ssc /etc/systemd/system/ssc.service` (mantém os dados) |

As atualizações **preservam os dados**. Quando é preciso, o banco é atualizado sozinho ao iniciar a versão nova.

---

## Configuração da TV e do totem

O recomendado é usar o **Google Chrome em modo quiosque** (tela cheia, sem barra de endereço). Crie um atalho com um dos comandos abaixo.

**TV** (som automático, sem precisar tocar na tela):
```
chrome.exe --kiosk --autoplay-policy=no-user-gesture-required "http://IP:3000/tv?som=auto"
```
Sem essas opções, a TV pede um toque para ativar o som, porque os navegadores bloqueiam áudio até haver uma interação. A voz usa o sintetizador do sistema operacional. No Windows, instale o pacote de voz em **Português (Brasil)**.

Para usar **duas TVs**, uma para cada fila:
- `/tv?fila=recepcao`: só as senhas do totem e dos guichês;
- `/tv?fila=consultorio`: só as senhas dos consultórios.

**Totem** (impressão direta, sem a janela de impressão):
```
chrome.exe --kiosk --kiosk-printing "http://IP:3000/totem"
```
Defina a impressora térmica (58 ou 80 mm) como **impressora padrão**. A impressão pode ser desligada em *Configurações*.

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
- Senhas preferenciais (P) são chamadas antes das normais. A numeração recomeça todo dia.
- A **TV** mostra a chamada atual em destaque e as últimas chamadas ao lado.

### Agenda

A agenda é um calendário interno do painel, organizado por **profissional**. Ao marcar uma consulta, o painel mostra os horários livres do profissional no dia escolhido. Os horários ocupados aparecem riscados, e também é possível marcar um encaixe. No dia da consulta, o **check-in** (pela Agenda ou por "Agendados hoje", no Atendimento do guichê) gera a senha na fila do consultório do profissional.

### Perfis de usuário

| Perfil | Pode |
|---|---|
| **Administrador** | Tudo, inclusive configurações do sistema e criação de gerentes e administradores. |
| **Gerente** | Tudo o que o atendente faz, mais relatórios, profissionais, guichês e consultórios, cadastro de atendentes e encerramento de senhas pendentes. |
| **Atendente** | Atendimento (chamar, rechamar, finalizar), agenda, check-in e emissão de senhas. |

### Privacidade (LGPD)

Por padrão, a TV mostra o nome **abreviado** ("Maria S.") e a voz fala só o primeiro nome. Em *Configurações* é possível mostrar o nome completo, ocultar o nome (só a senha) ou usar **apenas campainha** (a TV mostra só a senha e toca a campainha, sem voz). Os dados ficam só no computador da clínica.

---

## Para desenvolvedores

Requisitos: **Node.js 22.13 ou superior**. O SSC usa o SQLite embutido no Node, sem banco externo.

```bash
npm install
npm start          # ou: npm run dev (reinicia ao salvar)
```

O servidor mostra os endereços da rede local ao iniciar. Os dados ficam em `data/ssc.db`, que **não** vai para o Git.

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta principal (todas as telas). |
| `HOST` | `0.0.0.0` | Interface de rede. |
| `SSC_DATA_DIR` | `./data` | Pasta do banco de dados. |
| `PORTA_PAINEL`, `PORTA_TV`, `PORTA_TOTEM` | — | Porta dedicada por tela. Exemplo: `PORTA_TV=8082` faz `http://IP:8082` abrir a TV. |

**Gerar os pacotes de instalação** (no Windows 10+): `npm run empacotar`. O comando cria em `dist/`:
- `SSC-Windows-x64.zip`: pacote único do Windows, com o Node.js LTS embutido e os instaladores `.bat`;
- `ssc-app.tar.gz`: aplicação com as dependências, baixada pelo `install.sh` no Linux.

Publique os dois arquivos como *assets* de um release no GitHub. Os links "latest" deste README e o `install.sh` usam sempre o release mais recente.

### Estrutura

```
server/
  index.js        rotas da API, Socket.IO (tempo real) e servidor
  db.js           esquema SQLite, migrações, configurações e dados iniciais
  auth.js         senhas (scrypt), sessões e perfis
web/
  painel/         tela do PC (painel.js) e componentes de seletor e de data
  tv/             tela da TV
  totem/          tela do totem
  shared/         CSS da marca (base.css), utilitários, logos (marca/) e fonte Poppins (fontes/)
install.sh        instalador do Linux
scripts/
  empacotar.mjs   gera os pacotes de instalação
```

### Identidade visual

As telas seguem o pacote de identidade visual SSC v1.1. As cores são Marinho `#0B2A4A`, Azul Chamada `#1F5FD6`, Verde-água `#0FA08A`, Aqua `#2DD4BF`, Noite `#071A30`, Névoa `#EEF3F8` e Cinza `#5B6B80`, e a fonte é a Poppins. As cores são variáveis em `web/shared/base.css`, com tons derivados para texto pequeno que atendem ao contraste WCAG AA. Por tipo de senha: Normal em azul, Preferencial em verde e Agendada em marinho. A senha impressa sai só em preto, para impressoras térmicas. O painel se ajusta ao tamanho do monitor, de 1366×768 a 2K.

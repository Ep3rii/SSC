# SSC — Sistema de Senhas de Consultórios/Clínicas

Sistema de senhas para clínicas com **três telas** servidas por **um único servidor** na rede local:

| Tela | URL | Dispositivo | Função |
|---|---|---|---|
| **Painel** | `http://IP:3000/painel` | PC (recepção / consultório) | Agenda, check-in, emissão de senhas para consultório, chamada de senhas, relatórios e cadastros. Exige login. |
| **TV** | `http://IP:3000/tv` | TV / monitor | Exibe e anuncia (campainha + voz em português) as senhas chamadas. |
| **Totem** | `http://IP:3000/totem` | Tela touch + impressora térmica | Paciente retira a senha (Normal ou Preferencial) para ir ao atendente. |

## Fluxo de atendimento

```
 Paciente ──► TOTEM ──► senha N001 / P001 (fila RECEPÇÃO)
                              │
                 TV chama: "Senha N 1, Guichê 1"
                              │
                  ATENDENTE (painel, guichê)
                  └─ "Encaminhar ao consultório" (paciente agendado ou avulso)
                              │
                     senha C001 (fila CONSULTÓRIO)  ◄── também: Agenda › Check-in
                              │                              ou Emitir senha
                 TV chama: "Maria, senha C 1, Consultório 2"
                              │
                  CONSULTÓRIO (painel) ─► Finalizar
```

- Senhas para **consultório** só são emitidas pelo **painel** (PC): check-in de agendamento, encaminhamento a partir do guichê ou emissão avulsa.
- O **totem** emite apenas senhas da **recepção** (paciente → atendente).
- A **TV** mostra as duas filas lado a lado. Para usar **duas TVs**, abra:
  - `/tv?fila=recepcao` — somente senhas do totem/guichês
  - `/tv?fila=consultorio` — somente senhas dos consultórios
- Senhas preferenciais (P) são chamadas antes das normais. A numeração reinicia todo dia.

## Perfis de usuário

| Perfil | Pode |
|---|---|
| **Administrador (dev)** | Tudo, inclusive configurações do sistema e criar gerentes/administradores. |
| **Gerente** | Tudo do atendente + relatórios, profissionais, guichês/consultórios, cadastro de atendentes, encerrar senhas pendentes. |
| **Atendente** | Atendimento (chamar/rechamar/finalizar), agenda, check-in e emissão de senhas. |

Acesso inicial: **usuário `admin` / senha `admin123`**. Troque a senha no primeiro acesso ("Trocar senha", no menu).

## Instalação

Requisitos: **Node.js 22.13 ou superior** (usa o SQLite embutido no Node, sem banco externo).

```bash
npm install
npm start
```

O servidor exibe os endereços da rede local ao iniciar. Os dados ficam em `data/ssc.db`. **Faça backup dessa pasta**, pois ela contém os dados dos pacientes (ela não vai para o Git).

### Variáveis de ambiente (opcionais)

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta principal (todas as telas). |
| `HOST` | `0.0.0.0` | Interface de rede. |
| `SSC_DATA_DIR` | `./data` | Pasta do banco de dados. |
| `PORTA_PAINEL`, `PORTA_TV`, `PORTA_TOTEM` | — | Porta dedicada por tela: ex. `PORTA_TV=8082` faz `http://IP:8082` abrir a TV. |

Exemplo no Windows (PowerShell): `$env:PORTA_TV=8082; $env:PORTA_TOTEM=8083; npm start`

> Libere a porta no Firewall do Windows do PC servidor para que a TV e o totem consigam acessar. Use IP fixo nesse PC.

## Configuração dos dispositivos

Recomendado: **Google Chrome em modo quiosque** (tela cheia, sem barra de endereço).

**TV** (som automático, sem precisar clicar):
```
chrome.exe --kiosk --autoplay-policy=no-user-gesture-required "http://IP:3000/tv?som=auto"
```
Sem essas opções, a TV mostra "clique para ativar o som", porque os navegadores bloqueiam áudio até haver uma interação. A voz usa o sintetizador do sistema operacional; no Windows, instale o pacote de voz em **Português (Brasil)**.

**Totem** (impressão direta, sem a janela de impressão):
```
chrome.exe --kiosk --kiosk-printing "http://IP:3000/totem"
```
Defina a impressora térmica (58/80 mm) como **impressora padrão** do Windows. A impressão pode ser desligada em Configurações.

**Painel**: em qualquer navegador, em cada PC. Cada computador escolhe o seu **"Meu local"** (Guichê 1, Consultório 2…), que fica salvo nele.

## Privacidade (LGPD)

Por padrão, a TV mostra o nome **abreviado** ("Maria S.") e a voz fala só o primeiro nome. Em *Configurações* é possível mostrar o nome completo, ocultar o nome (somente a senha) ou usar **apenas campainha** (a TV mostra só a senha e toca a campainha, sem anúncio por voz).

## Estrutura

```
server/
  index.js   rotas da API, Socket.IO (tempo real) e servidor
  db.js      esquema SQLite, configurações e dados iniciais
  auth.js    senhas (scrypt), sessões e perfis
web/
  painel/    tela do PC
  tv/        tela da TV
  totem/     tela do totem
  shared/    CSS e utilitários comuns
    marca/   logos e ícones da identidade visual SSC (SVG)
    fontes/  Poppins (licença OFL), servida localmente, sem depender de internet
```

## Agenda

A agenda é um calendário interno do painel, por **profissional** (médico, dentista, psicólogo…). Os profissionais são cadastrados pelo gerente em *Profissionais*, cada um com o consultório onde atende; no check-in, a senha do paciente vai para a fila desse consultório.

Ao marcar uma consulta, o painel mostra os horários livres do profissional no dia escolhido (os ocupados aparecem riscados) e aceita um encaixe em outro horário. Os horários oferecidos (primeiro, último e duração de cada consulta) são definidos em *Configurações*. O totem não tem opção de consulta agendada: o check-in é feito na recepção pelo painel.

## Identidade visual

As telas seguem o pacote de identidade visual SSC v1.1: cores Marinho `#0B2A4A`, Azul Chamada `#1F5FD6`, Verde-água `#0FA08A`, Aqua `#2DD4BF`, Noite `#071A30`, Névoa `#EEF3F8` e Cinza `#5B6B80`, e a fonte Poppins. As cores ficam como variáveis em `web/shared/base.css`. Por tipo de senha: Normal em azul, Preferencial em verde e Agendada em marinho. A senha impressa sai só em preto, para impressoras térmicas.

O painel se ajusta ao tamanho do monitor: todas as medidas acompanham a largura e a altura da tela (de notebooks 1366×768 a monitores 2K). O menu lateral fica recolhido e abre ao parar o mouse sobre ele.

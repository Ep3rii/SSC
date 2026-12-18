; SSC - instalador do Windows (NSIS). Gerado por "npm run empacotar" (scripts/empacotar.mjs).
; Instala em C:\SSC, registra o serviço do Windows "SSC" (WinSW), libera o firewall,
; confia no certificado HTTPS da clínica neste computador e mostra o primeiro acesso.
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
; um arquivo que não se consegue gravar interrompe a instalação (nunca "pular" e seguir com a versão pela metade)
AllowSkipFiles off
RequestExecutionLevel admin

!include "MUI2.nsh"
!include "TextFunc.nsh"
!include "LogicLib.nsh"
!include "WordFunc.nsh"
!include "FileFunc.nsh"

!ifndef VERSAO
  !define VERSAO "0.0.0"
!endif
; AT: com atualização em um clique pelo painel; MN: manual, o servidor nunca procura versões novas
!ifndef EDICAO
  !define EDICAO "AT"
!endif
!ifndef SAIDA
  !define SAIDA "SSC-Instalador-Windows-${VERSAO}-${EDICAO}.exe"
!endif
!if "${EDICAO}" == "MN"
  !define TEXTO_DA_EDICAO "Edição MN (manual): o SSC não procura versões novas. Para atualizar, rode o instalador da versão nova; os dados são mantidos."
!else
  !define TEXTO_DA_EDICAO "Edição AT: o painel avisa quando sai uma versão nova e atualiza com um clique."
!endif
; assinatura digital (Authenticode) do instalador e do desinstalador, quando o empacotador recebe a chave
!ifdef ASSINAR
  !finalize 'sh assinar.sh "%1"' = 0
  !uninstfinalize 'sh assinar.sh "%1"' = 0
!endif
!define CHAVE_DESINSTALAR "Software\Microsoft\Windows\CurrentVersion\Uninstall\SSC"

Name "SSC - Sistema de Senhas"
Caption "Instalação do SSC ${VERSAO} ${EDICAO}"
OutFile "${SAIDA}"
InstallDir "C:\SSC"
BrandingText "SSC ${VERSAO} ${EDICAO}"
Icon "ssc.ico"
UninstallIcon "ssc.ico"
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "SSC - Sistema de Senhas de Consultórios/Clínicas"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do SSC (edição ${EDICAO})"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "© 2026 Euzébio Pereira da Silva Filho. Todos os direitos reservados."

; o instalador é de 32 bits: Sysnative dá acesso ao PowerShell de 64 bits
!define POWERSHELL '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass'

Var TextoFim
; o registro da instalação (C:\SSC\instalacao.log): no "Atualizar agora" (/S) não há janela, e é ali que fica o motivo
Var Registro
; 1 quando há uma versão anterior em app.anterior e node.anterior, para voltar a ela se a nova não responder
Var TemAnterior
Var RedeIp
Var RedeNome
Var RedeGateway
Var RedeSituacao
Var PodeFixar
Var FixarIp
Var CampoRede
Var CampoFixar

!define MUI_ICON "ssc.ico"
!define MUI_UNICON "ssc.ico"
; imagem lateral das telas de boas-vindas e de conclusão, nas cores do SSC (328x628, reduzida pelo NSIS)
!define MUI_WELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Instalação do SSC ${VERSAO} ${EDICAO}"
!define MUI_WELCOMEPAGE_TEXT "Este assistente instala o SSC - Sistema de Senhas de Consultórios/Clínicas neste computador, que será o servidor da clínica.$\r$\n$\r$\nO SSC é instalado em C:\SSC e passa a funcionar como um serviço do Windows: inicia sozinho junto com o computador, mesmo sem ninguém logado.$\r$\n$\r$\nSe o SSC já estiver instalado, ele será atualizado e os dados serão mantidos (a não ser que você escolha a instalação limpa).$\r$\n$\r$\n${TEXTO_DA_EDICAO}"
!define MUI_LICENSEPAGE_TEXT_TOP "Leia os Termos de Licença de Uso. Para instalar, é preciso aceitá-los."
!define MUI_LICENSEPAGE_BUTTON "Aceito"
!define MUI_FINISHPAGE_TITLE "SSC instalado e em funcionamento"
!define MUI_FINISHPAGE_TEXT "$TextoFim"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o painel do SSC agora"
!define MUI_FINISHPAGE_RUN_FUNCTION AbrirPainel
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "termos.txt"
Page custom PaginaInstalacaoLimpa PaginaInstalacaoLimpaSair
Page custom PaginaAparencia PaginaAparenciaSair
Page custom PaginaPortas PaginaPortasSair
Page custom PaginaRede PaginaRedeSair
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

!include "pagina-aparencia.nsh"
!include "pagina-portas.nsh"
!include "pagina-instalacao-limpa.nsh"

Function .onInit
  Call LerPortasAnteriores
FunctionEnd

; ---------- rede: mostra o IP atual e oferece mantê-lo fixo (desmarcado; só se hoje for automático) ----------
Function LerRede
  InitPluginsDir
  File "/oname=$PLUGINSDIR\rede.ps1" "payload\rede.ps1"
  Delete "$PLUGINSDIR\rede.ini"
  ; a primeira consulta de rede do Windows pode demorar (carrega o WMI): até 60 s
  ; ExecToStack: se o PowerShell falhar antes de gravar o resultado, a página mostra o que ele respondeu
  nsExec::ExecToStack /TIMEOUT=60000 '${POWERSHELL} -File "$PLUGINSDIR\rede.ps1" -Acao Info -Saida "$PLUGINSDIR\rede.ini"'
  Pop $3
  Pop $5
  StrCpy $5 $5 300
  ReadINIStr $RedeIp "$PLUGINSDIR\rede.ini" "Rede" "Ip"
  ReadINIStr $RedeNome "$PLUGINSDIR\rede.ini" "Rede" "Nome"
  ReadINIStr $RedeGateway "$PLUGINSDIR\rede.ini" "Rede" "Gateway"
  ReadINIStr $0 "$PLUGINSDIR\rede.ini" "Rede" "Dhcp"
  ReadINIStr $1 "$PLUGINSDIR\rede.ini" "Rede" "Virtual"
  ReadINIStr $2 "$PLUGINSDIR\rede.ini" "Rede" "SemFio"
  ReadINIStr $4 "$PLUGINSDIR\rede.ini" "Rede" "Erro"
  StrCpy $PodeFixar 0
  ${If} $RedeIp == ""
  ${AndIf} $3 == "timeout"
    StrCpy $RedeSituacao "O Windows demorou demais para informar a rede. Clique em Verificar de novo. A instalação pode seguir assim mesmo: o endereço do SSC aparece no fim."
  ${ElseIf} $RedeIp == ""
  ${AndIf} $4 != ""
    StrCpy $RedeSituacao "Não foi possível ler a rede deste computador: $4$\r$\nClique em Verificar de novo. A instalação pode seguir assim mesmo: o endereço do SSC aparece no fim."
  ${ElseIf} $RedeIp == ""
  ${AndIfNot} ${FileExists} "$PLUGINSDIR\rede.ini"
    StrCpy $RedeSituacao "O verificador de rede não rodou (código $3). $5$\r$\nA instalação pode seguir assim mesmo: o endereço do SSC aparece no fim."
  ${ElseIf} $RedeIp == ""
    StrCpy $RedeSituacao "Nenhuma rede com roteador encontrada. Conecte este computador à rede principal da clínica e clique em Verificar de novo."
  ${Else}
    StrCpy $RedeSituacao "Conexão: $RedeNome$\r$\nIP deste computador: $RedeIp$\r$\nRoteador: $RedeGateway"
    ${If} $1 == 1
      StrCpy $RedeSituacao "$RedeSituacao$\r$\nEsta é uma conexão virtual: o IP não pode ser fixado por aqui."
    ${ElseIf} $0 == 1
      StrCpy $PodeFixar 1
      ${If} $2 == 1
        StrCpy $RedeSituacao "$RedeSituacao$\r$\nIP automático, por Wi-Fi. Prefira o cabo no servidor."
      ${Else}
        StrCpy $RedeSituacao "$RedeSituacao$\r$\nIP automático: o roteador pode trocá-lo."
      ${EndIf}
    ${Else}
      StrCpy $RedeSituacao "$RedeSituacao$\r$\nO IP já é fixo. Nada precisa ser feito."
    ${EndIf}
  ${EndIf}
FunctionEnd

Function MostrarRede
  ${NSD_SetText} $CampoRede $RedeSituacao
  EnableWindow $CampoFixar $PodeFixar
  ${If} $PodeFixar == 0
    ${NSD_Uncheck} $CampoFixar
  ${EndIf}
FunctionEnd

Function VerificarRedeDeNovo
  Pop $0
  ${NSD_SetText} $CampoRede "Verificando a rede…"
  Call LerRede
  Call MostrarRede
FunctionEnd

Function PaginaRede
  !insertmacro MUI_HEADER_TEXT "Rede da clínica" "A TV, o totem e os outros computadores acessam o SSC pelo IP deste computador."
  Call LerRede
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 42u ""
  Pop $CampoRede
  ${NSD_CreateButton} 0 45u 80u 14u "Verificar de novo"
  Pop $0
  ${NSD_OnClick} $0 VerificarRedeDeNovo
  ${NSD_CreateCheckbox} 0 66u 100% 12u "Manter sempre este IP neste computador"
  Pop $CampoFixar
  ${If} $FixarIp == 1
    ${NSD_Check} $CampoFixar
  ${EndIf}
  ${NSD_CreateLabel} 12u 80u -12u 58u "Marque só se este computador fica sempre nesta rede (não use em notebook que sai da clínica). Reserve também este IP no roteador, para ele não ser dado a outro aparelho.$\r$\nSe a clínica trocar de roteador, use Menu Iniciar > SSC > Voltar ao IP automático."
  Pop $0
  Call MostrarRede
  nsDialogs::Show
FunctionEnd

Function PaginaRedeSair
  StrCpy $FixarIp 0
  ${If} $PodeFixar == 1
    ${NSD_GetState} $CampoFixar $FixarIp
  ${EndIf}
FunctionEnd

Function AbrirPainel
  ExecShell "open" "http://localhost:$Porta/painel/"
FunctionEnd

; Cada passo vai para a janela e para o registro em disco (com a hora)
!macro Registrar TEXTO
  DetailPrint "${TEXTO}"
  ${GetTime} "" "L" $R0 $R1 $R2 $R3 $R4 $R5 $R6
  FileWrite $Registro "$R2-$R1-$R0 $R4:$R5:$R6  ${TEXTO}$\r$\n"
!macroend

; Para o SSC anterior: serviço (versões novas) ou tarefa agendada (versões antigas, instaladas pelo .zip)
!macro PararAnterior
  ${If} ${FileExists} "$INSTDIR\ssc-servico.exe"
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" stop'
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" uninstall'
  ${EndIf}
  ; tarefa agendada das versões antigas: só mexe se existir (sem ela, o schtasks mostraria um "ERRO" no log)
  nsExec::Exec 'schtasks /Query /TN "SSC"'
  Pop $0
  ${If} $0 == 0
    nsExec::Exec 'schtasks /End /TN "SSC"'
    Pop $0
    nsExec::Exec 'schtasks /Delete /TN "SSC" /F'
    Pop $0
  ${EndIf}
  Sleep 2000
!macroend

; A versão nova (já copiada em novo\) entra no lugar da atual por renomeação: rápido e sem ficar pela metade.
; A anterior fica em app.anterior e node.anterior até a nova responder.
Function TrocarPelaVersaoNova
  StrCpy $TemAnterior 0
  RMDir /r "$INSTDIR\app.anterior"
  RMDir /r "$INSTDIR\node.anterior"
  ClearErrors
  ${If} ${FileExists} "$INSTDIR\app\*.*"
    Rename "$INSTDIR\app" "$INSTDIR\app.anterior"
    Rename "$INSTDIR\node" "$INSTDIR\node.anterior"
    StrCpy $TemAnterior 1
  ${EndIf}
  ${If} ${Errors}
    ; um arquivo preso (o Node anterior ainda saindo, antivírus): devolve o que moveu e volta a anterior ao ar
    Rename "$INSTDIR\app.anterior" "$INSTDIR\app"
    Rename "$INSTDIR\node.anterior" "$INSTDIR\node"
    RMDir /r "$INSTDIR\novo"
    !insertmacro Registrar "Não foi possível trocar a pasta do programa (arquivo em uso). A versão anterior foi mantida."
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" install'
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" start'
    FileClose $Registro
    MessageBox MB_ICONSTOP "Não foi possível trocar os arquivos do SSC (algum arquivo está em uso).$\r$\nA versão anterior continua instalada. Reinicie o computador e rode o instalador de novo." /SD IDOK
    Abort
  ${EndIf}
  Rename "$INSTDIR\novo\app" "$INSTDIR\app"
  Rename "$INSTDIR\novo\node" "$INSTDIR\node"
  CopyFiles /SILENT "$INSTDIR\novo\*.*" "$INSTDIR"
  RMDir /r "$INSTDIR\novo"
FunctionEnd

; Empilha 0 se o SSC respondeu em até 90 s, ou outro número se não
Function EsperarOSsc
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($$i = 0; $$i -lt 90; $$i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:$Porta/api/config | Out-Null; exit 0 } catch { Start-Sleep -Seconds 1 } }; exit 1"'
FunctionEnd

; A versão nova não respondeu: a anterior volta ao ar, com os mesmos dados, e a instalação para aqui
Function VoltarAVersaoAnterior
  !insertmacro Registrar "A versão ${VERSAO} não respondeu: voltando à versão anterior…"
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" stop'
  Sleep 3000
  RMDir /r "$INSTDIR\app.falhou"
  RMDir /r "$INSTDIR\node.falhou"
  Rename "$INSTDIR\app" "$INSTDIR\app.falhou"
  Rename "$INSTDIR\node" "$INSTDIR\node.falhou"
  Rename "$INSTDIR\app.anterior" "$INSTDIR\app"
  Rename "$INSTDIR\node.anterior" "$INSTDIR\node"
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" start'
  Call EsperarOSsc
  Pop $0
  ${If} $0 == 0
    !insertmacro Registrar "A versão anterior voltou e respondeu. A versão que falhou ficou em app.falhou, para o suporte."
  ${Else}
    !insertmacro Registrar "A versão anterior foi restaurada, mas ainda não respondeu. Veja $INSTDIR\dados\logs."
  ${EndIf}
  FileClose $Registro
  MessageBox MB_ICONSTOP "A versão ${VERSAO} não respondeu e a versão anterior do SSC foi restaurada, com os mesmos dados.$\r$\nO motivo está em $INSTDIR\instalacao.log e em $INSTDIR\dados\logs." /SD IDOK
  Abort
FunctionEnd

Section "SSC" SecPrincipal
  SetShellVarContext all
  SetOutPath "$INSTDIR"

  ; sem as telas (/S), porta ocupada por outro programa vira a próxima livre
  IfSilent 0 +2
    Call ConferirPortasSemPerguntar

  FileOpen $Registro "$INSTDIR\instalacao.log" a
  FileSeek $Registro 0 END
  !insertmacro Registrar "Instalação do SSC ${VERSAO} ${EDICAO} iniciada"

  ; a versão nova é montada ao lado (novo\), com a anterior ainda no ar: falta de espaço ou um antivírus param
  ; aqui, sem mexer no SSC que funciona
  !insertmacro Registrar "Preparando a versão ${VERSAO} ao lado da atual…"
  RMDir /r "$INSTDIR\novo"
  SetOutPath "$INSTDIR\novo"
  ClearErrors
  File /r "payload\*.*"
  SetOutPath "$INSTDIR"
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR\novo\node\node.exe"
    RMDir /r "$INSTDIR\novo"
    !insertmacro Registrar "Não foi possível copiar a versão nova (espaço em disco ou antivírus?). Nada foi alterado."
    FileClose $Registro
    MessageBox MB_ICONSTOP "Não foi possível copiar os arquivos da versão nova para $INSTDIR (falta de espaço ou antivírus?).$\r$\nO SSC instalado continua como estava." /SD IDOK
    Abort
  ${EndIf}

  !insertmacro Registrar "Parando a versão anterior, se houver…"
  !insertmacro PararAnterior
  Call SepararDadosAnteriores

  ; pastas criadas em C:\ deixam qualquer usuário alterar os arquivos, e o serviço roda como SYSTEM:
  ; só o sistema e administradores podem gravar; os demais usuários apenas leem
  DetailPrint "Protegendo a pasta do programa…"
  ; icacls sem log: a saída dele vem em outra página de código e os acentos sairiam trocados
  nsExec::Exec 'icacls "$INSTDIR" /setowner "*S-1-5-32-544"'
  Pop $0
  nsExec::Exec 'icacls "$INSTDIR" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-32-545:(OI)(CI)RX"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não foi possível proteger a pasta $INSTDIR (código $0). A instalação foi interrompida." /SD IDOK
    Abort
  ${EndIf}

  !insertmacro Registrar "Trocando para a versão ${VERSAO} (a pasta de dados é preservada)…"
  Call TrocarPelaVersaoNova
  Delete "$INSTDIR\Instalar.bat"
  Delete "$INSTDIR\Desinstalar.bat"
  Delete "$INSTDIR\Iniciar SSC (sem instalar).bat"
  Delete "$INSTDIR\ssc-servidor.cmd"
  Call AplicarPortas

  DetailPrint "Protegendo a pasta de dados (somente sistema e administradores)…"
  CreateDirectory "$INSTDIR\dados"
  nsExec::Exec 'icacls "$INSTDIR\dados" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F"'
  Pop $0

  ; antes de iniciar o serviço: o servidor aplica a personalização ao subir. Os valores vão por variáveis
  ; de ambiente (o processo filho as herda), sem passar nome e caminho pela linha de comando.
  DetailPrint "Aplicando a aparência escolhida…"
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_NOME_CLINICA", t "$NomeClinica") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_LOGO", t "$ArquivoLogo") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_PALETA", t "$PaletaEscolhida") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_COR_PRINCIPAL", t "$CorPrimaria") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_COR_DESTAQUE", t "$CorSecundaria") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_COR_TERCIARIA", t "$CorTerciaria") i'
  nsExec::ExecToLog '"$INSTDIR\node\node.exe" "$INSTDIR\app\server\instalacao\personalizar-na-instalacao.js" --pasta-de-dados "$INSTDIR\dados"'
  Pop $0

  ; prova do aceite dos Termos (a página "Aceito" já passou): o mesmo registro do Linux, em dados\termos-aceitos.txt
  DetailPrint "Registrando o aceite dos Termos de Licença de Uso…"
  ReadEnvStr $1 USERNAME
  StrCpy $2 "na página de aceite da instalação"
  IfSilent 0 +2
    StrCpy $2 "na instalação silenciosa (/S), sem a página de aceite"
  ; "Atualizar agora" no painel (edição AT): o servidor passa quem pediu em /ATUALIZACAO=
  ${GetParameters} $3
  ClearErrors
  ${GetOptions} $3 "/ATUALIZACAO=" $4
  ${IfNot} ${Errors}
    StrCpy $2 "no Atualizar agora do painel, pedido por $4"
  ${EndIf}
  nsExec::ExecToLog '"$INSTDIR\node\node.exe" "$INSTDIR\app\server\instalacao\registrar-aceite-dos-termos.js" --pasta-de-dados "$INSTDIR\dados" --usuario "$1" --forma "$2"'
  Pop $0

  DetailPrint 'Registrando e iniciando o serviço do Windows "SSC"…'
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" install'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não foi possível registrar o serviço do SSC (código $0).$\r$\nVeja os detalhes da instalação." /SD IDOK
    Abort
  ${EndIf}
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" start'

  DetailPrint "Liberando as portas $Porta e $PortaHttps no Firewall do Windows (só para a rede local)…"
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="SSC"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="SSC" dir=in action=allow protocol=TCP localport=$Porta,$PortaHttps remoteip=localsubnet profile=any'

  !insertmacro Registrar "Aguardando o SSC responder…"
  Call EsperarOSsc
  Pop $0
  ${If} $0 != 0
  ${AndIf} $TemAnterior == 1
    Call VoltarAVersaoAnterior
  ${ElseIf} $0 != 0
    !insertmacro Registrar "O serviço foi instalado, mas ainda não respondeu."
    MessageBox MB_ICONEXCLAMATION "O serviço do SSC foi instalado, mas ainda não respondeu.$\r$\nVeja os registros em $INSTDIR\dados\logs." /SD IDOK
  ${Else}
    !insertmacro Registrar "O SSC ${VERSAO} respondeu."
    RMDir /r "$INSTDIR\app.anterior"
    RMDir /r "$INSTDIR\node.anterior"
  ${EndIf}

  DetailPrint "Confiando no certificado HTTPS da clínica neste computador…"
  ${If} ${FileExists} "$INSTDIR\dados\https\ac.crt"
    nsExec::ExecToLog 'certutil -addstore -f Root "$INSTDIR\dados\https\ac.crt"'
  ${EndIf}

  ${If} $FixarIp == 1
    DetailPrint "Mantendo o IP $RedeIp neste computador…"
    nsExec::ExecToLog '${POWERSHELL} -File "$INSTDIR\rede.ps1" -Acao Fixar -IpEsperado $RedeIp'
    Pop $0
    ${If} $0 != 0
      MessageBox MB_ICONEXCLAMATION "O SSC foi instalado, mas não foi possível fixar o IP (código $0).$\r$\nReserve o IP no roteador. O motivo está nos detalhes da instalação." /SD IDOK
    ${EndIf}
  ${EndIf}
  ${If} $RedeIp == ""
    Call LerRede
  ${EndIf}
  ${If} $RedeIp == ""
    StrCpy $RedeIp "IP-DESTE-COMPUTADOR"
  ${EndIf}

  DetailPrint "Criando atalhos…"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:$Porta/painel/"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconIndex" "0"
  CreateDirectory "$SMPROGRAMS\SSC"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:$Porta/painel/"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$SMPROGRAMS\SSC\Certificado da clínica (HTTPS).url" "InternetShortcut" "URL" "http://localhost:$Porta/certificado/"
  CreateShortcut "$SMPROGRAMS\SSC\Voltar ao IP automático.lnk" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\rede.ps1" -Acao Automatico -Interativo' "$INSTDIR\ssc.ico"
  CreateShortcut "$SMPROGRAMS\SSC\Leia-me.lnk" "$INSTDIR\LEIA-ME.txt"
  CreateShortcut "$SMPROGRAMS\SSC\Desinstalar o SSC.lnk" "$INSTDIR\Desinstalar SSC.exe"

  ; a tarefa agendada que o "Atualizar agora" criou para rodar este instalador (só existe nesse caso)
  nsExec::Exec 'schtasks /Delete /TN "SSC-Atualizacao" /F'
  Pop $0

  DetailPrint "Registrando em Aplicativos instalados…"
  WriteUninstaller "$INSTDIR\Desinstalar SSC.exe"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayName" "SSC - Sistema de Senhas"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayVersion" "${VERSAO} ${EDICAO}"
  WriteRegStr HKLM "${CHAVE_DO_SSC}" "Edicao" "${EDICAO}"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "Publisher" "Euzébio Pereira da Silva Filho"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayIcon" "$INSTDIR\ssc.ico"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "UninstallString" '"$INSTDIR\Desinstalar SSC.exe"'
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "QuietUninstallString" '"$INSTDIR\Desinstalar SSC.exe" /S'
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoModify" 1
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoRepair" 1

  ; primeiro acesso: lê a senha inicial gerada pelo servidor (não fica em nenhum outro lugar)
  StrCpy $TextoFim "O SSC está funcionando como serviço do Windows e inicia sozinho junto com o computador.$\r$\n$\r$\nUse a senha de administrador que você já definiu.$\r$\n$\r$\nPainel: http://localhost:$Porta/painel$\r$\nNos outros aparelhos: http://$RedeIp:$Porta/painel"
  IfFileExists "$INSTDIR\dados\PRIMEIRO-ACESSO.txt" 0 fim_leitura
    ClearErrors
    FileOpen $1 "$INSTDIR\dados\PRIMEIRO-ACESSO.txt" r
    IfErrors fim_leitura
    proxima_linha:
      FileRead $1 $2
      IfErrors fecha_arquivo
      StrCpy $3 $2 15
      StrCmp $3 "Senha inicial: " 0 proxima_linha
      StrCpy $4 $2 "" 15
      ${TrimNewLines} "$4" $4
      StrCpy $TextoFim "PRIMEIRO ACESSO DO ADMINISTRADOR$\r$\n$\r$\n      Usuário:   admin$\r$\n      Senha:     $4$\r$\n$\r$\nAnote esta senha. No primeiro login o sistema pede uma senha nova. Ela também está em C:\SSC\dados\PRIMEIRO-ACESSO.txt (apagado após a troca).$\r$\n$\r$\nPainel: http://localhost:$Porta/painel$\r$\nNos outros aparelhos: http://$RedeIp:$Porta/painel"
      DetailPrint "Primeiro acesso: usuário admin / senha $4"
    fecha_arquivo:
    FileClose $1
  fim_leitura:
  !insertmacro Registrar "Instalação do SSC ${VERSAO} concluída"
  FileClose $Registro
SectionEnd

Section "Uninstall"
  SetShellVarContext all
  DetailPrint "Parando e removendo o serviço…"
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" stop'
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" uninstall'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="SSC"'
  ${If} ${FileExists} "$INSTDIR\dados\rede.json"
    DetailPrint "Voltando ao IP automático…"
    nsExec::ExecToLog '${POWERSHELL} -File "$INSTDIR\rede.ps1" -Acao Automatico'
  ${EndIf}
  DetailPrint "Removendo a confiança no certificado da clínica…"
  nsExec::ExecToLog `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $$_.Subject -like '*SSC - Certificado da Cl*' } | Remove-Item"`
  Delete "$DESKTOP\SSC - Painel.url"
  RMDir /r "$SMPROGRAMS\SSC"
  DeleteRegKey HKLM "${CHAVE_DESINSTALAR}"
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\node"
  Delete "$INSTDIR\ssc-servico.exe"
  Delete "$INSTDIR\ssc-servico.xml"
  Delete "$INSTDIR\*.txt"
  Delete "$INSTDIR\*.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\ssc.ico"
  Delete "$INSTDIR\rede.ps1"
  Delete "$INSTDIR\instalacao.log"
  RMDir /r "$INSTDIR\app.anterior"
  RMDir /r "$INSTDIR\node.anterior"
  Delete "$INSTDIR\Desinstalar SSC.exe"
  ${IfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os DADOS do SSC (agenda, senhas, usuários e backups)?$\r$\n$\r$\nEscolha Não para manter os dados em $INSTDIR\dados (por exemplo, para reinstalar depois)." IDNO manter_dados
      RMDir /r "$INSTDIR\dados"
    manter_dados:
  ${EndIf}
  RMDir "$INSTDIR"
SectionEnd

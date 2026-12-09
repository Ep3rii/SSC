; SSC - instalador do Windows (NSIS). Gerado por "npm run empacotar" (scripts/empacotar.mjs).
; Instala em C:\SSC, registra o serviço do Windows "SSC" (WinSW), libera o firewall,
; confia no certificado HTTPS da clínica neste computador e mostra o primeiro acesso.
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
RequestExecutionLevel admin

!include "MUI2.nsh"
!include "TextFunc.nsh"
!include "LogicLib.nsh"

!ifndef VERSAO
  !define VERSAO "0.0.0"
!endif
!ifndef SAIDA
  !define SAIDA "SSC-Instalador-Windows.exe"
!endif
!define PORTA "3000"
!define PORTA_HTTPS "3443"
; assinatura digital (Authenticode) do instalador e do desinstalador, quando o empacotador recebe a chave
!ifdef ASSINAR
  !finalize 'sh assinar.sh "%1"' = 0
  !uninstfinalize 'sh assinar.sh "%1"' = 0
!endif
!define CHAVE_DESINSTALAR "Software\Microsoft\Windows\CurrentVersion\Uninstall\SSC"

Name "SSC - Sistema de Senhas"
Caption "Instalação do SSC ${VERSAO}"
OutFile "${SAIDA}"
InstallDir "C:\SSC"
BrandingText "SSC ${VERSAO}"
Icon "ssc.ico"
UninstallIcon "ssc.ico"
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "SSC - Sistema de Senhas de Consultórios/Clínicas"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do SSC"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "© 2026 Euzébio Pereira da Silva Filho. Todos os direitos reservados."

; o instalador é de 32 bits: Sysnative dá acesso ao PowerShell de 64 bits
!define POWERSHELL '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass'

Var TextoFim
Var RedeIp
Var RedeNome
Var RedeGateway
Var RedeSituacao
Var PodeFixar
Var FixarIp
Var CampoRede
Var CampoFixar
Var NomeClinica
Var ArquivoLogo
Var PaletaEscolhida
Var CampoNome
Var CampoLogo
Var CampoPaleta

!define MUI_ICON "ssc.ico"
!define MUI_UNICON "ssc.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Instalação do SSC ${VERSAO}"
!define MUI_WELCOMEPAGE_TEXT "Este assistente instala o SSC - Sistema de Senhas de Consultórios/Clínicas neste computador, que será o servidor da clínica.$\r$\n$\r$\nO SSC é instalado em C:\SSC e passa a funcionar como um serviço do Windows: inicia sozinho junto com o computador, mesmo sem ninguém logado.$\r$\n$\r$\nSe o SSC já estiver instalado, ele será atualizado e os dados serão mantidos."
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
Page custom PaginaAparencia PaginaAparenciaSair
Page custom PaginaRede PaginaRedeSair
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

; ---------- aparência: nome, logo e paleta (tudo opcional; em branco mantém o atual) ----------
; Os valores vão para app\server\instalacao\personalizar-na-instalacao.js, que confere e grava para o servidor.
!define NAO_MUDAR_PALETA "Não mudar"

Function PaginaAparencia
  !insertmacro MUI_HEADER_TEXT "Aparência da clínica" "Nome, logo e cores do painel, da TV e do totem. Tudo é opcional e pode ser mudado depois no painel."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 10u "Nome da clínica (em branco mantém o atual)"
  Pop $0
  ${NSD_CreateText} 0 12u 100% 13u "$NomeClinica"
  Pop $CampoNome
  ${NSD_CreateLabel} 0 33u 100% 10u "Logo da clínica: PNG, JPEG, WebP ou SVG, até 1 MB (opcional)"
  Pop $0
  ${NSD_CreateText} 0 45u -66u 13u "$ArquivoLogo"
  Pop $CampoLogo
  ${NSD_CreateBrowseButton} -62u 44u 62u 15u "Procurar…"
  Pop $0
  ${NSD_OnClick} $0 EscolherLogo
  ${NSD_CreateLabel} 0 66u 100% 10u "Paleta de cores"
  Pop $0
  ${NSD_CreateDropList} 0 78u 55% 90u ""
  Pop $CampoPaleta
  ${NSD_CB_AddString} $CampoPaleta "${NAO_MUDAR_PALETA}"
  ${NSD_CB_AddString} $CampoPaleta "SSC (padrão)"
  ${NSD_CB_AddString} $CampoPaleta "Oceano"
  ${NSD_CB_AddString} $CampoPaleta "Verde saúde"
  ${NSD_CB_AddString} $CampoPaleta "Vinho"
  ${NSD_CB_AddString} $CampoPaleta "Grafite"
  ${NSD_CB_AddString} $CampoPaleta "Violeta"
  ${NSD_CB_AddString} $CampoPaleta "Terracota"
  ${If} $PaletaEscolhida == ""
    ${NSD_CB_SelectString} $CampoPaleta "${NAO_MUDAR_PALETA}"
  ${Else}
    ${NSD_CB_SelectString} $CampoPaleta $PaletaEscolhida
  ${EndIf}
  ${NSD_CreateLabel} 0 100u 100% 30u "As cores de cada paleta foram escolhidas para manter tudo legível. Para usar as cores exatas da clínica, escolha a paleta Personalizada no painel: Configurações > Aparência."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function EscolherLogo
  Pop $0
  nsDialogs::SelectFileDialog open "" "Imagens (PNG, JPEG, WebP, SVG)|*.png;*.jpg;*.jpeg;*.webp;*.svg"
  Pop $0
  ${If} $0 != ""
    ${NSD_SetText} $CampoLogo $0
  ${EndIf}
FunctionEnd

Function PaginaAparenciaSair
  ${NSD_GetText} $CampoNome $NomeClinica
  ${NSD_GetText} $CampoLogo $ArquivoLogo
  ${NSD_GetText} $CampoPaleta $PaletaEscolhida
  ${If} $PaletaEscolhida == "${NAO_MUDAR_PALETA}"
    StrCpy $PaletaEscolhida ""
  ${EndIf}
  ${If} $ArquivoLogo != ""
  ${AndIfNot} ${FileExists} "$ArquivoLogo"
    MessageBox MB_ICONEXCLAMATION "Arquivo do logo não encontrado:$\r$\n$ArquivoLogo$\r$\n$\r$\nEscolha outro arquivo ou deixe o campo em branco."
    Abort
  ${EndIf}
FunctionEnd

; ---------- rede: mostra o IP atual e oferece mantê-lo fixo (desmarcado; só se hoje for automático) ----------
Function LerRede
  InitPluginsDir
  File "/oname=$PLUGINSDIR\rede.ps1" "payload\rede.ps1"
  Delete "$PLUGINSDIR\rede.ini"
  nsExec::Exec /TIMEOUT=30000 '${POWERSHELL} -File "$PLUGINSDIR\rede.ps1" -Acao Info -Saida "$PLUGINSDIR\rede.ini"'
  Pop $0
  ReadINIStr $RedeIp "$PLUGINSDIR\rede.ini" "Rede" "Ip"
  ReadINIStr $RedeNome "$PLUGINSDIR\rede.ini" "Rede" "Nome"
  ReadINIStr $RedeGateway "$PLUGINSDIR\rede.ini" "Rede" "Gateway"
  ReadINIStr $0 "$PLUGINSDIR\rede.ini" "Rede" "Dhcp"
  ReadINIStr $1 "$PLUGINSDIR\rede.ini" "Rede" "Virtual"
  ReadINIStr $2 "$PLUGINSDIR\rede.ini" "Rede" "SemFio"
  StrCpy $PodeFixar 0
  ${If} $RedeIp == ""
    StrCpy $RedeSituacao "Nenhuma rede encontrada. Conecte este computador à rede principal da clínica e clique em Verificar de novo."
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
  ExecShell "open" "http://localhost:${PORTA}/painel/"
FunctionEnd

; Para o SSC anterior: serviço (versões novas) ou tarefa agendada (versões antigas, instaladas pelo .zip)
!macro PararAnterior
  ${If} ${FileExists} "$INSTDIR\ssc-servico.exe"
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" stop'
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" uninstall'
  ${EndIf}
  nsExec::ExecToLog 'schtasks /End /TN "SSC"'
  nsExec::ExecToLog 'schtasks /Delete /TN "SSC" /F'
  Sleep 2000
!macroend

Section "SSC" SecPrincipal
  SetShellVarContext all
  SetOutPath "$INSTDIR"

  DetailPrint "Parando a versão anterior, se houver…"
  !insertmacro PararAnterior

  ; pastas criadas em C:\ deixam qualquer usuário alterar os arquivos, e o serviço roda como SYSTEM:
  ; só o sistema e administradores podem gravar; os demais usuários apenas leem
  DetailPrint "Protegendo a pasta do programa…"
  nsExec::ExecToLog 'icacls "$INSTDIR" /setowner "*S-1-5-32-544"'
  nsExec::ExecToLog 'icacls "$INSTDIR" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-32-545:(OI)(CI)RX"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não foi possível proteger a pasta $INSTDIR (código $0). A instalação foi interrompida." /SD IDOK
    Abort
  ${EndIf}

  DetailPrint "Copiando os arquivos (a pasta de dados é preservada)…"
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\node"
  Delete "$INSTDIR\Instalar.bat"
  Delete "$INSTDIR\Desinstalar.bat"
  Delete "$INSTDIR\Iniciar SSC (sem instalar).bat"
  Delete "$INSTDIR\ssc-servidor.cmd"
  File /r "payload\*.*"

  DetailPrint "Protegendo a pasta de dados (somente sistema e administradores)…"
  CreateDirectory "$INSTDIR\dados"
  nsExec::ExecToLog 'icacls "$INSTDIR\dados" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F"'

  ; antes de iniciar o serviço: o servidor aplica a personalização ao subir. Os valores vão por variáveis
  ; de ambiente (o processo filho as herda), sem passar nome e caminho pela linha de comando.
  DetailPrint "Aplicando a aparência escolhida…"
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_NOME_CLINICA", t "$NomeClinica") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_LOGO", t "$ArquivoLogo") i'
  System::Call 'Kernel32::SetEnvironmentVariable(t "SSC_PALETA", t "$PaletaEscolhida") i'
  nsExec::ExecToLog '"$INSTDIR\node\node.exe" "$INSTDIR\app\server\instalacao\personalizar-na-instalacao.js" --pasta-de-dados "$INSTDIR\dados"'
  Pop $0

  DetailPrint 'Registrando e iniciando o serviço do Windows "SSC"…'
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" install'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não foi possível registrar o serviço do SSC (código $0).$\r$\nVeja os detalhes da instalação." /SD IDOK
    Abort
  ${EndIf}
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" start'

  DetailPrint "Liberando as portas ${PORTA} e ${PORTA_HTTPS} no Firewall do Windows (só para a rede local)…"
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="SSC"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="SSC" dir=in action=allow protocol=TCP localport=${PORTA},${PORTA_HTTPS} remoteip=localsubnet profile=any'

  DetailPrint "Aguardando o SSC responder…"
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($$i = 0; $$i -lt 90; $$i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:${PORTA}/api/config | Out-Null; exit 0 } catch { Start-Sleep -Seconds 1 } }; exit 1"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "O serviço do SSC foi instalado, mas ainda não respondeu.$\r$\nVeja os registros em $INSTDIR\dados\logs." /SD IDOK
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
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:${PORTA}/painel/"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconIndex" "0"
  CreateDirectory "$SMPROGRAMS\SSC"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:${PORTA}/painel/"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$SMPROGRAMS\SSC\Certificado da clínica (HTTPS).url" "InternetShortcut" "URL" "http://localhost:${PORTA}/certificado/"
  CreateShortcut "$SMPROGRAMS\SSC\Voltar ao IP automático.lnk" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\rede.ps1" -Acao Automatico -Interativo' "$INSTDIR\ssc.ico"
  CreateShortcut "$SMPROGRAMS\SSC\Leia-me.lnk" "$INSTDIR\LEIA-ME.txt"
  CreateShortcut "$SMPROGRAMS\SSC\Desinstalar o SSC.lnk" "$INSTDIR\Desinstalar SSC.exe"

  DetailPrint "Registrando em Aplicativos instalados…"
  WriteUninstaller "$INSTDIR\Desinstalar SSC.exe"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayName" "SSC - Sistema de Senhas"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "Publisher" "Euzébio Pereira da Silva Filho"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayIcon" "$INSTDIR\ssc.ico"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "UninstallString" '"$INSTDIR\Desinstalar SSC.exe"'
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "QuietUninstallString" '"$INSTDIR\Desinstalar SSC.exe" /S'
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoModify" 1
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoRepair" 1

  ; primeiro acesso: lê a senha inicial gerada pelo servidor (não fica em nenhum outro lugar)
  StrCpy $TextoFim "O SSC está funcionando como serviço do Windows e inicia sozinho junto com o computador.$\r$\n$\r$\nUse a senha de administrador que você já definiu.$\r$\n$\r$\nPainel: http://localhost:${PORTA}/painel$\r$\nNos outros aparelhos: http://$RedeIp:${PORTA}/painel"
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
      StrCpy $TextoFim "PRIMEIRO ACESSO DO ADMINISTRADOR$\r$\n$\r$\n      Usuário:   admin$\r$\n      Senha:     $4$\r$\n$\r$\nAnote esta senha. No primeiro login o sistema pede uma senha nova. Ela também está em C:\SSC\dados\PRIMEIRO-ACESSO.txt (apagado após a troca).$\r$\n$\r$\nPainel: http://localhost:${PORTA}/painel$\r$\nNos outros aparelhos: http://$RedeIp:${PORTA}/painel"
      DetailPrint "Primeiro acesso: usuário admin / senha $4"
    fecha_arquivo:
    FileClose $1
  fim_leitura:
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
  Delete "$INSTDIR\Desinstalar SSC.exe"
  ${IfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os DADOS do SSC (agenda, senhas, usuários e backups)?$\r$\n$\r$\nEscolha Não para manter os dados em $INSTDIR\dados (por exemplo, para reinstalar depois)." IDNO manter_dados
      RMDir /r "$INSTDIR\dados"
    manter_dados:
  ${EndIf}
  RMDir "$INSTDIR"
SectionEnd

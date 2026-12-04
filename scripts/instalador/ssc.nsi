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

Var TextoFim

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
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function AbrirPainel
  ExecShell "open" "http://localhost:${PORTA}/painel/"
FunctionEnd

; Para o SSC anterior: serviço (versões novas) ou tarefa agendada (versões antigas, instaladas pelo .zip)
!macro PararAnterior
  IfFileExists "$INSTDIR\ssc-servico.exe" 0 +3
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" stop'
    nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" uninstall'
  nsExec::ExecToLog 'schtasks /End /TN "SSC"'
  nsExec::ExecToLog 'schtasks /Delete /TN "SSC" /F'
  Sleep 2000
!macroend

Section "SSC" SecPrincipal
  SetShellVarContext all
  SetOutPath "$INSTDIR"

  DetailPrint "Parando a versão anterior, se houver…"
  !insertmacro PararAnterior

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

  DetailPrint 'Registrando e iniciando o serviço do Windows "SSC"…'
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" install'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não foi possível registrar o serviço do SSC (código $0).$\r$\nVeja os detalhes da instalação." /SD IDOK
    Abort
  ${EndIf}
  nsExec::ExecToLog '"$INSTDIR\ssc-servico.exe" start'

  DetailPrint "Liberando as portas ${PORTA} e ${PORTA_HTTPS} no Firewall do Windows…"
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="SSC"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="SSC" dir=in action=allow protocol=TCP localport=${PORTA},${PORTA_HTTPS} profile=any'

  DetailPrint "Aguardando o SSC responder…"
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($$i = 0; $$i -lt 90; $$i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:${PORTA}/api/config | Out-Null; exit 0 } catch { Start-Sleep -Seconds 1 } }; exit 1"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "O serviço do SSC foi instalado, mas ainda não respondeu.$\r$\nVeja os registros em $INSTDIR\dados\logs." /SD IDOK
  ${EndIf}

  DetailPrint "Confiando no certificado HTTPS da clínica neste computador…"
  IfFileExists "$INSTDIR\dados\https\ac.crt" 0 +2
    nsExec::ExecToLog 'certutil -addstore -f Root "$INSTDIR\dados\https\ac.crt"'

  DetailPrint "Criando atalhos…"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:${PORTA}/painel/"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$DESKTOP\SSC - Painel.url" "InternetShortcut" "IconIndex" "0"
  CreateDirectory "$SMPROGRAMS\SSC"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "URL" "http://localhost:${PORTA}/painel/"
  WriteINIStr "$SMPROGRAMS\SSC\SSC - Painel.url" "InternetShortcut" "IconFile" "$INSTDIR\ssc.ico"
  WriteINIStr "$SMPROGRAMS\SSC\Certificado da clínica (HTTPS).url" "InternetShortcut" "URL" "http://localhost:${PORTA}/certificado/"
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
  StrCpy $TextoFim "O SSC está funcionando como serviço do Windows e inicia sozinho junto com o computador.$\r$\n$\r$\nUse a senha de administrador que você já definiu.$\r$\n$\r$\nPainel: http://localhost:${PORTA}/painel$\r$\nNos outros aparelhos: http://IP-DESTE-COMPUTADOR:${PORTA}/painel"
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
      StrCpy $TextoFim "PRIMEIRO ACESSO DO ADMINISTRADOR$\r$\n$\r$\n      Usuário:   admin$\r$\n      Senha:     $4$\r$\n$\r$\nAnote esta senha. No primeiro login o sistema pede uma senha nova. Ela também está em C:\SSC\dados\PRIMEIRO-ACESSO.txt (apagado após a troca).$\r$\n$\r$\nPainel: http://localhost:${PORTA}/painel$\r$\nNos outros aparelhos: http://IP-DESTE-COMPUTADOR:${PORTA}/painel"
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
  Delete "$INSTDIR\Desinstalar SSC.exe"
  ${IfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os DADOS do SSC (agenda, senhas, usuários e backups)?$\r$\n$\r$\nEscolha Não para manter os dados em $INSTDIR\dados (por exemplo, para reinstalar depois)." IDNO manter_dados
      RMDir /r "$INSTDIR\dados"
    manter_dados:
  ${EndIf}
  RMDir "$INSTDIR"
SectionEnd

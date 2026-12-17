; SSC Impressão do Totem - instalador do Windows (NSIS). Gerado por "npm run empacotar".
; Instala em C:\SSC-Impressao e registra o serviço "SSC-Impressao" (WinSW), que acha o servidor do SSC na rede
; e imprime as senhas do totem na impressora deste computador. Não abre porta nenhuma: só chama o servidor.
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
RequestExecutionLevel admin

!include "MUI2.nsh"
!include "LogicLib.nsh"

!ifndef VERSAO
  !define VERSAO "0.0.0"
!endif
!ifndef SAIDA
  !define SAIDA "SSC-Impressao-do-Totem-Windows-${VERSAO}.exe"
!endif
!ifdef ASSINAR
  !finalize 'sh assinar.sh "%1"' = 0
  !uninstfinalize 'sh assinar.sh "%1"' = 0
!endif
!define CHAVE_DESINSTALAR "Software\Microsoft\Windows\CurrentVersion\Uninstall\SSC-Impressao"

Name "SSC - Impressão do Totem"
Caption "Instalação do SSC Impressão do Totem ${VERSAO}"
OutFile "${SAIDA}"
InstallDir "C:\SSC-Impressao"
BrandingText "SSC Impressão do Totem ${VERSAO}"
Icon "ssc.ico"
UninstallIcon "ssc.ico"
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "SSC - Impressão do Totem"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do programa de impressão do totem do SSC"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "© 2026 Euzébio Pereira da Silva Filho. Todos os direitos reservados."

Var NomeDoComputador

!define MUI_ICON "ssc.ico"
!define MUI_UNICON "ssc.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "SSC Impressão do Totem ${VERSAO}"
!define MUI_WELCOMEPAGE_TEXT "Instale este programa no computador do totem, o que tem a impressora de senhas ligada (USB ou instalada no Windows).$\r$\n$\r$\nEle funciona como um serviço do Windows: inicia sozinho com o computador, acha o servidor do SSC na rede e imprime as senhas sem janela de impressão, no tamanho exato do papel.$\r$\n$\r$\nNão instale no servidor do SSC, a não ser que a impressora do totem esteja ligada nele."
!define MUI_LICENSEPAGE_TEXT_TOP "Leia os Termos de Licença de Uso. Para instalar, é preciso aceitá-los."
!define MUI_LICENSEPAGE_BUTTON "Aceito"
!define MUI_FINISHPAGE_TITLE "Programa instalado"
!define MUI_FINISHPAGE_TEXT "Falta um passo, no painel do SSC:$\r$\n$\r$\nConfigurações › Impressoras do totem › Computadores do totem: o computador $\"$NomeDoComputador$\" aparece em alguns segundos. Clique em Aprovar e escolha a impressora e o papel.$\r$\n$\r$\nEm Configurações › Totem, deixe a Impressão da senha em $\"Pelo SSC$\"."
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "termos.txt"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ReadEnvStr $NomeDoComputador "COMPUTERNAME"
FunctionEnd

Section "SSC Impressão do Totem" SecPrincipal
  SetShellVarContext all
  SetOutPath "$INSTDIR"
  ${If} ${FileExists} "$INSTDIR\ssc-impressao-servico.exe"
    DetailPrint "Parando o programa anterior…"
    nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" stop'
    nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" uninstall'
  ${EndIf}
  ; o serviço roda como SYSTEM: só administradores podem trocar os arquivos que ele executa
  nsExec::Exec 'icacls "$INSTDIR" /setowner "*S-1-5-32-544"'
  nsExec::Exec 'icacls "$INSTDIR" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-32-545:(OI)(CI)RX"'
  RMDir /r "$INSTDIR\programa"
  RMDir /r "$INSTDIR\node"
  File /r "payload\*.*"
  CreateDirectory "$INSTDIR\dados"
  ; o segredo deste computador fica em dados: nem os usuários comuns leem
  nsExec::Exec 'icacls "$INSTDIR\dados" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F"'

  DetailPrint "Registrando o serviço SSC-Impressao…"
  nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" install'
  nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" start'

  WriteUninstaller "$INSTDIR\Desinstalar SSC Impressao.exe"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayName" "SSC - Impressão do Totem"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "Publisher" "Euzébio Pereira da Silva Filho"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "DisplayIcon" "$INSTDIR\ssc.ico"
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "UninstallString" '"$INSTDIR\Desinstalar SSC Impressao.exe"'
  WriteRegStr HKLM "${CHAVE_DESINSTALAR}" "QuietUninstallString" '"$INSTDIR\Desinstalar SSC Impressao.exe" /S'
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoModify" 1
  WriteRegDWORD HKLM "${CHAVE_DESINSTALAR}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" stop'
  nsExec::ExecToLog '"$INSTDIR\ssc-impressao-servico.exe" uninstall'
  RMDir /r "$INSTDIR\programa"
  RMDir /r "$INSTDIR\node"
  RMDir /r "$INSTDIR\dados"
  Delete "$INSTDIR\ssc-impressao-servico.exe"
  Delete "$INSTDIR\ssc-impressao-servico.xml"
  Delete "$INSTDIR\*.txt"
  Delete "$INSTDIR\*.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\ssc.ico"
  Delete "$INSTDIR\Desinstalar SSC Impressao.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${CHAVE_DESINSTALAR}"
SectionEnd

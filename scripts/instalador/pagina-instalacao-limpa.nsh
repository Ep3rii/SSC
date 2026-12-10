; SSC - página "Instalação limpa" do instalador do Windows (incluída por ssc.nsi).
; Só aparece quando o SSC já tem dados neste computador. Vem desmarcada: o padrão é atualizar mantendo os dados.
; Marcada (e confirmada), a pasta de dados atual não é apagada: vira dados-antes-da-instalacao-limpa-AAAAMMDD-HHMMSS
; e o SSC começa do zero, com uma senha nova de administrador.

!include "FileFunc.nsh"

Var InstalacaoLimpa
Var CampoInstalacaoLimpa

Function PaginaInstalacaoLimpa
  ${IfNot} ${FileExists} "$INSTDIR\dados\*.*"
    StrCpy $InstalacaoLimpa 0
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Dados do SSC" "O SSC já está instalado neste computador. Escolha o que fazer com os dados."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 30u "Por padrão, o SSC é atualizado e os dados são mantidos: agenda, senhas, cadastros, usuários, configurações e backups."
  Pop $0
  ${NSD_CreateCheckbox} 0 36u 100% 12u "Instalação limpa (começar do zero, sem os dados atuais)"
  Pop $CampoInstalacaoLimpa
  ${If} $InstalacaoLimpa == 1
    ${NSD_Check} $CampoInstalacaoLimpa
  ${EndIf}
  ${NSD_CreateLabel} 12u 52u -12u 50u "Os dados atuais não são apagados: ficam guardados em $INSTDIR\dados-antes-da-instalacao-limpa-(data e hora).$\r$\n$\r$\nO SSC começa sem nenhum cadastro e com uma senha nova de administrador, mostrada no fim da instalação."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function PaginaInstalacaoLimpaSair
  ${NSD_GetState} $CampoInstalacaoLimpa $0
  ${If} $0 != ${BST_CHECKED}
    StrCpy $InstalacaoLimpa 0
    Return
  ${EndIf}
  MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Confirma a instalação limpa?$\r$\n$\r$\nO SSC vai começar sem nenhum dado. Os dados atuais ficam guardados em $INSTDIR\dados-antes-da-instalacao-limpa-(data e hora)." IDYES confirmada
    ${NSD_Uncheck} $CampoInstalacaoLimpa
    StrCpy $InstalacaoLimpa 0
    Abort
  confirmada:
  StrCpy $InstalacaoLimpa 1
FunctionEnd

; Com o SSC parado. O rede.json segue para a pasta nova: ele diz ao desinstalador que o IP foi fixado neste computador.
Function SepararDadosAnteriores
  ${If} $InstalacaoLimpa != 1
    Return
  ${EndIf}
  ${GetTime} "" "L" $0 $1 $2 $3 $4 $5 $6
  StrCpy $R9 "$INSTDIR\dados-antes-da-instalacao-limpa-$2$1$0-$4$5$6"
  DetailPrint "Instalação limpa: guardando os dados atuais em $R9…"
  ClearErrors
  Rename "$INSTDIR\dados" "$R9"
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "Não foi possível guardar a pasta $INSTDIR\dados em $R9 (algum programa pode estar com um arquivo dela aberto). Nada foi alterado nos dados; a instalação foi interrompida." /SD IDOK
    Abort
  ${EndIf}
  CreateDirectory "$INSTDIR\dados"
  ${If} ${FileExists} "$R9\rede.json"
    CopyFiles /SILENT "$R9\rede.json" "$INSTDIR\dados"
  ${EndIf}
FunctionEnd

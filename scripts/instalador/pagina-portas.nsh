; SSC - página "Portas do SSC" do instalador do Windows (incluída por ssc.nsi).
; As portas vêm preenchidas (3000 e 3443, ou as de antes numa atualização), mas podem ser trocadas.
; Porta ocupada por outro programa: o instalador sugere a próxima livre (e, sem telas, /S, assume sozinho).
; A conferência é o rede.ps1 -Acao Porta (só leitura).

!define PORTA_PADRAO "3000"
!define PORTA_HTTPS_PADRAO "3443"
!define CHAVE_DO_SSC "Software\SSC"

Var Porta
Var PortaHttps
Var PortaAnterior
Var PortaHttpsAnterior
Var CampoPorta
Var CampoPortaHttps

; Numa atualização, as portas de antes (a TV, o totem e os atalhos já usam elas).
Function LerPortasAnteriores
  ReadRegStr $PortaAnterior HKLM "${CHAVE_DO_SSC}" "Porta"
  ReadRegStr $PortaHttpsAnterior HKLM "${CHAVE_DO_SSC}" "PortaHttps"
  ; versões antes desta guardavam as portas fixas: se o SSC já está instalado, eram 3000 e 3443
  ${If} $PortaAnterior == ""
  ${AndIf} ${FileExists} "$INSTDIR\ssc-servico.exe"
    StrCpy $PortaAnterior "${PORTA_PADRAO}"
    StrCpy $PortaHttpsAnterior "${PORTA_HTTPS_PADRAO}"
  ${EndIf}
  StrCpy $Porta $PortaAnterior
  StrCpy $PortaHttps $PortaHttpsAnterior
  ${If} $Porta == ""
    StrCpy $Porta "${PORTA_PADRAO}"
  ${EndIf}
  ${If} $PortaHttps == ""
    StrCpy $PortaHttps "${PORTA_HTTPS_PADRAO}"
  ${EndIf}
FunctionEnd

Function PaginaPortas
  !insertmacro MUI_HEADER_TEXT "Portas do SSC" "A TV, o totem e os outros computadores abrem o SSC pelo endereço http://IP:PORTA."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 10u "Porta das telas (HTTP)"
  Pop $0
  ${NSD_CreateNumber} 0 11u 30% 13u "$Porta"
  Pop $CampoPorta
  ${NSD_CreateLabel} 0 32u 100% 10u "Porta do endereço seguro (HTTPS e app instalável)"
  Pop $0
  ${NSD_CreateNumber} 0 43u 30% 13u "$PortaHttps"
  Pop $CampoPortaHttps
  ${NSD_Edit_SetTextLimit} $CampoPorta 5
  ${NSD_Edit_SetTextLimit} $CampoPortaHttps 5
  ${NSD_CreateLabel} 0 66u 100% 60u "Deixe como está, a não ser que outro programa já use essas portas: nesse caso, o instalador sugere outras livres.$\r$\n$\r$\nNuma atualização, mantenha as portas de antes para a TV, o totem e os atalhos continuarem funcionando."
  Pop $0
  nsDialogs::Show
FunctionEnd

; Entrada: $R0 = porta, $R1 = porta a evitar (a outra do SSC). Saída: $R2 = 1 livre, $R3 = quem usa, $R4 = próxima livre.
Function ConferirPorta
  StrCpy $R2 1
  ; numa atualização, a porta de antes é do próprio SSC, que o instalador para antes de copiar os arquivos
  ${If} $R0 == $PortaAnterior
  ${OrIf} $R0 == $PortaHttpsAnterior
    ${If} $R0 != $R1
      Return
    ${EndIf}
  ${EndIf}
  InitPluginsDir
  File "/oname=$PLUGINSDIR\rede.ps1" "payload\rede.ps1"
  Delete "$PLUGINSDIR\porta.ini"
  nsExec::Exec /TIMEOUT=60000 '${POWERSHELL} -File "$PLUGINSDIR\rede.ps1" -Acao Porta -Porta $R0 -Evitar $R1 -PastaDoSsc "$INSTDIR" -Saida "$PLUGINSDIR\porta.ini"'
  Pop $0
  ; sem resposta (PowerShell bloqueado), segue com a porta pedida: o resumo final mostra o endereço
  ReadINIStr $R2 "$PLUGINSDIR\porta.ini" "Porta" "Livre"
  ReadINIStr $R3 "$PLUGINSDIR\porta.ini" "Porta" "Processo"
  ReadINIStr $R4 "$PLUGINSDIR\porta.ini" "Porta" "Sugestao"
  ${If} $R2 == ""
    StrCpy $R2 1
  ${EndIf}
FunctionEnd

; Entrada: $R0 = texto digitado, $R5 = nome do campo. Fora de 1 a 65535: avisa e fica na página.
!macro ExigirNumeroDePorta Valor Nome
  IntOp $R0 ${Valor} + 0
  ${If} "$R0" != "${Valor}"
  ${OrIf} $R0 < 1
  ${OrIf} $R0 > 65535
    MessageBox MB_ICONEXCLAMATION "${Nome} inválida: $\"${Valor}$\". Use um número de 1 a 65535 (ex.: 3000)."
    Abort
  ${EndIf}
!macroend

; Porta ocupada: oferece a próxima livre; o campo muda e a página continua aberta para conferir.
!macro OferecerPortaLivre Variavel Campo
  ${If} $R2 != 1
    MessageBox MB_ICONQUESTION|MB_YESNO "A porta $R0 já está em uso por $R3.$\r$\n$\r$\nUsar a porta $R4?" IDNO +3
    StrCpy ${Variavel} $R4
    ${NSD_SetText} ${Campo} $R4
    Abort
  ${EndIf}
!macroend

Function PaginaPortasSair
  ${NSD_GetText} $CampoPorta $Porta
  ${NSD_GetText} $CampoPortaHttps $PortaHttps
  !insertmacro ExigirNumeroDePorta $Porta "Porta das telas"
  !insertmacro ExigirNumeroDePorta $PortaHttps "Porta do endereço seguro"
  ${If} $Porta == $PortaHttps
    MessageBox MB_ICONEXCLAMATION "As duas portas precisam ser diferentes (as duas estão em $Porta)."
    Abort
  ${EndIf}
  StrCpy $R0 $Porta
  StrCpy $R1 $PortaHttps
  Call ConferirPorta
  !insertmacro OferecerPortaLivre $Porta $CampoPorta
  StrCpy $R0 $PortaHttps
  StrCpy $R1 $Porta
  Call ConferirPorta
  !insertmacro OferecerPortaLivre $PortaHttps $CampoPortaHttps
FunctionEnd

; Instalação silenciosa (/S): sem página, a porta ocupada vira a próxima livre sem perguntar.
Function ConferirPortasSemPerguntar
  StrCpy $R0 $Porta
  StrCpy $R1 $PortaHttps
  Call ConferirPorta
  ${If} $R2 != 1
    DetailPrint "A porta $Porta já está em uso por $R3; o SSC vai usar a $R4."
    StrCpy $Porta $R4
  ${EndIf}
  StrCpy $R0 $PortaHttps
  StrCpy $R1 $Porta
  Call ConferirPorta
  ${If} $R2 != 1
    DetailPrint "A porta $PortaHttps já está em uso por $R3; o SSC vai usar a $R4."
    StrCpy $PortaHttps $R4
  ${EndIf}
FunctionEnd

; Grava as portas e a edição na configuração do serviço (ssc-servico.xml traz @PORTA@, @PORTA_HTTPS@ e @EDICAO@) e no registro.
Function AplicarPortas
  FileOpen $0 "$INSTDIR\ssc-servico.xml" r
  FileOpen $1 "$INSTDIR\ssc-servico.xml.novo" w
  ${Do}
    FileRead $0 $2
    ${If} $2 == ""
      ${ExitDo}
    ${EndIf}
    ${WordReplace} $2 "@PORTA_HTTPS@" $PortaHttps "+" $2
    ${WordReplace} $2 "@PORTA@" $Porta "+" $2
    ${WordReplace} $2 "@EDICAO@" "${EDICAO}" "+" $2
    FileWrite $1 $2
  ${Loop}
  FileClose $0
  FileClose $1
  Delete "$INSTDIR\ssc-servico.xml"
  Rename "$INSTDIR\ssc-servico.xml.novo" "$INSTDIR\ssc-servico.xml"
  WriteRegStr HKLM "${CHAVE_DO_SSC}" "Porta" $Porta
  WriteRegStr HKLM "${CHAVE_DO_SSC}" "PortaHttps" $PortaHttps
FunctionEnd

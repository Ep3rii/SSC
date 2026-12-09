; SSC - página "Aparência da clínica" do instalador do Windows (incluída por ssc.nsi).
; Nome, logo e paleta: tudo opcional; em branco mantém o atual. A paleta Personalizada pede as três cores
; (primária, secundária e terciária) no formato #RRGGBB. Os valores vão para
; app\server\instalacao\personalizar-na-instalacao.js, que confere de novo e grava para o servidor.

!define NAO_MUDAR_PALETA "Não mudar"
!define PALETA_PERSONALIZADA "Personalizada"
; NSIS compara texto sem diferenciar maiúsculas: "a" a "f" também valem
!define DIGITOS_HEX "0123456789ABCDEF"

Var NomeClinica
Var ArquivoLogo
Var PaletaEscolhida
Var CorPrimaria
Var CorSecundaria
Var CorTerciaria
Var CampoNome
Var CampoLogo
Var CampoPaleta
Var CampoPrimaria
Var CampoSecundaria
Var CampoTerciaria

Function PaginaAparencia
  !insertmacro MUI_HEADER_TEXT "Aparência da clínica" "Nome, logo e cores do painel, da TV e do totem. Tudo é opcional e pode ser mudado depois no painel."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 10u "Nome da clínica (em branco mantém o atual)"
  Pop $0
  ${NSD_CreateText} 0 11u 100% 13u "$NomeClinica"
  Pop $CampoNome
  ${NSD_CreateLabel} 0 29u 100% 10u "Logo da clínica: PNG, JPEG, WebP ou SVG, até 1 MB (opcional)"
  Pop $0
  ${NSD_CreateText} 0 40u -66u 13u "$ArquivoLogo"
  Pop $CampoLogo
  ${NSD_CreateBrowseButton} -62u 39u 62u 15u "Procurar…"
  Pop $0
  ${NSD_OnClick} $0 EscolherLogo
  ${NSD_CreateLabel} 0 58u 100% 10u "Paleta de cores"
  Pop $0
  ${NSD_CreateDropList} 0 69u 55% 100u ""
  Pop $CampoPaleta
  ${NSD_CB_AddString} $CampoPaleta "${NAO_MUDAR_PALETA}"
  ${NSD_CB_AddString} $CampoPaleta "SSC (padrão)"
  ${NSD_CB_AddString} $CampoPaleta "Oceano"
  ${NSD_CB_AddString} $CampoPaleta "Verde saúde"
  ${NSD_CB_AddString} $CampoPaleta "Vinho"
  ${NSD_CB_AddString} $CampoPaleta "Grafite"
  ${NSD_CB_AddString} $CampoPaleta "Violeta"
  ${NSD_CB_AddString} $CampoPaleta "Terracota"
  ${NSD_CB_AddString} $CampoPaleta "${PALETA_PERSONALIZADA}"
  ${If} $PaletaEscolhida == ""
    ${NSD_CB_SelectString} $CampoPaleta "${NAO_MUDAR_PALETA}"
  ${Else}
    ${NSD_CB_SelectString} $CampoPaleta $PaletaEscolhida
  ${EndIf}
  ${NSD_OnChange} $CampoPaleta AoMudarPaleta
  Call CriarCamposDeCor
  Call LiberarCamposDeCor
  ${NSD_CreateLabel} 0 120u 100% 20u "Personalizada: primária para textos e menu, secundária para botões e senha preferencial, terciária para chamadas e senha normal. Cores difíceis de ler são escurecidas automaticamente."
  Pop $0
  nsDialogs::Show
FunctionEnd

; três colunas: rótulo e campo #RRGGBB, já com as cores do SSC para servir de ponto de partida
Function CriarCamposDeCor
  ${If} $CorPrimaria == ""
    StrCpy $CorPrimaria "#0B2A4A"
    StrCpy $CorSecundaria "#0FA08A"
    StrCpy $CorTerciaria "#1F5FD6"
  ${EndIf}
  ${NSD_CreateLabel} 0 88u 31% 10u "Cor primária"
  Pop $0
  ${NSD_CreateText} 0 99u 31% 13u "$CorPrimaria"
  Pop $CampoPrimaria
  ${NSD_CreateLabel} 34% 88u 31% 10u "Cor secundária"
  Pop $0
  ${NSD_CreateText} 34% 99u 31% 13u "$CorSecundaria"
  Pop $CampoSecundaria
  ${NSD_CreateLabel} 68% 88u 32% 10u "Cor terciária"
  Pop $0
  ${NSD_CreateText} 68% 99u 32% 13u "$CorTerciaria"
  Pop $CampoTerciaria
  ${NSD_Edit_SetTextLimit} $CampoPrimaria 7
  ${NSD_Edit_SetTextLimit} $CampoSecundaria 7
  ${NSD_Edit_SetTextLimit} $CampoTerciaria 7
FunctionEnd

Function AoMudarPaleta
  Pop $0
  Call LiberarCamposDeCor
FunctionEnd

; as cores só valem na paleta Personalizada: nas outras, os campos ficam desativados
Function LiberarCamposDeCor
  ${NSD_GetText} $CampoPaleta $0
  StrCpy $1 0
  ${If} $0 == "${PALETA_PERSONALIZADA}"
    StrCpy $1 1
  ${EndIf}
  EnableWindow $CampoPrimaria $1
  EnableWindow $CampoSecundaria $1
  EnableWindow $CampoTerciaria $1
FunctionEnd

Function EscolherLogo
  Pop $0
  nsDialogs::SelectFileDialog open "" "Imagens (PNG, JPEG, WebP, SVG)|*.png;*.jpg;*.jpeg;*.webp;*.svg"
  Pop $0
  ${If} $0 != ""
    ${NSD_SetText} $CampoLogo $0
  ${EndIf}
FunctionEnd

; Entrada: $R0 = texto da cor. Saída: $R1 = 1 se for #RRGGBB, 0 se não.
Function CorEhValida
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  StrCpy $R1 0
  StrLen $R2 $R0
  StrCmp $R2 7 0 fim
  StrCpy $R3 $R0 1
  StrCmp $R3 "#" 0 fim
  StrCpy $R2 1
  proximo:
    IntCmp $R2 7 valida
    StrCpy $R3 $R0 1 $R2
    StrCpy $R4 0
    procura:
      StrCpy $R5 "${DIGITOS_HEX}" 1 $R4
      StrCmp $R5 "" fim
      StrCmp $R5 $R3 achou
      IntOp $R4 $R4 + 1
      Goto procura
    achou:
    IntOp $R2 $R2 + 1
    Goto proximo
  valida:
  StrCpy $R1 1
  fim:
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
FunctionEnd

; Cor fora do formato: avisa e fica na página (o Abort de uma função de saída não deixa avançar).
!macro ExigirCorValida Cor Nome
  StrCpy $R0 "${Cor}"
  Call CorEhValida
  ${If} $R1 != 1
    MessageBox MB_ICONEXCLAMATION "${Nome} inválida: $\"${Cor}$\".$\r$\n$\r$\nUse o formato #RRGGBB, por exemplo #1F5FD6 (copie o código de cor do manual da marca da clínica)."
    Abort
  ${EndIf}
!macroend

Function PaginaAparenciaSair
  ${NSD_GetText} $CampoNome $NomeClinica
  ${NSD_GetText} $CampoLogo $ArquivoLogo
  ${NSD_GetText} $CampoPaleta $PaletaEscolhida
  ${NSD_GetText} $CampoPrimaria $CorPrimaria
  ${NSD_GetText} $CampoSecundaria $CorSecundaria
  ${NSD_GetText} $CampoTerciaria $CorTerciaria
  ${If} $PaletaEscolhida == "${NAO_MUDAR_PALETA}"
    StrCpy $PaletaEscolhida ""
  ${EndIf}
  ${If} $PaletaEscolhida == "${PALETA_PERSONALIZADA}"
    !insertmacro ExigirCorValida $CorPrimaria "Cor primária"
    !insertmacro ExigirCorValida $CorSecundaria "Cor secundária"
    !insertmacro ExigirCorValida $CorTerciaria "Cor terciária"
  ${EndIf}
  ${If} $ArquivoLogo != ""
  ${AndIfNot} ${FileExists} "$ArquivoLogo"
    MessageBox MB_ICONEXCLAMATION "Arquivo do logo não encontrado:$\r$\n$ArquivoLogo$\r$\n$\r$\nEscolha outro arquivo ou deixe o campo em branco."
    Abort
  ${EndIf}
FunctionEnd

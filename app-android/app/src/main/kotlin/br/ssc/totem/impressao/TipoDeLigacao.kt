package br.ssc.totem.impressao

/** Por onde a impressora chega ao tablet; o rótulo abre o nome dela no painel ("Bluetooth · MPT-II"). */
enum class TipoDeLigacao(val rotulo: String) { BLUETOOTH("Bluetooth"), USB("USB"), REDE("Rede") }

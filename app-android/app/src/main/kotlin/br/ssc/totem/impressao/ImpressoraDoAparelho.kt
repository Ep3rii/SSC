package br.ssc.totem.impressao

/**
 * Uma impressora que o tablet alcança. [nome] é o que o painel mostra e o que volta em cada senha para imprimir;
 * [chave] identifica a impressora no app (a linguagem escolhida fica guardada por ela); [endereco]: o MAC do
 * Bluetooth, "fabricante:produto" do USB ou "ip:porta" da rede.
 */
data class ImpressoraDoAparelho(val chave: String, val nome: String, val ligacao: TipoDeLigacao, val endereco: String)

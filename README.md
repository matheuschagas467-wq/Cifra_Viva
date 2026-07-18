# Cifra Viva

Sistema web que identifica o acorde tocado (violão, piano ou qualquer instrumento harmônico)
e monta a cifra da música automaticamente. Tem dois modos:

- **Microfone em tempo real** — escuta ao vivo e vai montando a cifra acorde por acorde.
- **Upload de arquivo de áudio** — decodifica um .mp3/.wav/.m4a inteiro e gera a cifra completa
  de uma vez, já com o tempo (em segundos) de cada troca de acorde.

Roda 100% no navegador. Nenhum áudio é enviado a servidor nenhum — tudo é processado
localmente com a Web Audio API (modo microfone) ou com uma FFT própria em JavaScript
(modo arquivo).

## Interface

- **Indicador "AO VIVO"** com ponto pulsando e **medidor de nível** do microfone — feedback
  imediato de que o áudio está realmente chegando, mesmo antes de qualquer acorde ser
  reconhecido.
- **Percentual de estabilidade** ao lado do nome do acorde: mostra o quão "sólida" foi a
  detecção na janela de frames mais recente.
- **Configurações** (ícone de engrenagem): vocabulário de acordes e sensibilidade ficam num
  modal separado, fora do fluxo principal.
- **Sessões salvas**: "Salvar sessão" grava a cifra atual no navegador (localStorage, nada sai
  do aparelho) com um nome à sua escolha. Dá pra recarregar, baixar em `.txt` ou apagar
  qualquer sessão depois, na lista "Sessões salvas".
- **Baixar .txt**: além de copiar, também dá pra baixar a cifra da sessão atual como arquivo.
- **Notificações (toasts)** confirmam ações (copiado, salvo, erro) sem interromper o fluxo.
- Interface responsiva (funciona em celular), com estados de foco visíveis para navegação por
  teclado e respeito à preferência de movimento reduzido do sistema operacional.

## Como usar

> **Importante:** este projeto é composto por vários arquivos (`index.html`, a pasta `css/` e
> a pasta `js/`) que precisam ficar juntos, na mesma estrutura de pastas. Baixe o `.zip` do
> projeto e extraia tudo antes de abrir — se `index.html` for aberto sozinho, sem as pastas
> `css/` e `js/` do lado, a página abre em branco/sem estilo e nenhum botão funciona, porque o
> navegador não encontra o CSS nem o JavaScript.

1. Extraia o `.zip` em uma pasta e abra `index.html` num navegador (Chrome ou Edge
   recomendados — melhor suporte a Web Audio API).
   - Não dá para abrir com duplo clique direto do arquivo em alguns navegadores por causa da
     política de permissão de microfone. Se o `getUserMedia` falhar, rode um servidor local:
     ```bash
     cd cifra-viva
     python3 -m http.server 8080
     ```
     e acesse `http://localhost:8080`.

2. **Modo microfone**: clique em **"Iniciar captação"**, autorize o uso do microfone e toque
   um acorde perto dele. O nome aparece no centro da roseta e entra na cifra corrida assim
   que se estabiliza.

3. **Modo arquivo**: em "Ou envie um arquivo de áudio", escolha o arquivo e clique em
   **"Analisar arquivo"**. Uma barra de progresso acompanha a análise — músicas de alguns
   minutos levam de poucos segundos a cerca de um minuto, dependendo do aparelho.

4. Use **"Copiar cifra"** para copiar a sequência de acordes (4 por linha, formato clássico de
   cifra), ou **"Copiar com tempo"** para copiar com a marcação de segundos de cada troca.

## Como funciona (arquitetura)

```
cifra-viva/
├── index.html              estrutura da página
├── favicon.svg              ícone do app
├── css/style.css            identidade visual
└── js/
    ├── icons.js               ícones SVG inline usados nos botões
    ├── toast.js               notificações temporárias (toasts)
    ├── session-store.js       sessões salvas no localStorage
    ├── chord-library.js      dicionário de acordes (fórmulas por intervalo + pesos harmônicos)
    ├── chroma-utils.js        conversão de espectro -> chroma vector (usada pelos dois modos)
    ├── fft.js                 FFT radix-2 própria, usada só no modo arquivo
    ├── audio-engine.js        captura do microfone ao vivo (usa o AnalyserNode do navegador)
    ├── file-analyzer.js       decodifica e varre um arquivo de áudio inteiro, offline
    ├── chord-detector.js      comparação de padrões (similaridade de cosseno) + estabilização
    ├── cifra-engine.js        montagem da cifra e exportação
    └── app.js                 interface, loop de renderização e toda a orquestração da UI
```

**1. Captura**
- *Microfone* (`audio-engine.js`): lido via `AnalyserNode` (FFT nativa do navegador).
- *Arquivo* (`file-analyzer.js`): o arquivo é decodificado com `decodeAudioData`, reduzido a
  mono e percorrido em janelas sobrepostas de 8192 amostras (janela de Hann + FFT própria em
  `fft.js`), processadas em lotes assíncronos para não travar a aba do navegador.

Os dois modos convergem no mesmo lugar: `chroma-utils.js` transforma o espectro de magnitude
em um **chroma vector** — 12 números, um por classe de nota (Dó, Dó#, Ré...), somando a
energia de todas as oitavas daquela nota. É a mesma ideia usada por ferramentas como o
Chordify.

**2. Detecção (`chord-detector.js`)**
O dicionário (`chord-library.js`) contém as fórmulas de intervalo de ~23 tipos de acorde
(maior, menor, sus2/4, 6, 7, maj7, m7b5, dim7, 9, 11, 13, etc.) para as 12 fundamentais —
mais de 250 combinações, cada nota do acorde com um peso harmônico (fundamental e 3ª/5ª
pesam mais que uma 9ª/11ª). Cada acorde é comparado ao chroma vector captado por
**similaridade de cosseno** (a mesma métrica usada em reconhecimento de padrões em geral),
com uma pequena penalidade de desempate para acordes mais complexos — o suficiente para não
escolher um Dó13 quando um Dó simples já explica o sinal, mas sem sobrepor evidência real de
uma extensão que esteja de fato soando.

A nota do baixo é analisada separadamente na faixa grave do espectro e usada de duas formas:
como prioridade para a fundamental do acorde (a maioria dos acordes tocados está em posição
fundamental — isso resolve ambiguidades reais, como Csus4 e Fsus2 terem exatamente as mesmas
notas) e, quando a nota mais grave realmente diverge da fundamental escolhida, para montar um
*slash chord* (ex. `C/E`, `G/B`), do jeito que inversões aparecem numa cifra real.

**3. Estabilização**
Um acorde só entra na cifra depois de se manter dominante por uma janela de frames recentes
(~150–200ms no modo microfone), evitando que ruído de ataque da corda ou transientes façam o
sistema "piscar" entre acordes errados.

## Limitações — leia antes de usar

Sou direto aqui porque isso importa para calibrar a expectativa:

- **Funciona melhor com um instrumento harmônico isolado** (violão, piano, teclado) tocando
  perto do microfone, ou uma gravação onde ele esteja em evidência. Faixas de banda completa
  (bateria, baixo, vocal, guitarra ao mesmo tempo) confundem o algoritmo — várias fontes de
  som se misturam no mesmo espectro.
- **Acordes com extensões (9ª, 11ª, 13ª) dependem de contexto que um algoritmo puramente
  espectral não enxerga.** Harmonicamente, um Dó9 contém notas que também formam outros
  acordes dependendo da tonalidade e função harmônica da música — o sistema escolhe a leitura
  mais simples que explica bem o sinal, mas o nome "correto" às vezes é uma escolha de quem
  conhece a música, não só das notas soando.
- **Inversões são inferidas pela nota mais grave**, não por uma análise harmônica completa —
  funciona bem para violão/piano solo, é menos confiável com fontes ruidosas.
- **No modo arquivo**, formatos suportados dependem do navegador (mp3, wav, m4a e ogg
  costumam funcionar bem no Chrome/Edge). Arquivos muito longos (10+ minutos) levam mais
  tempo para processar, proporcionalmente.
- **Ambiente silencioso ajuda muito no modo microfone.** Ruído de fundo, eco de sala e um
  microfone de notebook de baixa qualidade reduzem a precisão. Um microfone dedicado (mesmo
  um de headset) melhora bastante o resultado.

Nada disso te impede de usar o sistema — só evita que ele pareça "quebrado" quando o que
está acontecendo é a ambiguidade natural da harmonia sendo lida por um algoritmo.

## Personalização rápida

- **Vocabulário de acordes**: o seletor "Básico / Intermediário / Completo" troca o
  dicionário usado — útil se você quiser só maior/menor para uma música mais simples.
- **Sensibilidade**: o slider ajusta o quanto o algoritmo tolera acordes mais complexos antes
  de preferir uma leitura mais simples.
- Os parâmetros `stabilityFrames`, `silenceThreshold`, `complexityPenalty` e `bassRootBonus`
  em `chord-detector.js`, e `fftSize`/`hopSize` em `file-analyzer.js`, podem ser ajustados
  diretamente no código para afinar o comportamento.

## Possíveis evoluções futuras

- Detecção de tonalidade/escala da música para desambiguar acordes homônimos (ex. Dó9 vs.
  Sol menor com baixo em Dó) usando o contexto da música inteira, não só o frame atual.
- Detecção de tempo/andamento (BPM) para alinhar a cifra com a estrutura da música (versos,
  refrão).
- Exportação em PDF com a cifra formatada.
- Separação de fontes (isolar o instrumento harmônico de baixo/bateria/vocal) para melhorar a
  precisão em gravações de banda completa.


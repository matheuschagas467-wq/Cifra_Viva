// file-analyzer.js
// Modo "upload de arquivo": em vez de escutar o microfone quadro a quadro, decodifica o
// arquivo de áudio inteiro, percorre-o em janelas sobrepostas e roda a mesma pipeline de
// detecção (chroma -> ChordDetector) usada no modo ao vivo, produzindo a cifra completa
// da música de uma só vez — com o tempo real de cada acorde dentro do áudio.

class FileAnalyzer {
  constructor({ fftSize = 8192, hopSize = 4096, minMidi = 36, maxMidi = 96, bassCutoffHz = 262 } = {}) {
    this.fftSize = fftSize; // potência de 2, exigido pela FFT
    this.hopSize = hopSize; // deslocamento entre janelas (50% de sobreposição)
    this.minMidi = minMidi;
    this.maxMidi = maxMidi;
    this.bassCutoffHz = bassCutoffHz;
  }

  async decodeFile(arrayBuffer) {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    try {
      return await audioCtx.decodeAudioData(arrayBuffer);
    } finally {
      audioCtx.close();
    }
  }

  mixToMono(audioBuffer) {
    const channels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const mono = new Float32Array(length);
    for (let ch = 0; ch < channels; ch++) {
      const data = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
    }
    return mono;
  }

  /**
   * Analisa o arquivo inteiro e escreve o resultado direto no CifraEngine fornecido.
   * `onProgress(fraction)` é chamado periodicamente (0 a 1) para atualizar a barra de progresso.
   * Processa em lotes com `setTimeout(0)` entre eles para não travar a aba do navegador em
   * músicas longas.
   */
  async analyze(arrayBuffer, detector, cifra, onProgress) {
    const audioBuffer = await this.decodeFile(arrayBuffer);
    const mono = this.mixToMono(audioBuffer);
    const sampleRate = audioBuffer.sampleRate;
    const binWidth = sampleRate / this.fftSize;
    const hannWin = hannWindow(this.fftSize);
    const half = this.fftSize / 2;

    const totalFrames = Math.max(1, Math.floor((mono.length - this.fftSize) / this.hopSize));

    detector.reset();
    cifra.begin();
    cifra.clear();

    const BATCH_SIZE = 20;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      const start = frameIdx * this.hopSize;

      const re = new Float64Array(this.fftSize);
      const im = new Float64Array(this.fftSize);
      let sumSquares = 0;

      for (let i = 0; i < this.fftSize; i++) {
        const sample = mono[start + i] || 0;
        re[i] = sample * hannWin[i];
        sumSquares += sample * sample;
      }
      const rms = Math.sqrt(sumSquares / this.fftSize);

      fftInPlace(re, im);

      const magnitudes = new Float64Array(half);
      for (let k = 0; k < half; k++) {
        magnitudes[k] = Math.hypot(re[k], im[k]);
      }

      const { chroma, bassChroma } = computeChromaFromSpectrum(magnitudes, binWidth, {
        minMidi: this.minMidi,
        maxMidi: this.maxMidi,
        bassCutoffHz: this.bassCutoffHz,
      });

      // O RMS aqui vem de amostras PCM em ponto flutuante (-1..1), na mesma escala usada
      // pelo getFloatTimeDomainData do modo ao vivo — o limiar de silêncio do detector
      // funciona igual nos dois modos.
      const stableLabel = detector.process({ chroma, bassChroma, rms });

      if (stableLabel && stableLabel !== 'N.C.') {
        const timeSeconds = start / sampleRate;
        cifra.updateAtTime(stableLabel, timeSeconds);
      }

      if (frameIdx % BATCH_SIZE === 0) {
        if (onProgress) onProgress(frameIdx / totalFrames);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    if (onProgress) onProgress(1);
  }
}

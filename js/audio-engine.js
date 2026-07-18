// audio-engine.js
// Captura o áudio do microfone e converte o espectro de frequência em um "chroma vector":
// um vetor de 12 posições que representa a energia sonora presente em cada classe de nota
// (C, C#, D...), somando todas as oitavas. É a base de qualquer sistema de reconhecimento
// harmônico (o mesmo princípio usado em ferramentas como o Chordify).

class AudioEngine {
  constructor({ fftSize = 16384, minMidi = 36, maxMidi = 96, bassCutoffHz = 262 } = {}) {
    this.fftSize = fftSize;
    this.minMidi = minMidi; // ~C2 (65 Hz) — abaixo disso é ruído/captação de mesa
    this.maxMidi = maxMidi; // ~C7 (2093 Hz) — cobre harmônicos relevantes
    this.bassCutoffHz = bassCutoffHz; // abaixo do Dó central = registro de baixo/fundamental

    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.stream = null;
    this.running = false;

    this.freqData = null;
    this.timeData = null;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = this.fftSize;
    this.analyser.smoothingTimeConstant = 0.55;

    this.source = this.audioContext.createMediaStreamSource(this.stream);
    this.source.connect(this.analyser);

    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Float32Array(this.analyser.fftSize);
    this.running = true;
  }

  stop() {
    this.running = false;
    if (this.source) this.source.disconnect();
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.audioContext) this.audioContext.close();
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.stream = null;
  }

  /**
   * Lê o frame atual do espectro e devolve o vetor de chroma (geral) e o vetor de chroma
   * restrito ao registro grave (usado para detectar a nota do baixo / inversões / slash chords).
   */
  getFrame() {
    if (!this.running || !this.analyser) return null;

    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getFloatTimeDomainData(this.timeData);

    const sampleRate = this.audioContext.sampleRate;
    const binWidth = sampleRate / this.analyser.fftSize;

    const { chroma, bassChroma } = computeChromaFromSpectrum(this.freqData, binWidth, {
      minMidi: this.minMidi,
      maxMidi: this.maxMidi,
      bassCutoffHz: this.bassCutoffHz,
    });

    // RMS do sinal no domínio do tempo — usado como "portão de silêncio"
    let sumSquares = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      sumSquares += this.timeData[i] * this.timeData[i];
    }
    const rms = Math.sqrt(sumSquares / this.timeData.length);

    return { chroma, bassChroma, rms };
  }
}

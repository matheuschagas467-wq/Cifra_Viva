// chroma-utils.js
// Função compartilhada que converte um espectro de magnitude (de onde quer que ele venha —
// AnalyserNode ao vivo ou FFT offline de um arquivo) em chroma vector + chroma do grave.
// Extraída para um módulo único para não duplicar essa lógica entre o modo microfone
// (audio-engine.js) e o modo arquivo (file-analyzer.js).

/**
 * @param {ArrayLike<number>} magnitudes - magnitudes espectrais, índice = bin de frequência
 * @param {number} binWidth - largura de cada bin em Hz (sampleRate / fftSize)
 * @param {{minMidi?:number, maxMidi?:number, bassCutoffHz?:number}} options
 */
function computeChromaFromSpectrum(
  magnitudes,
  binWidth,
  { minMidi = 36, maxMidi = 96, bassCutoffHz = 262 } = {}
) {
  const chroma = new Array(12).fill(0);
  const bassChroma = new Array(12).fill(0);

  for (let midi = minMidi; midi <= maxMidi; midi++) {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const bin = Math.round(freq / binWidth);
    if (bin < 1 || bin >= magnitudes.length) continue;

    const mag = magnitudes[bin];
    const pitchClass = ((midi % 12) + 12) % 12;
    chroma[pitchClass] += mag;

    if (freq < bassCutoffHz) {
      bassChroma[pitchClass] += mag;
    }
  }

  const maxC = Math.max(...chroma, 1e-9);
  const maxB = Math.max(...bassChroma, 1e-9);

  return {
    chroma: chroma.map((v) => v / maxC),
    bassChroma: bassChroma.map((v) => v / maxB),
  };
}

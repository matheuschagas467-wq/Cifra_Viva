// fft.js
// Implementação enxuta de FFT (Fast Fourier Transform) radix-2 iterativa, usada apenas no
// modo de análise de arquivo (o modo microfone usa o AnalyserNode nativo do navegador, que já
// tem sua própria FFT internamente). O tamanho da janela precisa ser potência de 2.

/**
 * Janela de Hann — suaviza as bordas de cada trecho de áudio antes da FFT, reduzindo
 * vazamento espectral (spectral leakage).
 */
function hannWindow(size) {
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return window;
}

/**
 * FFT radix-2 in-place (algoritmo de Cooley-Tukey). Modifica `re` e `im` diretamente.
 * `re.length` deve ser uma potência de 2.
 */
function fftInPlace(re, im) {
  const n = re.length;

  // permutação bit-reversa
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }

  // borboletas (butterflies)
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angleStep = (-2 * Math.PI) / len;
    const wR = Math.cos(angleStep);
    const wI = Math.sin(angleStep);

    for (let i = 0; i < n; i += len) {
      let curWr = 1;
      let curWi = 0;

      for (let j = 0; j < half; j++) {
        const evenIdx = i + j;
        const oddIdx = i + j + half;

        const ur = re[evenIdx];
        const ui = im[evenIdx];
        const vr = re[oddIdx] * curWr - im[oddIdx] * curWi;
        const vi = re[oddIdx] * curWi + im[oddIdx] * curWr;

        re[evenIdx] = ur + vr;
        im[evenIdx] = ui + vi;
        re[oddIdx] = ur - vr;
        im[oddIdx] = ui - vi;

        const nextWr = curWr * wR - curWi * wI;
        const nextWi = curWr * wI + curWi * wR;
        curWr = nextWr;
        curWi = nextWi;
      }
    }
  }
}

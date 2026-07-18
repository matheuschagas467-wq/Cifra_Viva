// chord-detector.js
// Compara o chroma vector captado ao vivo contra o dicionário de acordes e escolhe a melhor
// correspondência. Usa uma pontuação simples: energia explicada pelas notas do acorde menos
// uma penalidade pela energia "sobrando" (notas que não pertencem ao acorde) e pela
// complexidade do acorde (para não escolher um Do13 quando um Do simples já explica o sinal).
//
// A nota do baixo é detectada separadamente (faixa grave do espectro) para identificar
// inversões e slash chords (ex.: C/E).
//
// Para evitar "piscar" de acordes a cada frame (comum em detecção ao vivo), o resultado
// final passa por uma janela de estabilização por votação majoritária.

class ChordDetector {
  constructor({
    level = 3,
    sensitivity = 0.5,
    complexityPenalty = 0.012,
    silenceThreshold = 0.02,
    stabilityFrames = 10,
    stabilityRatio = 0.6,
    bassRootBonus = 0.06,
  } = {}) {
    this.level = level;
    this.dictionary = buildChordDictionary(level);
    this.sensitivity = sensitivity; // 0 (tolerante) – 1 (rígido)
    this.complexityPenalty = complexityPenalty;
    this.silenceThreshold = silenceThreshold;
    this.stabilityFrames = stabilityFrames;
    this.stabilityRatio = stabilityRatio;
    this.bassRootBonus = bassRootBonus;

    this.history = [];
    this.currentTones = null; // para feedback visual imediato (não estabilizado)
  }

  setLevel(level) {
    this.level = level;
    this.dictionary = buildChordDictionary(level);
  }

  /** Limpa o histórico de estabilização — usar ao começar uma nova sessão (mic ou arquivo). */
  reset() {
    this.history = [];
    this.currentTones = null;
  }

  scoreChord(chroma, chord, bassPc) {
    let dot = 0;
    let templateNormSq = 0;
    for (let i = 0; i < chord.tones.length; i++) {
      const pc = chord.tones[i];
      const w = chord.weights[i];
      dot += chroma[pc] * w;
      templateNormSq += w * w;
    }

    let chromaNormSq = 0;
    for (let pc = 0; pc < 12; pc++) chromaNormSq += chroma[pc] * chroma[pc];

    const denom = Math.sqrt(chromaNormSq) * Math.sqrt(templateNormSq) || 1e-9;
    const cosineSimilarity = dot / denom;

    // Penalidade leve de complexidade — funciona como desempate: só derruba um acorde mais
    // simples quando a similaridade já está muito próxima, nunca sobrepõe evidência real de
    // uma extensão (9ª/11ª/13ª) claramente presente no sinal.
    const penaltyFactor = 1.3 - this.sensitivity; // sensibilidade maior = penaliza menos
    const complexityCost = chord.complexity * this.complexityPenalty * penaltyFactor;

    // A maioria dos acordes tocados está em posição fundamental (a nota mais grave é a
    // própria fundamental do acorde). Isso resolve ambiguidades reais de pitch-class puro —
    // por exemplo Csus4 (C-F-G) e Fsus2 (F-G-C) têm exatamente as mesmas notas.
    const bassBonus = chord.root === bassPc ? this.bassRootBonus : 0;

    return cosineSimilarity - complexityCost + bassBonus;
  }

  bestMatch(chroma, bassPc) {
    let best = null;
    let bestScore = -Infinity;
    for (const chord of this.dictionary) {
      const score = this.scoreChord(chroma, chord, bassPc);
      if (score > bestScore) {
        bestScore = score;
        best = chord;
      }
    }
    return { chord: best, score: bestScore };
  }

  detectBassPitchClass(bassChroma) {
    let maxV = -Infinity;
    let idx = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (bassChroma[pc] > maxV) {
        maxV = bassChroma[pc];
        idx = pc;
      }
    }
    return idx;
  }

  /**
   * Processa um frame de áudio e devolve o acorde ESTABILIZADO (pode ser null se
   * ainda não houver frames suficientes ou se o sinal não for confiável).
   */
  process(frame) {
    if (!frame || frame.rms < this.silenceThreshold) {
      this.history.push(null);
      this.currentTones = null;
    } else {
      const bassPc = this.detectBassPitchClass(frame.bassChroma);
      const { chord } = this.bestMatch(frame.chroma, bassPc);
      const isSlash = bassPc !== chord.root;
      const label = isSlash ? `${chord.name}/${NOTE_NAMES[bassPc]}` : chord.name;

      this.history.push({ label });
      this.currentTones = chord.tones;
    }

    if (this.history.length > this.stabilityFrames) this.history.shift();
    return this.getStableChord();
  }

  getStableChord() {
    if (this.history.length < this.stabilityFrames) return null;

    const counts = {};
    for (const h of this.history) {
      const key = h ? h.label : 'N.C.';
      counts[key] = (counts[key] || 0) + 1;
    }

    let bestLabel = null;
    let bestCount = 0;
    for (const [label, count] of Object.entries(counts)) {
      if (count > bestCount) {
        bestCount = count;
        bestLabel = label;
      }
    }

    const ratio = bestCount / this.history.length;
    this.lastConfidence = ratio;
    if (ratio < this.stabilityRatio) return null; // ainda instável, aguarda mais frames
    return bestLabel;
  }

  /** Retorna 0–1: o quão dominante foi o último acorde estabilizado na janela recente. */
  getConfidence() {
    return this.lastConfidence || 0;
  }

  getCurrentTones() {
    return this.currentTones;
  }
}

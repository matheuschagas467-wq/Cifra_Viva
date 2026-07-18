// cifra-engine.js
// Constrói a cifra (a "partitura" de acordes) ao longo do tempo: registra cada troca de
// acorde estável com seu instante de início, e oferece exportação em texto — tanto no
// formato "cifra corrida" (4 acordes por linha, como em sites de cifra) quanto com marcação
// de tempo (linha do tempo).

class CifraEngine {
  constructor() {
    this.entries = [];
    this.startTime = null;
    this.lastLabel = null;
  }

  begin() {
    this.startTime = performance.now();
    this.entries = [];
    this.lastLabel = null;
  }

  update(label) {
    if (!label || label === 'N.C.') return;
    if (label === this.lastLabel) return;

    const elapsed = ((performance.now() - this.startTime) / 1000).toFixed(1);
    this.entries.push({ label, time: elapsed });
    this.lastLabel = label;
  }

  /**
   * Igual a update(), mas para o modo de análise de arquivo: o instante já é conhecido
   * (posição real dentro do áudio), então não depende do relógio do sistema.
   */
  updateAtTime(label, timeSeconds) {
    if (!label || label === 'N.C.') return;
    if (label === this.lastLabel) return;

    this.entries.push({ label, time: timeSeconds.toFixed(1) });
    this.lastLabel = label;
  }

  getEntries() {
    return this.entries;
  }

  /** Restaura uma sessão salva (view-only) — não altera o relógio de uma captação ao vivo. */
  loadEntries(entries) {
    this.entries = entries.map((e) => ({ ...e }));
    this.lastLabel = this.entries.length ? this.entries[this.entries.length - 1].label : null;
  }

  exportCifra() {
    const chords = this.entries.map((e) => e.label);
    const lines = [];
    for (let i = 0; i < chords.length; i += 4) {
      lines.push(chords.slice(i, i + 4).join('   '));
    }
    return lines.join('\n');
  }

  exportTimeline() {
    return this.entries.map((e) => `[${e.time}s]  ${e.label}`).join('\n');
  }

  clear() {
    this.entries = [];
    this.lastLabel = null;
  }
}

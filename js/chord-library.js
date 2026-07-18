// chord-library.js
// Vocabulário harmônico: nomes das notas e fórmulas de acordes (intervalos em semitons a partir da fundamental).
// Cada tipo de acorde tem um "level" que indica em qual modo de complexidade ele aparece:
//   1 = Básico (maior/menor)
//   2 = Intermediário (+ sus, dim, aug, 6, 7)
//   3 = Completo (+ extensões: 9, 11, 13, m7b5, dim7, add9...)

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const CHORD_TYPES = [
  { suffix: '',      intervals: [0, 4, 7],             level: 1 },
  { suffix: 'm',     intervals: [0, 3, 7],             level: 1 },
  { suffix: 'dim',   intervals: [0, 3, 6],             level: 2 },
  { suffix: 'aug',   intervals: [0, 4, 8],             level: 2 },
  { suffix: 'sus2',  intervals: [0, 2, 7],             level: 2 },
  { suffix: 'sus4',  intervals: [0, 5, 7],             level: 2 },
  { suffix: '6',     intervals: [0, 4, 7, 9],          level: 2 },
  { suffix: 'm6',    intervals: [0, 3, 7, 9],          level: 2 },
  { suffix: '7',     intervals: [0, 4, 7, 10],         level: 2 },
  { suffix: 'maj7',  intervals: [0, 4, 7, 11],         level: 2 },
  { suffix: 'm7',    intervals: [0, 3, 7, 10],         level: 2 },
  { suffix: 'm7b5',  intervals: [0, 3, 6, 10],         level: 3 },
  { suffix: 'dim7',  intervals: [0, 3, 6, 9],          level: 3 },
  { suffix: 'mMaj7', intervals: [0, 3, 7, 11],         level: 3 },
  { suffix: '7sus4', intervals: [0, 5, 7, 10],         level: 3 },
  { suffix: 'add9',  intervals: [0, 4, 7, 2],          level: 3 },
  { suffix: '9',     intervals: [0, 4, 7, 10, 2],      level: 3 },
  { suffix: 'maj9',  intervals: [0, 4, 7, 11, 2],      level: 3 },
  { suffix: 'm9',    intervals: [0, 3, 7, 10, 2],      level: 3 },
  { suffix: '11',    intervals: [0, 4, 7, 10, 2, 5],   level: 3 },
  { suffix: 'm11',   intervals: [0, 3, 7, 10, 2, 5],   level: 3 },
  { suffix: '13',    intervals: [0, 4, 7, 10, 2, 5, 9], level: 3 },
  { suffix: 'm13',   intervals: [0, 3, 7, 10, 2, 5, 9], level: 3 },
];

/**
 * Peso harmônico de cada intervalo: a fundamental e a 3ª/5ª pesam mais na identidade do
 * acorde do que uma 9ª/11ª — então uma extensão fraca no sinal não derruba facilmente o
 * acorde "base" que está claramente soando.
 */
function intervalWeight(interval) {
  if (interval === 0) return 1.0; // fundamental
  if (interval === 3 || interval === 4) return 0.95; // 3ª (m/M)
  if (interval === 6 || interval === 7 || interval === 8) return 0.9; // 5ª (dim/justa/aum)
  if (interval === 9 || interval === 10 || interval === 11) return 0.75; // 6ª/7ª
  return 0.55; // 9ª (2), 11ª (5) — extensões mais distantes
}

/**
 * Constrói o dicionário completo de acordes (fundamental x tipo) para um nível de complexidade.
 * @param {number} maxLevel - 1 (básico), 2 (intermediário) ou 3 (completo)
 * @returns {Array<{name:string, root:number, suffix:string, tones:number[], weights:number[], complexity:number}>}
 */
function buildChordDictionary(maxLevel = 3) {
  const dictionary = [];
  for (let root = 0; root < 12; root++) {
    for (const type of CHORD_TYPES) {
      if (type.level > maxLevel) continue;
      const tones = type.intervals.map((i) => (i + root) % 12);
      const weights = type.intervals.map(intervalWeight);
      dictionary.push({
        name: NOTE_NAMES[root] + type.suffix,
        root,
        suffix: type.suffix,
        tones,
        weights,
        complexity: type.intervals.length,
      });
    }
  }
  return dictionary;
}

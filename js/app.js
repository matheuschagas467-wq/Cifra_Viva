// app.js
// Orquestra os módulos (captação, detecção, cifra, sessões) e cuida de toda a interface.

const state = {
  engine: new AudioEngine(),
  detector: new ChordDetector({ level: 3 }),
  cifra: new CifraEngine(),
  fileAnalyzer: new FileAnalyzer(),
  running: false,
  analyzingFile: false,
  rafId: null,
};

const els = {
  // roseta / leitura de acorde
  startBtn: document.getElementById('startBtn'),
  chordName: document.getElementById('chordName'),
  chordConfidence: document.getElementById('chordConfidence'),
  canvas: document.getElementById('rosette'),
  statusText: document.getElementById('statusText'),
  recIndicator: document.getElementById('recIndicator'),
  levelMeterWrap: document.getElementById('levelMeterWrap'),
  levelMeterFill: document.getElementById('levelMeterFill'),

  // configurações (modal)
  settingsBtn: document.getElementById('settingsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  sensitivity: document.getElementById('sensitivitySlider'),
  sensitivityValue: document.getElementById('sensitivityValue'),
  levelSelect: document.getElementById('levelSelect'),

  // upload de arquivo
  audioFileInput: document.getElementById('audioFileInput'),
  analyzeFileBtn: document.getElementById('analyzeFileBtn'),
  fileNameDisplay: document.getElementById('fileNameDisplay'),
  fileStatusText: document.getElementById('fileStatusText'),
  progressBarWrap: document.getElementById('progressBarWrap'),
  progressFill: document.getElementById('progressFill'),

  // cifra
  cifraList: document.getElementById('cifraList'),
  saveSessionBtn: document.getElementById('saveSessionBtn'),
  saveSessionRow: document.getElementById('saveSessionRow'),
  sessionNameInput: document.getElementById('sessionNameInput'),
  confirmSaveBtn: document.getElementById('confirmSaveBtn'),
  cancelSaveBtn: document.getElementById('cancelSaveBtn'),
  copyBtn: document.getElementById('copyBtn'),
  copyTimelineBtn: document.getElementById('copyTimelineBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  clearBtn: document.getElementById('clearBtn'),

  // histórico de sessões
  historyList: document.getElementById('historyList'),
  historyCount: document.getElementById('historyCount'),

  // toasts
  toastContainer: document.getElementById('toastContainer'),
};

const toast = new ToastManager(els.toastContainer);
const ctx = els.canvas.getContext('2d');

// ---------------------------------------------------------------------------
// Ícones — preenche todo <span class="btn-icon"> com o ícone certo, por posição/contexto
// ---------------------------------------------------------------------------
function paintIcons() {
  els.startBtn.querySelector('.btn-icon').innerHTML = state.running ? icon('stop') : icon('mic');
  els.settingsBtn.querySelector('.btn-icon').innerHTML = icon('gear');
  els.analyzeFileBtn.querySelector('.btn-icon').innerHTML = icon('upload');
  document.querySelector('.file-input-label .btn-icon').innerHTML = icon('folder');
  els.saveSessionBtn.querySelector('.btn-icon').innerHTML = icon('save');
  els.copyBtn.querySelector('.btn-icon').innerHTML = icon('copy');
  els.copyTimelineBtn.querySelector('.btn-icon').innerHTML = icon('clock');
  els.downloadBtn.querySelector('.btn-icon').innerHTML = icon('download');
  els.clearBtn.querySelector('.btn-icon').innerHTML = icon('trash');
  els.closeSettingsBtn.querySelector('.btn-icon').innerHTML = icon('close');
}

// ---------------------------------------------------------------------------
// Roseta (visualizador de chroma)
// ---------------------------------------------------------------------------
function resizeCanvas() {
  const size = Math.min(els.canvas.parentElement.clientWidth || 280, 420);
  els.canvas.width = size * window.devicePixelRatio;
  els.canvas.height = size * window.devicePixelRatio;
  els.canvas.style.width = size + 'px';
  els.canvas.style.height = size + 'px';
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}

function drawRosette(chroma, activeTones) {
  const w = els.canvas.clientWidth || 280;
  const h = els.canvas.clientHeight || 280;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const rOuter = Math.max(40, Math.min(w, h) * 0.46);
  const rInner = Math.max(20, Math.min(w, h) * 0.24);

  for (let pc = 0; pc < 12; pc++) {
    const angleStart = (pc / 12) * Math.PI * 2 - Math.PI / 2 - Math.PI / 12;
    const angleEnd = angleStart + Math.PI / 6;
    const energy = chroma ? chroma[pc] : 0;
    const isActive = activeTones && activeTones.includes(pc);

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rInner + (rOuter - rInner) * Math.max(energy, 0.06), angleStart, angleEnd);
    ctx.closePath();

    ctx.fillStyle = isActive
      ? 'rgba(230, 197, 92, 0.95)'
      : `rgba(201, 162, 39, ${0.12 + energy * 0.35})`;
    ctx.fill();

    if (isActive) {
      ctx.strokeStyle = '#F2E9D8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const labelAngle = (angleStart + angleEnd) / 2;
    const lx = cx + Math.cos(labelAngle) * (rOuter + 18);
    const ly = cy + Math.sin(labelAngle) * (rOuter + 18);
    ctx.fillStyle = isActive ? '#E6C55C' : '#8A7C60';
    ctx.font = '600 12px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(NOTE_NAMES[pc], lx, ly);
  }

  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0, rInner - 6), 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(242, 233, 216, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Captação ao vivo (microfone)
// ---------------------------------------------------------------------------
async function toggleStart() {
  if (state.analyzingFile) return;

  if (!state.running) {
    try {
      await state.engine.start();
    } catch (err) {
      els.statusText.textContent =
        'Não foi possível acessar o microfone. Verifique as permissões do navegador.';
      toast.error('Permissão de microfone negada ou indisponível.');
      return;
    }
    state.cifra.begin();
    state.detector.reset();
    state.running = true;
    els.startBtn.classList.add('is-active');
    els.startBtn.querySelector('.btn-text').textContent = 'Parar captação';
    els.recIndicator.hidden = false;
    els.levelMeterWrap.hidden = false;
    els.statusText.textContent = 'Ouvindo... toque um acorde perto do microfone.';
    paintIcons();
    loop();
  } else {
    state.engine.stop();
    state.running = false;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    els.startBtn.classList.remove('is-active');
    els.startBtn.querySelector('.btn-text').textContent = 'Iniciar captação';
    els.recIndicator.hidden = true;
    els.levelMeterWrap.hidden = true;
    els.statusText.textContent = 'Parado.';
    els.chordName.textContent = '—';
    els.chordConfidence.textContent = '';
    paintIcons();
    drawRosette(null, null);
  }
}

function loop() {
  const frame = state.engine.getFrame();
  const stableLabel = state.detector.process(frame);

  if (stableLabel && stableLabel !== 'N.C.') {
    if (els.chordName.textContent !== stableLabel) {
      els.chordName.textContent = stableLabel;
      els.chordName.classList.remove('pulse');
      void els.chordName.offsetWidth; // reinicia a animação
      els.chordName.classList.add('pulse');
    }
    const confidencePct = Math.round(state.detector.getConfidence() * 100);
    els.chordConfidence.textContent = `${confidencePct}% estável`;
    state.cifra.update(stableLabel);
    renderCifra();
  } else if (frame && frame.rms < state.detector.silenceThreshold) {
    els.chordName.textContent = '—';
    els.chordConfidence.textContent = '';
  }

  if (frame) {
    const levelPct = Math.min(1, frame.rms * 6) * 100;
    els.levelMeterFill.style.width = `${levelPct}%`;
  }

  drawRosette(frame ? frame.chroma : null, state.detector.getCurrentTones());

  state.rafId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Cifra: renderização e exportação
// ---------------------------------------------------------------------------
function renderCifra() {
  const entries = state.cifra.getEntries();
  if (entries.length === 0) {
    els.cifraList.innerHTML = '<span class="cifra-empty">Os acordes detectados vão aparecer aqui.</span>';
    return;
  }
  els.cifraList.innerHTML = entries
    .map((e) => `<span class="cifra-chord">${e.label}</span>`)
    .join('');
  els.cifraList.scrollLeft = els.cifraList.scrollWidth;
}

function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Histórico de sessões
// ---------------------------------------------------------------------------
function formatSessionDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function renderHistory() {
  const sessions = SessionStore.list();
  els.historyCount.textContent = sessions.length > 0 ? `(${sessions.length})` : '';

  if (sessions.length === 0) {
    els.historyList.innerHTML =
      '<p class="history-empty">Nenhuma sessão salva ainda. Toque, analise e clique em "Salvar sessão".</p>';
    return;
  }

  els.historyList.innerHTML = sessions
    .map(
      (s) => `
      <div class="history-card" data-id="${s.id}">
        <div class="history-card-info">
          <span class="history-card-name">${escapeHtml(s.name)}</span>
          <span class="history-card-meta">${formatSessionDate(s.date)} · ${s.entries.length} acordes</span>
        </div>
        <div class="history-card-actions">
          <button class="btn btn-square btn-ghost history-load" aria-label="Carregar sessão" title="Carregar">${icon('folder')}</button>
          <button class="btn btn-square btn-ghost history-download" aria-label="Baixar sessão" title="Baixar .txt">${icon('download')}</button>
          <button class="btn btn-square btn-ghost btn-danger history-delete" aria-label="Apagar sessão" title="Apagar">${icon('trash')}</button>
        </div>
      </div>`
    )
    .join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

els.historyList.addEventListener('click', (e) => {
  const card = e.target.closest('.history-card');
  if (!card) return;
  const id = card.dataset.id;
  const session = SessionStore.get(id);
  if (!session) return;

  if (e.target.closest('.history-load')) {
    state.cifra.loadEntries(session.entries);
    renderCifra();
    toast.success(`Sessão "${session.name}" carregada.`);
  } else if (e.target.closest('.history-download')) {
    const text = session.entries.map((en) => `[${en.time}s]  ${en.label}`).join('\n');
    downloadTextFile(`${session.name.replace(/[^\w\-]+/g, '_') || 'cifra'}.txt`, text);
  } else if (e.target.closest('.history-delete')) {
    SessionStore.remove(id);
    renderHistory();
    toast.show('Sessão apagada.');
  }
});

// ---------------------------------------------------------------------------
// Eventos: microfone, configurações
// ---------------------------------------------------------------------------
els.startBtn.addEventListener('click', toggleStart);

els.settingsBtn.addEventListener('click', () => openModal(els.settingsModal));
els.closeSettingsBtn.addEventListener('click', () => closeModal(els.settingsModal));
els.settingsModal.addEventListener('click', (e) => {
  if (e.target === els.settingsModal) closeModal(els.settingsModal);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.settingsModal.hidden) closeModal(els.settingsModal);
});

function openModal(modalEl) {
  modalEl.hidden = false;
  requestAnimationFrame(() => modalEl.classList.add('is-open'));
  const focusable = modalEl.querySelector('select, input, button');
  if (focusable) focusable.focus();
}

function closeModal(modalEl) {
  modalEl.classList.remove('is-open');
  setTimeout(() => {
    modalEl.hidden = true;
  }, 180);
}

els.sensitivity.addEventListener('input', (e) => {
  const value = parseFloat(e.target.value);
  state.detector.sensitivity = value;
  els.sensitivityValue.textContent = `${Math.round(value * 100)}%`;
});

els.levelSelect.addEventListener('change', (e) => {
  state.detector.setLevel(parseInt(e.target.value, 10));
  toast.show(`Vocabulário alterado: ${e.target.options[e.target.selectedIndex].text}`);
});

// ---------------------------------------------------------------------------
// Eventos: upload de arquivo
// ---------------------------------------------------------------------------
els.audioFileInput.addEventListener('change', () => {
  const file = els.audioFileInput.files[0];
  els.fileNameDisplay.textContent = file ? file.name : 'Escolher arquivo (.mp3, .wav, .m4a...)';
  els.fileStatusText.textContent = file ? 'Pronto para analisar.' : 'Nenhum arquivo selecionado.';
});

function setProgress(fraction) {
  els.progressFill.style.width = `${Math.round(fraction * 100)}%`;
}

els.analyzeFileBtn.addEventListener('click', async () => {
  const file = els.audioFileInput.files[0];
  if (!file) {
    els.fileStatusText.textContent = 'Selecione um arquivo de áudio primeiro.';
    toast.error('Selecione um arquivo de áudio primeiro.');
    return;
  }

  if (state.running) {
    await toggleStart();
  }

  state.analyzingFile = true;
  els.analyzeFileBtn.disabled = true;
  els.analyzeFileBtn.querySelector('.btn-text').textContent = 'Analisando...';
  els.startBtn.disabled = true;
  els.progressBarWrap.classList.add('is-visible');
  setProgress(0);
  els.fileStatusText.textContent = 'Lendo e decodificando o arquivo...';

  try {
    const arrayBuffer = await file.arrayBuffer();
    await state.fileAnalyzer.analyze(arrayBuffer, state.detector, state.cifra, (fraction) => {
      setProgress(fraction);
      els.fileStatusText.textContent = `Analisando... ${Math.round(fraction * 100)}%`;
      renderCifra(); // cifra vai se montando progressivamente durante a análise
    });

    renderCifra();
    const total = state.cifra.getEntries().length;
    if (total > 0) {
      els.fileStatusText.textContent = `Pronto! ${total} trocas de acorde detectadas.`;
      toast.success(`Análise concluída: ${total} trocas de acorde.`);
    } else {
      els.fileStatusText.textContent =
        'Análise concluída, mas nenhum acorde estável foi identificado — tente um trecho com instrumento mais em evidência.';
      toast.show('Nenhum acorde estável foi identificado neste arquivo.');
    }
  } catch (err) {
    console.error(err);
    els.fileStatusText.textContent =
      'Não foi possível processar este arquivo. Tente converter para .mp3 ou .wav.';
    toast.error('Não foi possível processar este arquivo.');
  } finally {
    state.analyzingFile = false;
    els.analyzeFileBtn.disabled = false;
    els.analyzeFileBtn.querySelector('.btn-text').textContent = 'Analisar arquivo';
    els.startBtn.disabled = false;
    setProgress(1);
    setTimeout(() => els.progressBarWrap.classList.remove('is-visible'), 600);
  }
});

// ---------------------------------------------------------------------------
// Eventos: cifra (copiar, baixar, salvar sessão, limpar)
// ---------------------------------------------------------------------------
els.copyBtn.addEventListener('click', async () => {
  if (state.cifra.getEntries().length === 0) {
    toast.error('Não há cifra para copiar ainda.');
    return;
  }
  await navigator.clipboard.writeText(state.cifra.exportCifra());
  toast.success('Cifra copiada para a área de transferência.');
});

els.copyTimelineBtn.addEventListener('click', async () => {
  if (state.cifra.getEntries().length === 0) {
    toast.error('Não há cifra para copiar ainda.');
    return;
  }
  await navigator.clipboard.writeText(state.cifra.exportTimeline());
  toast.success('Linha do tempo copiada para a área de transferência.');
});

els.downloadBtn.addEventListener('click', () => {
  if (state.cifra.getEntries().length === 0) {
    toast.error('Não há cifra para baixar ainda.');
    return;
  }
  downloadTextFile('cifra-viva.txt', state.cifra.exportTimeline());
  toast.success('Arquivo baixado.');
});

els.clearBtn.addEventListener('click', () => {
  state.cifra.clear();
  renderCifra();
  toast.show('Cifra limpa.');
});

els.saveSessionBtn.addEventListener('click', () => {
  if (state.cifra.getEntries().length === 0) {
    toast.error('Não há cifra para salvar ainda.');
    return;
  }
  els.saveSessionRow.hidden = false;
  els.sessionNameInput.value = '';
  els.sessionNameInput.focus();
});

els.cancelSaveBtn.addEventListener('click', () => {
  els.saveSessionRow.hidden = true;
});

els.confirmSaveBtn.addEventListener('click', () => {
  const name = els.sessionNameInput.value;
  const saved = SessionStore.save(name, state.cifra.getEntries());
  els.saveSessionRow.hidden = true;
  if (saved) {
    renderHistory();
    toast.success(`Sessão "${saved.name}" salva.`);
  } else {
    toast.error('Não foi possível salvar a sessão neste navegador.');
  }
});

els.sessionNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') els.confirmSaveBtn.click();
  if (e.key === 'Escape') els.cancelSaveBtn.click();
});

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------
window.addEventListener('resize', () => {
  resizeCanvas();
  drawRosette(null, state.detector.getCurrentTones());
});

paintIcons();
resizeCanvas();
drawRosette(null, null);
renderCifra();
renderHistory();

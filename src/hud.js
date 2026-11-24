/**
 * Core Run — HUD and screen layer.
 * Thin wrapper over the DOM in index.html; no game logic lives here.
 */

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.root = $('hud');
    this.pipsRoot = $('core-pips');
    this.coreCount = $('core-count');
    this.objectiveEl = $('objective');
    this.timerEl = $('timer');
    this.batteryFill = $('battery-fill');
    this.batteryPct = $('battery-pct');
    this.toastEl = $('toast');
    this.demoBadge = $('demo-badge');
    this.flashEl = $('flash');
    this.hintEl = document.querySelector('.hint');

    this.screens = {
      menu: $('menu'),
      pause: $('pause'),
      end: $('end'),
    };

    this.menuNote = $('menu-note');
    this.endEyebrow = $('end-eyebrow');
    this.endTitle = $('end-title');
    this.endText = $('end-text');
    this.statTime = $('stat-time');
    this.statCores = $('stat-cores');
    this.statBattery = $('stat-battery');
    this.statScore = $('stat-score');
    this.btnEndDemo = $('btn-end-demo');

    this.pips = [];
    this._toastTimer = 0;
    this._lastBatteryClass = '';
    this._timerText = '';
    this._coresText = '';
  }

  /* ------------------------------------------------------------- core pips */

  buildCores(total) {
    this.pipsRoot.innerHTML = '';
    this.pips = [];
    for (let i = 0; i < total; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.pipsRoot.appendChild(pip);
      this.pips.push(pip);
    }
  }

  setCores(count, total) {
    const text = `${count}/${total}`;
    if (text !== this._coresText) {
      this.coreCount.textContent = text;
      this._coresText = text;
    }
    for (let i = 0; i < this.pips.length; i += 1) {
      this.pips[i].classList.toggle('on', i < count);
    }
  }

  /* -------------------------------------------------------------- battery */

  setBattery(value, max) {
    const ratio = Math.max(0, Math.min(1, value / max));
    this.batteryFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.batteryPct.textContent = `${Math.max(0, Math.round(value))}%`;

    let cls = '';
    if (ratio <= 0.12) cls = 'is-critical';
    else if (ratio <= 0.25) cls = 'is-low';
    if (cls !== this._lastBatteryClass) {
      this.batteryFill.classList.remove('is-low', 'is-critical');
      if (cls) this.batteryFill.classList.add(cls);
      this._lastBatteryClass = cls;
    }
  }

  /* --------------------------------------------------------------- others */

  setTimer(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mm = Math.floor(total / 60);
    const ss = String(total % 60).padStart(2, '0');
    const text = `${mm}:${ss}`;
    if (text !== this._timerText) {
      this.timerEl.textContent = text;
      this._timerText = text;
    }
  }

  setObjective(text, hot = false) {
    if (this.objectiveEl.textContent !== text) this.objectiveEl.textContent = text;
    this.objectiveEl.classList.toggle('is-hot', hot);
  }

  toast(text, { warn = false, duration = 2200 } = {}) {
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('is-warn', warn);
    this.toastEl.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-visible'), duration);
  }

  hideToast() {
    clearTimeout(this._toastTimer);
    this.toastEl.classList.remove('is-visible');
  }

  flashHit() {
    this.flashEl.classList.add('is-on');
    clearTimeout(this._flashTimer);
    this._flashTimer = window.setTimeout(() => this.flashEl.classList.remove('is-on'), 260);
  }

  setDemoBadge(visible) {
    this.demoBadge.classList.toggle('is-hidden', !visible);
  }

  /** Fade the control hints once the player has had a moment to read them. */
  fadeHints(after = 12000) {
    this.hintEl.classList.remove('is-faded');
    clearTimeout(this._hintTimer);
    this._hintTimer = window.setTimeout(() => this.hintEl.classList.add('is-faded'), after);
  }

  /* -------------------------------------------------------------- screens */

  showHud(visible) {
    this.root.classList.toggle('is-hidden', !visible);
  }

  showScreen(name) {
    for (const [key, element] of Object.entries(this.screens)) {
      element.classList.toggle('is-hidden', key !== name);
    }
  }

  /** Show the run-summary screen. */
  showEnd({ won, timeText, cores, total, battery, score, showDemoButton = true }) {
    this.endEyebrow.textContent = won ? 'Beacon restored' : 'Run failed';
    this.endTitle.textContent = won ? 'Vault online' : 'Battery depleted';
    this.endText.textContent = won
      ? 'All five power cores are back in the beacon. The vault holds for another cycle.'
      : 'The courier body shut down before the cores were delivered. Try a shorter route.';
    this.statTime.textContent = timeText;
    this.statCores.textContent = `${cores}/${total}`;
    this.statBattery.textContent = `${Math.max(0, Math.round(battery))}%`;
    this.statScore.textContent = String(score);
    this.btnEndDemo.classList.toggle('is-hidden', !showDemoButton);
    this.showScreen('end');
  }

  setMenuNote(text, hot = false) {
    this.menuNote.textContent = text;
    this.menuNote.classList.toggle('is-hot', hot);
  }
}

/* ------------------------------------------------------------ audio bar */

export function bindAudioControls(audio) {
  const muteButton = $('btn-mute');
  const slider = $('volume');
  const label = $('volume-label');
  const iconSound = $('icon-sound');
  const iconMuted = $('icon-muted');

  slider.value = String(Math.round(audio.volume * 100));
  label.textContent = String(Math.round(audio.volume * 100));

  const paint = () => {
    const muted = audio.muted || audio.volume === 0;
    muteButton.classList.toggle('is-muted', muted);
    muteButton.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    muteButton.title = muted ? 'Unmute (M)' : 'Mute (M)';
    iconSound.classList.toggle('is-hidden', muted);
    iconMuted.classList.toggle('is-hidden', !muted);
  };

  slider.addEventListener('input', () => {
    audio.setVolume(Number.parseFloat(slider.value) / 100);
    label.textContent = String(Math.round(audio.volume * 100));
    paint();
  });

  muteButton.addEventListener('click', () => {
    audio.toggleMute();
    paint();
  });

  paint();

  return {
    paint,
    setValue(value) {
      slider.value = String(Math.round(value * 100));
      label.textContent = String(Math.round(value * 100));
      paint();
    },
  };
}

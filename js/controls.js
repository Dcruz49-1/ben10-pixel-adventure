class InputManager {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.touchMap = {
      left: "ArrowLeft", right: "ArrowRight", jump: "Space",
      down: "ArrowDown", attack: "KeyO", range: "KeyI",
      special: "KeyK", interact: "KeyE", transform: "KeyQ"
    };
    this.setupKeyboard();
    this.setupTouch();
  }

  setupKeyboard() {
    addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
  }

  setupTouch() {
    document.querySelectorAll("[data-touch]").forEach((btn) => {
      const code = this.touchMap[btn.dataset.touch];
      const down = (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        if (btn.dataset.touch === "interact" && window.game && window.game.requestMobileFullscreen) window.game.requestMobileFullscreen();
        this.keys.add(code);
        this.pressed.add(code);
        btn.classList.add("is-down");
      };
      const up = (e) => {
        e.preventDefault();
        btn.releasePointerCapture?.(e.pointerId);
        this.keys.delete(code);
        btn.classList.remove("is-down");
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("pointerleave", up);
    });
    document.getElementById("gameShell")?.addEventListener("contextmenu", (e) => e.preventDefault());
    document.getElementById("gameShell")?.addEventListener("dblclick", (e) => e.preventDefault());
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  endFrame() {
    this.pressed.clear();
  }
}

class AudioManager {
  constructor() {
    this.ctx = null;
    this.music = true;
    this.sfx = localStorage.getItem("ben10_sfx") !== "0";
    this.volume = Number(localStorage.getItem("ben10_volume") || 0.45);
    this.musicVolume = Number(localStorage.getItem("ben10_music_volume") || 0.35);
  }

  ensure() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  }

  beep(freq, time = 0.08, type = "square", gain = 0.18) {
    if (!this.sfx) return;
    this.ensure();
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.value = gain * this.volume;
    osc.connect(amp).connect(this.ctx.destination);
    osc.start();
    amp.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + time);
    osc.stop(this.ctx.currentTime + time);
  }
}

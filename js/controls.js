class InputManager {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.touchMap = {
      jump: "Space", attack: "KeyO", range: "KeyI",
      special: "KeyK", interact: "KeyE", transform: "KeyQ"
    };
    this.joystick = { x: 0, y: 0, intensity: 0, active: false };
    this.joystickPointerId = null;
    this.buttonPointers = new Map();
    this.setupKeyboard();
    this.setupTouch();
  }

  isMobileLike() {
    const coarse = matchMedia("(pointer: coarse)").matches;
    const noHover = matchMedia("(hover: none)").matches;
    const touch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
    return coarse && noHover && touch;
  }

  setupKeyboard() {
    addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.releaseTouchControls());
    addEventListener("orientationchange", () => this.releaseTouchControls());
  }

  setupTouch() {
    this.setupJoystick();
    document.querySelectorAll("[data-touch]").forEach((btn) => {
      const code = this.touchMap[btn.dataset.touch];
      if (!code) return;
      const down = (e) => {
        if (!this.isMobileLike()) return;
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        this.buttonPointers.set(e.pointerId, { btn, code });
        this.keys.add(code);
        this.pressed.add(code);
        btn.classList.add("is-down");
        if (window.game && window.game.requestMobileFullscreen) window.game.requestMobileFullscreen();
      };
      const up = (e) => {
        const item = this.buttonPointers.get(e.pointerId);
        if (!item) return;
        e.preventDefault();
        item.btn.releasePointerCapture?.(e.pointerId);
        this.keys.delete(item.code);
        item.btn.classList.remove("is-down");
        this.buttonPointers.delete(e.pointerId);
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
    });
    document.getElementById("gameShell")?.addEventListener("contextmenu", (e) => e.preventDefault());
    document.getElementById("gameShell")?.addEventListener("dblclick", (e) => e.preventDefault());
  }

  setupJoystick() {
    const joy = document.querySelector("[data-joystick]");
    const knob = joy?.querySelector(".joystick-knob");
    if (!joy || !knob) return;
    const update = (e) => {
      if (this.joystickPointerId !== e.pointerId) return;
      e.preventDefault();
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = rect.width / 2;
      const knobRadius = Math.max(1, radius - knob.getBoundingClientRect().width / 2);
      const rawX = e.clientX - cx;
      const rawY = e.clientY - cy;
      const dist = Math.hypot(rawX, rawY);
      const limit = Math.min(dist, knobRadius);
      const nx = dist ? rawX / dist : 0;
      const ny = dist ? rawY / dist : 0;
      const dead = radius * 0.15;
      const amount = dist <= dead ? 0 : Math.min(1, (dist - dead) / Math.max(1, knobRadius - dead));
      const curved = amount * amount * (3 - 2 * amount);
      const x = Math.abs(nx * curved) < 0.05 ? 0 : nx * curved;
      const y = Math.abs(ny * curved) < 0.05 ? 0 : ny * curved;
      this.joystick = { x, y, intensity: curved, active: true };
      knob.style.transform = `translate(calc(-50% + ${nx * limit}px), calc(-50% + ${ny * limit}px))`;
      joy.classList.add("is-active");
      this.syncJoystickKeys();
    };
    const reset = (e) => {
      if (e && this.joystickPointerId !== e.pointerId) return;
      e?.preventDefault();
      if (e) joy.releasePointerCapture?.(e.pointerId);
      this.joystickPointerId = null;
      this.joystick = { x: 0, y: 0, intensity: 0, active: false };
      knob.style.transform = "translate(-50%, -50%)";
      joy.classList.remove("is-active");
      this.keys.delete("ArrowLeft");
      this.keys.delete("ArrowRight");
      this.keys.delete("ArrowDown");
      this.keys.delete("ShiftLeft");
    };
    joy.addEventListener("pointerdown", (e) => {
      if (!this.isMobileLike() || this.joystickPointerId !== null) return;
      e.preventDefault();
      this.joystickPointerId = e.pointerId;
      joy.setPointerCapture?.(e.pointerId);
      if (window.game && window.game.requestMobileFullscreen) window.game.requestMobileFullscreen();
      update(e);
    });
    joy.addEventListener("pointermove", update);
    joy.addEventListener("pointerup", reset);
    joy.addEventListener("pointercancel", reset);
    joy.addEventListener("lostpointercapture", reset);
  }

  syncJoystickKeys() {
    const x = this.joystick.x;
    const y = this.joystick.y;
    if (x < -0.08) this.keys.add("ArrowLeft"); else this.keys.delete("ArrowLeft");
    if (x > 0.08) this.keys.add("ArrowRight"); else this.keys.delete("ArrowRight");
    if (y > 0.45) this.keys.add("ArrowDown"); else this.keys.delete("ArrowDown");
    if (this.joystick.intensity > 0.82 && Math.abs(x) > 0.55) this.keys.add("ShiftLeft"); else this.keys.delete("ShiftLeft");
  }

  releaseTouchControls() {
    this.joystickPointerId = null;
    this.joystick = { x: 0, y: 0, intensity: 0, active: false };
    document.querySelector(".joystick")?.classList.remove("is-active");
    const knob = document.querySelector(".joystick-knob");
    if (knob) knob.style.transform = "translate(-50%, -50%)";
    for (const { btn, code } of this.buttonPointers.values()) {
      btn.classList.remove("is-down");
      this.keys.delete(code);
    }
    this.buttonPointers.clear();
    this.keys.delete("ArrowLeft");
    this.keys.delete("ArrowRight");
    this.keys.delete("ArrowDown");
    this.keys.delete("ShiftLeft");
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

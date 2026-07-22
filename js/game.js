class ParticleSystem {
  constructor() { this.items = []; }
  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) this.items.push({ x, y, vx: (Math.random() - 0.5) * 360, vy: (Math.random() - 0.7) * 360, life: 0.45, color });
  }
  update(dt) {
    this.items = this.items.filter((p) => (p.life -= dt) > 0);
    for (const p of this.items) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; }
  }
  draw(ctx, cam) {
    for (const p of this.items) { ctx.fillStyle = p.color; ctx.fillRect(p.x - cam.x, p.y - cam.y, 5, 5); }
  }
}

class Game {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.baseH = 720;
    this.viewW = 1280;
    this.viewH = 720;
    this.assets = new AssetManager();
    this.input = new InputManager();
    this.audio = new AudioManager();
    this.particles = new ParticleSystem();
    this.state = "loading";
    this.maxUnlocked = Number(localStorage.getItem("ben10_unlocked") || 1);
    this.score = 0;
    this.stats = { defeated: 0, bosses: 0, combos: 0, damage: 0, checkpoints: 0, omnitrix: 0, time: 0 };
    this.cam = { x: 0, y: 0 };
    this.shakeTime = 0; this.shakePower = 0;
    this.delays = []; this.effects = []; this.hazardsTemp = []; this.projectiles = [];
    this.hitStop = 0;
    this.victory = null;
    this.levelCompleteLock = false;
    this.transformationMenuOpen = false;
    this.transformSelection = 0;
    this.menuMode = "main";
    this.menuFocus = 0;
    this.menuPointer = { x: -1, y: -1, down: false };
    this.debug = false; this.reduceMotion = localStorage.getItem("ben10_reduce_motion") === "1"; this.noShake = localStorage.getItem("ben10_no_shake") === "1";
    this.last = performance.now();
    this.resizeCanvas();
    addEventListener("resize", () => this.resizeCanvas());
    addEventListener("orientationchange", () => setTimeout(() => this.resizeCanvas(), 120));
    document.addEventListener("fullscreenchange", () => this.resizeCanvas());
    this.canvas.addEventListener("pointermove", (e) => { this.menuPointer = { ...this.pointerToGame(e), down: this.menuPointer.down }; });
    this.canvas.addEventListener("pointerup", () => { this.menuPointer.down = false; });
    this.canvas.addEventListener("pointerdown", (e) => this.handleCanvasPointer(e));
    this.assets.loadAll().then(() => { this.state = "menu"; requestAnimationFrame((t) => this.loop(t)); });
    addEventListener("blur", () => { if (this.state === "play") this.state = "pause"; });
  }

  resizeCanvas() {
    const ratio = Math.max(1.45, Math.min(2.45, innerWidth / Math.max(1, innerHeight)));
    this.viewH = this.baseH;
    this.viewW = Math.round(this.viewH * ratio);
    this.canvas.width = this.viewW;
    this.canvas.height = this.viewH;
    this.ctx.imageSmoothingEnabled = false;
  }

  isMobileTouch() {
    const coarse = matchMedia("(pointer: coarse)").matches;
    const noHover = matchMedia("(hover: none)").matches;
    const touch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
    const usableTouchViewport = Math.min(innerWidth, innerHeight) <= 1100;
    return coarse && noHover && touch && usableTouchViewport;
  }

  requestMobileFullscreen() {
    if (!this.isMobileTouch()) return;
    const el = document.getElementById("gameShell");
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (req && !document.fullscreenElement) req.call(el).catch?.(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch?.(() => {});
    setTimeout(() => this.resizeCanvas(), 80);
  }

  pointerToGame(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.canvas.height / rect.height)
    };
  }

  handleCanvasPointer(e) {
    const p = this.pointerToGame(e);
    this.menuPointer = { ...p, down: true };
    if (!this.level) {
      this.handleMenuClick(p);
      return;
    }
    if (this.state === "victory") { this.handleVictoryPointer(p); return; }
    if (this.state !== "transform") return;
    const forms = ["fuerte", "veloz", "fuego", "agil", "resistente"];
    const startX = Math.max(20, (this.viewW - 980) / 2);
    for (let i = 0; i < forms.length; i++) {
      const x = startX + i * 205;
      if (p.x >= x && p.x <= x + 160 && p.y >= 230 && p.y <= 480) {
        this.chooseForm(forms[i]);
        return;
      }
    }
  }

  currentMenuButtons() {
    const cx = this.viewW / 2;
    if (this.menuMode === "main") {
      return [
        { id: "play", label: "Jugar", x: cx - 170, y: 288, w: 340, h: 46 },
        { id: "levels", label: "Seleccionar nivel", x: cx - 170, y: 342, w: 340, h: 46 },
        { id: "how", label: "Como jugar", x: cx - 170, y: 396, w: 340, h: 46 },
        { id: "settings", label: "Configuracion", x: cx - 170, y: 450, w: 340, h: 46 },
        { id: "credits", label: "Creditos", x: cx - 170, y: 504, w: 340, h: 46 }
      ];
    }
    if (this.menuMode === "levels") {
      return [1, 2, 3].map((n, i) => ({ id: "level" + n, label: "Nivel " + n, x: cx - 390 + i * 260, y: 292, w: 230, h: 142 })).concat([{ id: "back", label: "Volver", x: cx - 120, y: 520, w: 240, h: 44 }]);
    }
    if (this.menuMode === "settings") {
      return [
        { id: "musicVol", label: "Volumen musica: " + Math.round(this.audio.musicVolume * 100) + "%", x: cx - 170, y: 286, w: 340, h: 40 },
        { id: "sfxVol", label: "Volumen efectos: " + Math.round(this.audio.volume * 100) + "%", x: cx - 170, y: 332, w: 340, h: 40 },
        { id: "sfx", label: "Efectos: " + (this.audio.sfx ? "ON" : "OFF"), x: cx - 170, y: 378, w: 340, h: 40 },
        { id: "shake", label: "Screen shake: " + (this.noShake ? "OFF" : "ON"), x: cx - 170, y: 424, w: 340, h: 40 },
        { id: "motion", label: "Reducir movimiento: " + (this.reduceMotion ? "ON" : "OFF"), x: cx - 170, y: 470, w: 340, h: 40 },
        { id: "fullscreen", label: "Pantalla completa", x: cx - 170, y: 516, w: 340, h: 40 },
        { id: "back", label: "Volver", x: cx - 120, y: 574, w: 240, h: 44 }
      ];
    }
    return [{ id: "back", label: "Volver", x: cx - 120, y: 540, w: 240, h: 44 }];
  }

  handleMenuClick(p) {
    const button = this.currentMenuButtons().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (!button) return;
    this.activateMenuButton(button.id);
  }

  activateMenuButton(id) {
    this.audio.beep(520, 0.05, "square");
    if (id === "play") { this.requestMobileFullscreen(); this.startLevel(1); return; }
    if (id === "levels") { this.menuMode = "levels"; this.menuFocus = 0; return; }
    if (id === "how") { this.menuMode = "how"; this.menuFocus = 0; return; }
    if (id === "settings") { this.menuMode = "settings"; this.menuFocus = 0; return; }
    if (id === "credits") { this.menuMode = "credits"; this.menuFocus = 0; return; }
    if (id === "back") { this.menuMode = "main"; this.menuFocus = 0; return; }
    if (id.startsWith("level")) {
      const n = Number(id.replace("level", ""));
      if (n <= this.maxUnlocked) { this.requestMobileFullscreen(); this.startLevel(n); }
      return;
    }
    if (id === "sfx") { this.audio.sfx = !this.audio.sfx; localStorage.setItem("ben10_sfx", this.audio.sfx ? "1" : "0"); return; }
    if (id === "musicVol") { this.audio.musicVolume = (this.audio.musicVolume + 0.25) % 1.25; localStorage.setItem("ben10_music_volume", this.audio.musicVolume.toFixed(2)); return; }
    if (id === "sfxVol") { this.audio.volume = (this.audio.volume + 0.25) % 1.25; localStorage.setItem("ben10_volume", this.audio.volume.toFixed(2)); return; }
    if (id === "shake") { this.noShake = !this.noShake; localStorage.setItem("ben10_no_shake", this.noShake ? "1" : "0"); return; }
    if (id === "motion") { this.reduceMotion = !this.reduceMotion; localStorage.setItem("ben10_reduce_motion", this.reduceMotion ? "1" : "0"); return; }
    if (id === "fullscreen") { this.requestMobileFullscreen(); document.getElementById("gameShell").requestFullscreen?.().catch?.(() => {}); }
  }

  startLevel(n) {
    this.level = makeLevel(n);
    this.enemies = this.level.enemies.map((e) => new Enemy(e));
    this.boss = new Boss(this.level.boss, this.assets.get("boss_" + n));
    this.projectiles = []; this.effects = []; this.hazardsTemp = []; this.delays = [];
    this.levelCompleteLock = false;
    this.victory = null;
    this.enemyAttackSlots = [];
    this.roleReassignTimer = 0;
    this.transformationMenuOpen = false;
    this.transformSelection = 0;
    this.player = new Player(this);
    this.state = "play"; this.levelStart = performance.now(); this.message("Nivel " + n + ": " + this.level.name);
  }

  loop(t) {
    const dt = Math.min(0.033, (t - this.last) / 1000 || 0);
    this.last = t;
    this.update(dt);
    this.draw();
    this.input.endFrame();
    requestAnimationFrame((nt) => this.loop(nt));
  }

  update(dt) {
    if (this.input.hit("Escape", "KeyP")) this.state = this.state === "play" ? "pause" : this.state === "pause" ? "play" : this.state;
    if (this.input.hit("F2")) this.debug = !this.debug;
    if (this.state === "menu") this.updateMenuInput();
    this.updateTouchHud();
    this.updateOrientationGuard();
    if (this.state === "victory") {
      this.delays = this.delays.filter((d) => { d.t -= dt; if (d.t <= 0) { d.fn(); return false; } return true; });
      this.updateVictory(dt);
      if (this.victory && (this.victory.skipped || this.victory.t > 5.2)) {
        if (this.input.hit("KeyR")) this.activateVictoryButton("replay");
        if (this.input.hit("KeyL")) this.activateVictoryButton("levels");
        if (this.input.hit("KeyM", "Escape")) this.activateVictoryButton("menu");
      }
      return;
    }
    if (this.state === "play") {
      if (this.hitStop > 0) { this.hitStop -= dt; return; }
      this.stats.time += dt;
      this.updateMovingPlatforms(dt);
      this.roleReassignTimer -= dt;
      this.assignMinionRoles(dt);
      this.enemyAttackSlots = this.enemyAttackSlots.filter((s) => (s.t -= dt) > 0);
      this.player.update(dt);
      for (const e of this.enemies) e.update(this, dt);
      this.separateEnemies();
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.boss.update(this, dt);
      this.updateProjectiles(dt);
      this.updateDoor();
      this.particles.update(dt);
      this.effects = this.effects.filter((e) => (e.life -= dt) > 0);
      this.hazardsTemp = this.hazardsTemp.filter((h) => (h.life -= dt) > 0);
      this.delays = this.delays.filter((d) => { d.t -= dt; if (d.t <= 0) { d.fn(); return false; } return true; });
      this.checkHazards();
      this.updateCamera(dt);
    } else if (this.state === "transform") {
      if (this.input.hit("ArrowRight", "KeyD")) this.transformSelection = (this.transformSelection + 1) % 5;
      if (this.input.hit("ArrowLeft", "KeyA")) this.transformSelection = (this.transformSelection + 4) % 5;
      if (this.input.hit("Enter")) this.chooseForm(["fuerte", "veloz", "fuego", "agil", "resistente"][this.transformSelection]);
      if (this.input.hit("Digit1")) this.chooseForm("fuerte");
      if (this.input.hit("Digit2")) this.chooseForm("veloz");
      if (this.input.hit("Digit3")) this.chooseForm("fuego");
      if (this.input.hit("Digit4")) this.chooseForm("agil");
      if (this.input.hit("Digit5")) this.chooseForm("resistente");
      if (this.input.hit("KeyO")) this.chooseForm("fuerte");
      if (this.input.hit("KeyI")) this.chooseForm("veloz");
      if (this.input.hit("KeyK")) this.chooseForm("fuego");
      if (this.input.hit("KeyE")) this.chooseForm("agil");
      if (this.input.hit("KeyQ")) this.chooseForm("resistente");
      if (this.input.hit("Space", "KeyW", "ArrowUp")) this.chooseForm("resistente");
    }
  }

  updateMenuInput() {
    const buttons = this.currentMenuButtons();
    if (this.input.hit("ArrowDown", "KeyS")) this.menuFocus = (this.menuFocus + 1) % buttons.length;
    if (this.input.hit("ArrowUp", "KeyW")) this.menuFocus = (this.menuFocus + buttons.length - 1) % buttons.length;
    if (this.input.hit("Escape") && this.menuMode !== "main") { this.menuMode = "main"; this.menuFocus = 0; return; }
    if (this.input.hit("Enter", "Space", "KeyE")) this.activateMenuButton(buttons[this.menuFocus]?.id);
  }

  updateOrientationGuard() {
    const portrait = this.isMobileTouch() && innerHeight > innerWidth;
    if (portrait) this.input.releaseTouchControls?.();
    if (portrait && this.state === "play") {
      this.orientationPaused = true;
      this.state = "pause";
    } else if (!portrait && this.orientationPaused && this.state === "pause") {
      this.orientationPaused = false;
      this.state = "play";
    }
  }

  updateTouchHud() {
    const controls = document.getElementById("touchControls");
    const special = document.querySelector("#touchControls .special");
    const range = document.querySelector("#touchControls .range");
    const mobile = this.isMobileTouch();
    const portrait = mobile && innerHeight > innerWidth;
    const hidden = !mobile || portrait || this.state !== "play";
    controls?.classList.toggle("controls-hidden", hidden);
    if (hidden) this.input.releaseTouchControls?.();
    if ((!special && !range) || !this.player) return;
    const pct = clamp(this.player.special, 0, 100);
    if (special) {
      special.style.setProperty("--special-charge", pct + "%");
      special.style.setProperty("--special-angle", pct * 3.6 + "deg");
      special.classList.toggle("ready", pct >= 100);
    }
    if (range) {
      const ammoPct = this.player.rangedCharges / this.player.maxRangedCharges;
      const reloadPct = this.player.isRangedReloading ? ((this.player.rangedReloadDuration - this.player.rangedReloadRemaining) / this.player.rangedReloadDuration) : ammoPct;
      range.style.setProperty("--range-charge", reloadPct * 100 + "%");
      range.style.setProperty("--range-angle", clamp(reloadPct, 0, 1) * 360 + "deg");
      range.classList.toggle("locked", this.player.isRangedReloading || this.player.rangedCharges <= 0);
      range.dataset.ammo = this.player.isRangedReloading ? Math.ceil(this.player.rangedReloadRemaining) + "s" : this.player.rangedCharges + "/10";
    }
  }

  updateMovingPlatforms(dt) {
    for (const p of this.level.platforms) {
      p.dx = 0; p.dy = 0;
      if (!p.move) continue;
      const oldX = p.x, oldY = p.y;
      const dirKey = p.move + "Dir";
      if (!p[dirKey]) p[dirKey] = 1;
      p[p.move] += p[dirKey] * p.speed * dt;
      if (p[p.move] < p.from || p[p.move] > p.to) { p[dirKey] *= -1; p[p.move] = clamp(p[p.move], p.from, p.to); }
      p.dx = p.x - oldX; p.dy = p.y - oldY;
    }
  }

  updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      pr.update(dt);
      if (pr.team === Teams.ENEMY && rectsOverlap(pr, this.player)) { this.player.hurt(pr.damage, Math.sign(pr.vx)); pr.life = 0; }
      if (pr.team === Teams.PLAYER) {
        for (const e of this.enemies) if (!e.dead && rectsOverlap(pr, e)) {
          e.takeDamage(pr.damage, Math.sign(pr.vx), this, pr);
          this.player.special = clamp(this.player.special + 7, 0, 100);
          this.effects.push({ x: pr.x - 8, y: pr.y - 8, w: pr.w + 16, h: pr.h + 16, life: 0.08, color: pr.color });
          if (!pr.pierce) pr.life = 0;
        }
        if (this.boss.alive && rectsOverlap(pr, this.boss)) {
          this.boss.takeDamage(pr.damage, Math.sign(pr.vx), this, pr);
          this.player.special = clamp(this.player.special + 3, 0, 100);
          pr.life = 0;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  checkHazards() {
    for (const h of [...this.level.hazards, ...this.hazardsTemp]) if (rectsOverlap(h, this.player)) this.player.hurt(h.damage || 18, this.player.facing * -1);
  }

  separateEnemies() {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.enemies.length; i++) {
        for (let j = i + 1; j < this.enemies.length; j++) {
          const a = this.enemies[i], b = this.enemies[j];
          if (a.dead || b.dead || Math.abs(a.y - b.y) > 80) continue;
          const minA = a.type === "tank" ? 70 : a.type === "fast" ? 45 : 55;
          const minB = b.type === "tank" ? 70 : b.type === "fast" ? 45 : 55;
          const minDist = Math.max(minA, minB);
          const ax = a.x + a.w / 2;
          const bx = b.x + b.w / 2;
          const delta = ax - bx || (i % 2 ? 1 : -1);
          const overlap = minDist - Math.abs(delta);
          if (overlap > 0) {
            const dir = Math.sign(delta);
            const push = overlap * 0.36;
            a.x = clamp(a.x + dir * push, 20, this.level.width - a.w - 20);
            b.x = clamp(b.x - dir * push, 20, this.level.width - b.w - 20);
            a.vx += dir * 18;
            b.vx -= dir * 18;
            if (Math.abs(a.vx) < Math.abs(b.vx)) b.vx *= 0.78;
            else a.vx *= 0.78;
          }
        }
      }
    }
  }

  assignMinionRoles(dt = 0) {
    if (this.roleReassignTimer > 0 && this.enemies.every((e) => e.role && e.roleLock > 0)) {
      for (const e of this.enemies) e.roleLock -= dt;
      return;
    }
    this.roleReassignTimer = 0.55;
    const alive = this.enemies.filter((e) => !e.dead).sort((a, b) => Math.abs(a.x - this.player.x) - Math.abs(b.x - this.player.x));
    const roles = ["left", "right", "front", "ranged", "support"];
    let leftUsed = false, rightUsed = false;
    alive.forEach((enemy, i) => {
      enemy.roleLock = Math.max(0, (enemy.roleLock || 0) - dt);
      const previous = enemy.role;
      if (enemy.type === "ranged") enemy.role = "ranged";
      else if (!leftUsed) { enemy.role = "left"; leftUsed = true; }
      else if (!rightUsed) { enemy.role = "right"; rightUsed = true; }
      else enemy.role = roles[i % roles.length];
      if (previous && previous !== enemy.role && enemy.roleLock > 0) enemy.role = previous;
      if (previous !== enemy.role) enemy.roleLock = 0.75;
      const closeOffset = 82 + (i % 2) * 22;
      const offset = enemy.role === "left" ? -closeOffset : enemy.role === "right" ? closeOffset : enemy.role === "front" ? (enemy.x < this.player.x ? -64 : 64) : enemy.role === "ranged" ? (enemy.x < this.player.x ? -245 : 245) : (i % 2 ? -205 : 205);
      enemy.targetX = clamp(this.player.x + offset, 20, this.level.width - enemy.w - 20);
      enemy.targetY = this.player.y;
    });
  }

  canEnemyAttack(enemy) {
    const limits = { 1: 2, 2: 3, 3: 4 };
    const active = this.enemyAttackSlots.filter((s) => s.enemy && !s.enemy.dead).length;
    if (active >= limits[this.level.index]) return false;
    return !this.enemyAttackSlots.some((s) => s.enemy === enemy);
  }

  registerEnemyAttack(enemy) {
    const sideDelay = enemy.role === "right" ? 0.18 : enemy.role === "left" ? 0.04 : 0.1;
    this.enemyAttackSlots.push({ enemy, t: (enemy.type === "fast" ? 0.62 : enemy.type === "tank" ? 0.92 : 0.76) + sideDelay });
  }

  releaseEnemyAttack(enemy) {
    this.enemyAttackSlots = this.enemyAttackSlots.filter((s) => s.enemy !== enemy);
  }

  updateDoor() {
    const l = this.level;
    const open = l.omnitrix.collected && this.player.form && this.enemies.length === 0 && !this.boss.alive && this.boss.defeatDone;
    if (open && !l.door.open) { l.door.open = true; this.message("Salida desbloqueada"); this.particles.burst(l.door.x + 40, l.door.y + 120, "#8df21e", 40); }
  }

  updateCamera(dt) {
    const target = clamp(this.player.x + this.player.w / 2 - this.viewW / 2, 0, Math.max(0, this.level.width - this.viewW));
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 5.5);
    this.cam.y = 0;
  }

  delayed(t, fn) { this.delays.push({ t, fn }); }
  shake(power) { if (!this.noShake && !this.reduceMotion) { this.shakePower = power; this.shakeTime = 0.18; } }
  message(text) { this.toast = { text, life: 2.2 }; }
  openTransform() {
    if (this.transformationMenuOpen) return;
    this.transformationMenuOpen = true;
    this.transformSelection = 0;
    this.state = "transform";
  }
  chooseForm(form) {
    this.player.transform(form);
    this.transformationMenuOpen = false;
    this.state = "play";
  }

  completeLevel() {
    if (this.levelCompleteLock) return;
    this.levelCompleteLock = true;
    const next = this.level.index + 1;
    this.score += 1000 + Math.floor(4000 / Math.max(1, this.stats.time));
    if (next <= 3) {
      this.maxUnlocked = Math.max(this.maxUnlocked, next);
      localStorage.setItem("ben10_unlocked", this.maxUnlocked);
      this.state = "levelclear";
    } else {
      this.startVictorySequence();
    }
  }

  resetRunStats() {
    this.score = 0;
    this.stats = { defeated: 0, bosses: 0, combos: 0, damage: 0, checkpoints: 0, omnitrix: 0, time: 0 };
  }

  startVictorySequence() {
    localStorage.setItem("ben10_victory", "1");
    localStorage.setItem("ben10_unlocked", 3);
    localStorage.setItem("ben10_best", Math.max(Number(localStorage.getItem("ben10_best") || 0), this.score));
    this.state = "victory";
    this.victory = { t: 0, skipped: false, particles: [], rays: [], soundPlayed: false, doorClose: 0 };
    this.input.releaseTouchControls?.();
    this.playVictorySound();
    for (let i = 0; i < 90; i++) this.spawnVictoryParticle(true);
  }

  playVictorySound() {
    if (this.victory?.soundPlayed) return;
    if (this.victory) this.victory.soundPlayed = true;
    [520, 660, 780, 1040, 880, 1180].forEach((freq, i) => this.delayed(i * 0.11, () => this.audio.beep(freq, 0.12, i % 2 ? "triangle" : "square", 0.12)));
  }

  spawnVictoryParticle(initial = false) {
    if (!this.victory) return;
    const colors = ["#8df21e", "#ffffff", "#ffd21c", "#d9ff3f"];
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 260;
    this.victory.particles.push({
      x: initial ? Math.random() * this.viewW : this.viewW / 2 + (Math.random() - 0.5) * 240,
      y: initial ? Math.random() * this.viewH * 0.65 : this.viewH / 2 + (Math.random() - 0.5) * 80,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90,
      life: 1.4 + Math.random() * 2.4,
      maxLife: 1.4 + Math.random() * 2.4,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 3 + Math.floor(Math.random() * 5)
    });
  }

  updateVictory(dt) {
    const v = this.victory;
    if (!v) return;
    v.t += dt;
    v.doorClose = Math.min(1, v.t / 1.15);
    if (v.t < 5.8) for (let i = 0; i < 4; i++) this.spawnVictoryParticle(false);
    for (const p of v.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 210 * dt;
      p.life -= dt;
    }
    v.particles = v.particles.filter((p) => p.life > 0 && p.y < this.viewH + 60);
    if (v.t > 2 && this.input.hit("Enter", "Space")) v.skipped = true;
    if (v.t > 7.2) v.skipped = true;
  }

  victoryButtons() {
    const cx = this.viewW / 2;
    return [
      { id: "replay", label: "Jugar nuevamente", x: cx - 400, y: 590, w: 245, h: 46 },
      { id: "levels", label: "Seleccionar nivel", x: cx - 122, y: 590, w: 245, h: 46 },
      { id: "menu", label: "Menu principal", x: cx + 156, y: 590, w: 245, h: 46 }
    ];
  }

  handleVictoryPointer(p) {
    const v = this.victory;
    if (!v || v.t < 2) return;
    if (!v.skipped && v.t < 5.2) { v.skipped = true; return; }
    const button = this.victoryButtons().find((b) => this.pointInRect(p, b));
    if (button) this.activateVictoryButton(button.id);
  }

  activateVictoryButton(id) {
    this.audio.beep(620, 0.06, "triangle", 0.12);
    this.victory = null;
    this.levelCompleteLock = false;
    if (id === "replay") { this.resetRunStats(); this.startLevel(1); return; }
    if (id === "levels") { this.level = null; this.state = "menu"; this.menuMode = "levels"; this.menuFocus = 0; return; }
    this.level = null; this.state = "menu"; this.menuMode = "main"; this.menuFocus = 0;
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    if (this.state === "loading") return this.drawCentered("Cargando recursos...");
    if (!this.level) return this.drawMenu();
    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakePower : 0;
    if (this.shakeTime > 0) this.shakeTime -= 1 / 60;
    const cam = { x: this.cam.x - shakeX, y: this.cam.y };
    this.drawWorld(ctx, cam);
    this.player.draw(ctx, cam, this.assets, this.debug);
    for (const e of this.enemies) e.draw(ctx, cam, this.debug, this.assets);
    this.boss.draw(ctx, cam, this.debug);
    for (const p of this.projectiles) p.draw(ctx, cam);
    this.particles.draw(ctx, cam);
    this.drawHud(ctx);
    if (this.state === "pause") this.drawOverlay("Pausa", ["P/Esc: continuar", "M: menu"]);
    if (this.state === "transform") this.drawTransform();
    if (this.state === "gameover") this.drawOverlay("Fin de la partida", ["R: reiniciar nivel", "M: menu"]);
    if (this.state === "levelclear") this.drawOverlay("Nivel completado", ["Enter: siguiente nivel", "M: menu"]);
    if (this.state === "victory") this.drawVictory();
    if (this.input.hit("KeyR") && this.state === "gameover") this.startLevel(this.level.index);
    if (this.input.hit("Enter") && this.state === "levelclear") this.startLevel(this.level.index + 1);
    if (this.input.hit("KeyM") && this.state !== "victory") { this.level = null; this.state = "menu"; this.menuMode = "main"; this.menuFocus = 0; }
  }

  drawWorld(ctx, cam) {
    const t = this.level.theme;
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.viewW, this.viewH);
    for (let i = 0; i < 22; i++) {
      const x = (i * 260 - cam.x * 0.35) % 1600;
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,.04)" : "rgba(141,242,30,.06)";
      ctx.fillRect(x, 80 + (i % 5) * 52, 90, 260);
    }
    for (const h of this.level.hazards) this.drawHazard(ctx, h, cam);
    for (const h of this.hazardsTemp) this.drawHazard(ctx, h, cam);
    for (const p of this.level.platforms) {
      ctx.fillStyle = t.floor; ctx.fillRect(p.x - cam.x, p.y - cam.y, p.w, p.h);
      ctx.fillStyle = t.accent; ctx.fillRect(p.x - cam.x, p.y - cam.y, p.w, 5);
    }
    this.drawPickup(ctx, cam);
    this.drawCheckpoint(ctx, cam);
    this.drawDoor(ctx, cam);
    for (const e of this.effects) this.drawEffect(ctx, e, cam);
    if (this.debug) this.drawDebug(ctx, cam);
  }

  drawEffect(ctx, e, cam) {
    const x = e.x - cam.x;
    const y = e.y - cam.y;
    if (e.shape === "ring") {
      ctx.strokeStyle = this.withAlpha(e.color, "bb");
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + e.w / 2, y + e.h / 2, 8 + (1 - e.life / 0.16) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      return;
    }
    ctx.fillStyle = this.withAlpha(e.color, "44");
    ctx.fillRect(x, y, e.w, e.h);
  }

  withAlpha(color, alpha) {
    if (!color || color[0] !== "#") return color || "#ffffff";
    if (color.length === 4) return "#" + color[1] + color[1] + color[2] + color[2] + color[3] + color[3] + alpha;
    if (color.length === 7) return color + alpha;
    return color;
  }

  drawHazard(ctx, h, cam) {
    ctx.fillStyle = this.withAlpha(h.color || "#8df21e", "aa");
    ctx.fillRect(h.x - cam.x, h.y - cam.y, h.w, h.h);
    ctx.fillStyle = "#ffd21c";
    for (let x = 0; x < h.w; x += 28) ctx.fillRect(h.x + x - cam.x, h.y - 8 - cam.y, 16, 8);
  }

  drawPickup(ctx, cam) {
    const o = this.level.omnitrix;
    if (o.collected) return;
    const bob = Math.sin(performance.now() / 240) * 8;
    ctx.drawImage(this.assets.get("omnitrix"), o.x - cam.x, o.y + bob - cam.y, o.w, o.h);
  }

  drawCheckpoint(ctx, cam) {
    const c = this.level.checkpoint;
    ctx.fillStyle = c.used ? "#445044" : "#8df21e";
    ctx.fillRect(c.x - cam.x + 20, c.y - cam.y, 14, c.h);
    ctx.fillRect(c.x - cam.x + 20, c.y - cam.y, 42, 28);
    ctx.fillStyle = c.used ? "#9ca3a6" : "#fff";
    ctx.fillRect(c.x - cam.x + 28, c.y - cam.y + 10, 8, 8);
  }

  drawDoor(ctx, cam) {
    const d = this.level.door;
    const closing = this.state === "victory" && this.level.index === 3 ? (this.victory?.doorClose || 1) : 0;
    ctx.fillStyle = d.open ? "#8df21e" : "#303832";
    ctx.fillRect(d.x - cam.x, d.y - cam.y, d.w, d.h);
    if (closing > 0) {
      ctx.fillStyle = "#101610";
      ctx.fillRect(d.x - cam.x, d.y - cam.y, d.w, d.h * closing);
      ctx.fillStyle = "rgba(141,242,30,.55)";
      ctx.fillRect(d.x - cam.x + 8, d.y - cam.y + d.h * closing - 4, d.w - 16, 8);
    }
    ctx.strokeStyle = "#d1d7dc"; ctx.lineWidth = 4; ctx.strokeRect(d.x - cam.x, d.y - cam.y, d.w, d.h);
    ctx.fillStyle = "#fff"; ctx.font = "16px Consolas";
    if (this.state !== "victory") ctx.fillText(d.open ? (this.isMobileTouch() ? "Salir" : "E: salir") : "Bloqueada", d.x - cam.x - 26, d.y - cam.y - 12);
  }

  drawHud(ctx) {
    if (this.isMobileTouch()) return this.drawMobileHud(ctx);
    ctx.fillStyle = "rgba(0,0,0,.68)"; ctx.fillRect(18, 16, 430, 112);
    this.bar(34, 34, 220, 18, this.player.hp / this.player.maxHp, "#d9ff3f", "Salud");
    this.bar(34, 66, 220, 16, this.player.special / 100, "#8df21e", "Especial");
    this.drawAmmoHud(ctx, 34, 96, 220, 14);
    ctx.fillStyle = "#fff"; ctx.font = "18px Consolas";
    ctx.fillText("Vidas: " + this.player.lives, 278, 49);
    ctx.fillText("Nivel " + this.level.index + " - " + this.level.name, 34, 108);
    ctx.fillText("Alien: " + (this.player.form ? AlienForms[this.player.form].nombre : "Ben"), 278, 80);
    if (this.boss.alive || this.boss.deadTimer < 2) {
      ctx.fillStyle = "rgba(0,0,0,.68)"; ctx.fillRect(450, 18, 380, 58);
      this.bar(470, 48, 340, 14, Math.max(0, this.boss.hp / this.boss.maxHp), "#ff7b1f", "Jefe");
    }
    ctx.fillStyle = "rgba(0,0,0,.68)"; ctx.fillRect(908, 18, 344, 96);
    ctx.fillStyle = "#fff"; ctx.font = "16px Consolas";
    ctx.fillText("Objetivo", 928, 43);
    ctx.fillText("Omnitrix: " + (this.level.omnitrix.collected ? "encontrado" : "pendiente"), 928, 66);
    ctx.fillText("Secuaces: " + this.enemies.length + "  Jefe: " + (this.boss.alive ? "activo" : "vencido"), 928, 87);
    ctx.fillText("Puerta: " + (this.level.door.open ? "abierta" : "cerrada"), 928, 108);
    if (this.toast && this.toast.life > 0) {
      this.toast.life -= 1 / 60;
      ctx.fillStyle = "rgba(0,0,0,.72)"; ctx.fillRect(420, 620, 440, 42);
      ctx.fillStyle = "#8df21e"; ctx.textAlign = "center"; ctx.font = "20px Consolas";
      ctx.fillText(this.toast.text, 640, 648); ctx.textAlign = "left";
    }
  }

  drawMobileHud(ctx) {
    ctx.fillStyle = "rgba(0,0,0,.36)";
    ctx.fillRect(12, 10, 300, 54);
    this.bar(22, 26, 130, 10, this.player.hp / this.player.maxHp, "#d9ff3f", "HP");
    this.bar(166, 26, 110, 10, this.player.special / 100, "#8df21e", "ESP");
    this.drawAmmoHud(ctx, 166, 52, 110, 8, true);
    ctx.fillStyle = "#fff";
    ctx.font = "13px Consolas";
    ctx.fillText("V:" + this.player.lives, 22, 56);
    ctx.fillText("Sec:" + this.enemies.length, 74, 56);
    if (this.boss.alive || this.boss.deadTimer < 2) {
      ctx.fillStyle = "rgba(0,0,0,.34)";
      ctx.fillRect(this.viewW - 250, 12, 230, 30);
      this.bar(this.viewW - 236, 30, 205, 8, Math.max(0, this.boss.hp / this.boss.maxHp), "#8df21e", "Jefe");
    }
    if (this.toast && this.toast.life > 0) {
      this.toast.life -= 1 / 60;
      ctx.fillStyle = "rgba(0,0,0,.48)";
      ctx.fillRect(this.viewW / 2 - 190, 622, 380, 34);
      ctx.fillStyle = "#8df21e"; ctx.textAlign = "center"; ctx.font = "16px Consolas";
      ctx.fillText(this.toast.text, this.viewW / 2, 645); ctx.textAlign = "left";
    }
  }

  drawAmmoHud(ctx, x, y, w, h, compact = false) {
    const p = this.player;
    const pct = p.isRangedReloading ? (p.rangedReloadDuration - p.rangedReloadRemaining) / p.rangedReloadDuration : p.rangedCharges / p.maxRangedCharges;
    let color = "#8df21e";
    if (p.rangedCharges <= 0) color = "#9ca3a6";
    else if (p.rangedCharges <= 2) color = "#ff9d1c";
    else if (p.rangedCharges <= 5) color = "#ffd21c";
    ctx.fillStyle = "#111"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(pct, 0, 1), h);
    ctx.strokeStyle = "#d1d7dc"; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#fff"; ctx.font = compact ? "10px Consolas" : "12px Consolas";
    const label = p.isRangedReloading ? "R " + Math.ceil(p.rangedReloadRemaining) + "s" : "R " + p.rangedCharges + "/" + p.maxRangedCharges;
    ctx.fillText(label, x + 4, y + (compact ? -2 : -4));
  }

  bar(x, y, w, h, pct, color, label) {
    const ctx = this.ctx;
    ctx.fillStyle = "#111"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(pct, 0, 1), h);
    ctx.strokeStyle = "#d1d7dc"; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#fff"; ctx.font = "12px Consolas"; ctx.fillText(label, x, y - 4);
  }

  drawMenu() {
    const ctx = this.ctx;
    const cx = this.viewW / 2;
    const now = performance.now();
    ctx.fillStyle = "#020502"; ctx.fillRect(0, 0, this.viewW, this.viewH);
    for (let i = 0; i < 18; i++) {
      const x = (i * 180 + now * 0.018) % (this.viewW + 220) - 110;
      ctx.fillStyle = i % 2 ? "rgba(141,242,30,.05)" : "rgba(156,163,166,.05)";
      ctx.fillRect(x, 70 + (i % 6) * 78, 90, 240);
    }
    for (let i = 0; i < 32; i++) {
      const x = (i * 91 + Math.sin(now / 900 + i) * 18) % this.viewW;
      const y = (i * 47 + now * 0.025) % this.viewH;
      ctx.fillStyle = "rgba(141,242,30,.28)";
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.strokeStyle = "rgba(141,242,30,.24)";
    ctx.lineWidth = 2;
    for (let y = 110; y < 620; y += 92) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.viewW, y + Math.sin(now / 700 + y) * 20); ctx.stroke();
    }
    const pulse = 1 + Math.sin(now / 240) * 0.05;
    ctx.save();
    ctx.translate(cx - 300, 250);
    ctx.scale(pulse, pulse);
    ctx.drawImage(this.assets.get("omnitrix"), -70, -70, 140, 140);
    ctx.strokeStyle = "rgba(141,242,30,.65)";
    ctx.beginPath(); ctx.arc(0, 0, 90 + Math.sin(now / 180) * 8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(cx + 315, 365);
    ctx.drawImage(this.assets.get("ben"), -48, -88, 96, 176);
    ctx.restore();
    const shine = Math.floor((now / 18) % 460);
    ctx.fillStyle = "#8df21e"; ctx.textAlign = "center"; ctx.font = "56px Consolas";
    ctx.fillText("BEN10 PIXEL ADVENTURE", cx, 118);
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillRect(cx - 250 + shine, 76, 22, 56);
    ctx.font = "16px Consolas"; ctx.fillStyle = "#d1d7dc";
    ctx.fillText("Progreso " + this.maxUnlocked + "/3  |  Mejor puntuacion: " + (localStorage.getItem("ben10_best") || 0), cx, 154);
    if (this.menuMode === "main") this.drawMenuButtons(ctx);
    if (this.menuMode === "levels") this.drawLevelSelect(ctx);
    if (this.menuMode === "how") this.drawInfoPanel(ctx, "Como jugar", [
      "Movimiento: A/D o flechas. Salto, doble salto y wall jump con W/Espacio.",
      "Pasa sobre el Omnitrix: el selector aparece automaticamente.",
      "Transformado: O golpe cercano, I ataque a distancia, K especial.",
      "Celular: joystick izquierdo y botones de golpe, proyectil y energia.",
      "Derrota secuaces y jefe para abrir la puerta."
    ]);
    if (this.menuMode === "settings") this.drawSettingsPanel(ctx);
    if (this.menuMode === "credits") this.drawInfoPanel(ctx, "Creditos", [
      "Fan-made educativo sin fines comerciales.",
      "Sprites entregados por el usuario y procesados localmente.",
      "Codigo: HTML5, CSS3 y JavaScript puro con Canvas 2D."
    ]);
    ctx.textAlign = "left";
  }

  drawMenuButtons(ctx) {
    const buttons = this.currentMenuButtons();
    buttons.forEach((b, i) => this.drawMenuButton(ctx, b, i === this.menuFocus || this.pointInRect(this.menuPointer, b), b.id.startsWith("level") && Number(b.id.replace("level", "")) > this.maxUnlocked));
  }

  drawMenuButton(ctx, b, active, disabled = false) {
    const down = active && this.menuPointer.down;
    ctx.fillStyle = disabled ? "rgba(70,80,70,.42)" : active ? "rgba(141,242,30,.28)" : "rgba(8,12,8,.72)";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = disabled ? "#59605d" : active ? "#ffffff" : "#8df21e";
    ctx.lineWidth = active ? 3 : 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = disabled ? "#9ca3a6" : "#ffffff";
    ctx.font = b.h > 80 ? "20px Consolas" : "22px Consolas";
    ctx.textAlign = "center";
    ctx.fillText(b.label, b.x + b.w / 2, b.y + (b.h > 80 ? 34 : 30) + (down ? 2 : 0));
    ctx.lineWidth = 1;
  }

  pointInRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  drawLevelSelect(ctx) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#8df21e"; ctx.font = "32px Consolas"; ctx.fillText("Seleccionar nivel", this.viewW / 2, 225);
    const names = ["Zona industrial", "Laboratorio alienigena", "Fortaleza final"];
    const bosses = ["Ruinox", "Megaclaw", "Sombra Final"];
    this.currentMenuButtons().forEach((b, i) => {
      if (!b.id.startsWith("level")) return this.drawMenuButton(ctx, b, i === this.menuFocus || this.pointInRect(this.menuPointer, b));
      const n = Number(b.id.replace("level", ""));
      const locked = n > this.maxUnlocked;
      this.drawMenuButton(ctx, b, i === this.menuFocus || this.pointInRect(this.menuPointer, b), locked);
      ctx.font = "14px Consolas"; ctx.fillStyle = locked ? "#9ca3a6" : "#d1d7dc";
      ctx.fillText(names[n - 1], b.x + b.w / 2, b.y + 66);
      ctx.fillText("Villano: " + bosses[n - 1], b.x + b.w / 2, b.y + 92);
      ctx.fillText(locked ? "Bloqueado" : "Desbloqueado", b.x + b.w / 2, b.y + 118);
    });
  }

  drawInfoPanel(ctx, title, lines) {
    const cx = this.viewW / 2;
    ctx.fillStyle = "rgba(0,0,0,.62)";
    ctx.fillRect(cx - 430, 224, 860, 286);
    ctx.strokeStyle = "#8df21e"; ctx.strokeRect(cx - 430, 224, 860, 286);
    ctx.textAlign = "center";
    ctx.fillStyle = "#8df21e"; ctx.font = "32px Consolas"; ctx.fillText(title, cx, 270);
    ctx.fillStyle = "#fff"; ctx.font = "18px Consolas";
    lines.forEach((line, i) => ctx.fillText(line, cx, 315 + i * 32));
    this.currentMenuButtons().filter((b) => b.id === "back" || this.menuMode === "settings").forEach((b, i) => this.drawMenuButton(ctx, b, i === this.menuFocus || this.pointInRect(this.menuPointer, b)));
  }

  drawSettingsPanel(ctx) {
    const cx = this.viewW / 2;
    ctx.fillStyle = "rgba(0,0,0,.62)";
    ctx.fillRect(cx - 430, 206, 860, 430);
    ctx.strokeStyle = "#8df21e"; ctx.strokeRect(cx - 430, 206, 860, 430);
    ctx.textAlign = "center";
    ctx.fillStyle = "#8df21e"; ctx.font = "32px Consolas"; ctx.fillText("Configuracion", cx, 252);
    ctx.fillStyle = "#d1d7dc"; ctx.font = "15px Consolas"; ctx.fillText("Enter/clic para cambiar. Pantalla completa se solicita desde interaccion.", cx, 276);
    this.currentMenuButtons().forEach((b, i) => this.drawMenuButton(ctx, b, i === this.menuFocus || this.pointInRect(this.menuPointer, b)));
  }

  drawTransform() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(0,0,0,.78)"; ctx.fillRect(0, 0, this.viewW, this.viewH);
    ctx.fillStyle = "#8df21e"; ctx.textAlign = "center"; ctx.font = "36px Consolas";
    ctx.fillText("Selecciona transformacion", this.viewW / 2, 125);
    const forms = ["fuerte", "veloz", "fuego", "agil", "resistente"];
    const startX = Math.max(20, (this.viewW - 980) / 2);
    forms.forEach((f, i) => {
      const x = startX + i * 205;
      ctx.fillStyle = "#101610"; ctx.fillRect(x, 230, 160, 250);
      ctx.strokeStyle = i === this.transformSelection ? "#ffffff" : AlienForms[f].color;
      ctx.lineWidth = i === this.transformSelection ? 4 : 1;
      ctx.strokeRect(x, 230, 160, 250);
      ctx.lineWidth = 1;
      ctx.drawImage(this.assets.get("alien_" + f), x + 30, 255, 100, 120);
      ctx.fillStyle = "#fff"; ctx.font = "18px Consolas";
      const keys = ["1/O", "2/I", "3/K", "4/E", "5/Q"];
      ctx.fillText(keys[i] + ". " + AlienForms[f].nombre, x + 80, 410);
      ctx.font = "13px Consolas"; ctx.fillText("Dano " + AlienForms[f].damage + " Vel " + AlienForms[f].speed, x + 80, 440);
    });
    ctx.textAlign = "left";
  }

  drawOverlay(title, lines) {
    this.ctx.fillStyle = "rgba(0,0,0,.7)"; this.ctx.fillRect(0, 0, this.viewW, this.viewH);
    this.drawCentered(title, lines);
  }

  drawCentered(title, lines = []) {
    const ctx = this.ctx;
    const cx = this.viewW / 2;
    ctx.fillStyle = "#8df21e"; ctx.textAlign = "center"; ctx.font = "44px Consolas"; ctx.fillText(title, cx, 320);
    ctx.fillStyle = "#fff"; ctx.font = "22px Consolas"; lines.forEach((l, i) => ctx.fillText(l, cx, 370 + i * 34));
    ctx.textAlign = "left";
  }

  drawVictory() {
    const ctx = this.ctx;
    const v = this.victory || { t: 9, skipped: true, particles: [] };
    const t = v.t;
    const cx = this.viewW / 2;
    const cy = this.viewH / 2;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.58)";
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    const rayCount = 10;
    ctx.globalAlpha = 0.18 + Math.sin(t * 4) * 0.04;
    ctx.strokeStyle = "#8df21e";
    ctx.lineWidth = 2;
    for (let i = 0; i < rayCount; i++) {
      const a = t * 0.18 + i * Math.PI * 2 / rayCount;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 6);
      ctx.lineTo(cx + Math.cos(a) * 700, cy + 6 + Math.sin(a) * 380);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of v.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    const pulse = 1 + Math.sin(t * 7) * 0.08;
    ctx.save();
    ctx.translate(cx, 210);
    ctx.scale(pulse, pulse);
    ctx.drawImage(this.assets.get("omnitrix"), -62, -62, 124, 124);
    ctx.strokeStyle = "rgba(141,242,30,.82)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 88 + Math.sin(t * 5) * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(cx, 380 + Math.sin(t * 5) * 4);
    ctx.scale(1.08, 1.08);
    const hero = this.assets.get(this.player.form ? "alien_" + this.player.form : "ben");
    ctx.drawImage(hero, -48, -95, 96, 176);
    ctx.fillStyle = "#8df21e";
    ctx.fillRect(34, -88, 34, 8);
    ctx.restore();
    ctx.strokeStyle = "rgba(217,255,63,.72)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 360, Math.min(250, 24 + t * 70), 0, Math.PI * 2);
    ctx.stroke();
    const showTitle = t > 0.85 || v.skipped;
    const showSubtitle = t > 1.55 || v.skipped;
    const showStats = t > 2.8 || v.skipped;
    const showButtons = v.skipped || t > 5.2;
    if (showTitle) {
      const a = clamp((t - 0.85) / 0.7, 0, 1);
      ctx.globalAlpha = v.skipped ? 1 : a;
      ctx.textAlign = "center";
      ctx.font = "46px Consolas";
      ctx.shadowColor = "#8df21e";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#d9ff3f";
      ctx.fillText("MISION CUMPLIDA!", cx, 96);
      ctx.shadowBlur = 0;
    }
    if (showSubtitle) {
      ctx.globalAlpha = v.skipped ? 1 : clamp((t - 1.55) / 0.7, 0, 1);
      ctx.font = "20px Consolas";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("Has derrotado a todos los villanos y completado los 3 niveles", cx, 132);
    }
    if (showStats) {
      ctx.globalAlpha = v.skipped ? 1 : clamp((t - 2.8) / 0.7, 0, 1);
      const lines = [
        "Tiempo total: " + this.stats.time.toFixed(1) + "s",
        "Enemigos derrotados: " + this.stats.defeated,
        "Jefes derrotados: " + (this.stats.bosses || 3),
        "Vidas restantes: " + this.player.lives,
        "Mejor combo: " + this.stats.combos,
        "Checkpoints encontrados: " + this.stats.checkpoints,
        "Puntuacion final: " + this.score
      ];
      ctx.fillStyle = "rgba(0,0,0,.48)";
      ctx.fillRect(cx - 270, 430, 540, 128);
      ctx.strokeStyle = "rgba(141,242,30,.78)";
      ctx.strokeRect(cx - 270, 430, 540, 128);
      ctx.fillStyle = "#ffffff";
      ctx.font = "16px Consolas";
      lines.forEach((line, i) => ctx.fillText(line, cx, 454 + i * 16));
    }
    ctx.globalAlpha = 1;
    if (showButtons) {
      this.victoryButtons().forEach((b) => this.drawMenuButton(ctx, b, this.pointInRect(this.menuPointer, b)));
    } else if (t > 2) {
      ctx.fillStyle = "rgba(255,255,255,.72)";
      ctx.font = "15px Consolas";
      ctx.fillText("Enter, espacio, clic o toque para continuar", cx, 618);
    }
    ctx.textAlign = "left";
    ctx.restore();
  }

  drawDebug(ctx, cam) {
    ctx.strokeStyle = "#ff0";
    for (const p of this.level.platforms) ctx.strokeRect(p.x - cam.x, p.y - cam.y, p.w, p.h);
    ctx.fillStyle = "#fff"; ctx.font = "14px Consolas";
    ctx.fillText("FPS aprox / puerta: " + (this.level.door.open ? "OPEN" : "LOCK") + " vx:" + this.player.vx.toFixed(0), 20, 690);
  }
}

window.game = new Game();

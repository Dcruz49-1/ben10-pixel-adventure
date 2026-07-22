class Player {
  constructor(game) {
    this.game = game;
    this.w = 54; this.h = 92;
    this.lives = 3; this.hp = 100; this.maxHp = 100;
    this.form = null; this.hasOmnitrix = false; this.special = 0;
    this.maxRangedCharges = 10;
    this.rangedCharges = 10;
    this.isRangedReloading = false;
    this.rangedReloadDuration = 10;
    this.rangedReloadRemaining = 0;
    this.respawn = { x: 70, y: 520 };
    this.reset(game.level.start.x, game.level.start.y);
  }

  reset(x, y) {
    Object.assign(this, { x, y, vx: 0, vy: 0, facing: 1, grounded: false, onWall: false, wallDir: 0, jumps: 0, state: "idle" });
    this.coyote = 0; this.jumpBuffer = 0; this.attackCd = 0; this.rangeCd = 0; this.specialCd = 0; this.invuln = 0; this.transformCd = 0; this.combo = 0; this.comboTimer = 0;
    this.attackAction = null;
  }

  stats() {
    return this.form ? AlienForms[this.form] : { speed: 310, jump: 650, damage: 0, ranged: 0, projectileSpeed: 0, range: 0, special: 0, defense: 1, color: "#8df21e", recovery: 0.3 };
  }

  update(dt) {
    const input = this.game.input;
    const s = this.stats();
    this.attackCd -= dt; this.rangeCd -= dt; this.specialCd -= dt; this.invuln -= dt; this.transformCd -= dt; this.comboTimer -= dt;
    this.updateRangedReload(dt);
    this.processAttack(dt);
    if (this.comboTimer <= 0) this.combo = 0;
    if (input.hit("Space", "KeyW", "ArrowUp")) this.jumpBuffer = 0.12;
    this.jumpBuffer -= dt;
    const left = input.down("KeyA", "ArrowLeft");
    const right = input.down("KeyD", "ArrowRight");
    const analog = input.joystick || { x: 0, intensity: 0, active: false };
    const analogActive = analog.active && Math.abs(analog.x) > 0.04;
    const run = input.down("ShiftLeft", "ShiftRight") || (analogActive && analog.intensity > 0.82);
    const keyboardTarget = (right ? 1 : 0) - (left ? 1 : 0);
    const target = analogActive ? analog.x : keyboardTarget;
    if (target) this.facing = target > 0 ? 1 : -1;
    const attackingSlow = this.attackAction ? (this.attackAction.kind === "special" ? 0.35 : 0.55) : 1;
    const analogSpeedScale = analogActive ? clamp(0.48 + analog.intensity * 0.52, 0.48, 1) : 1;
    const maxSpeed = s.speed * analogSpeedScale * (run ? 1.22 : 1) * attackingSlow;
    const accel = this.grounded ? 2100 : 1350;
    this.vx += target * accel * dt;
    if (!target) this.vx *= this.grounded ? Math.pow(0.001, dt) : Math.pow(0.08, dt);
    this.vx = clamp(this.vx, -maxSpeed, maxSpeed);
    if (this.grounded) { this.coyote = 0.1; this.jumps = 0; }
    else this.coyote -= dt;
    if (this.jumpBuffer > 0) this.tryJump(s);
    this.vy += 1680 * dt;
    this.vy = Math.min(this.vy, 980);
    if (this.onWall && !this.grounded && this.vy > 90 && ((this.wallDir < 0 && left) || (this.wallDir > 0 && right))) {
      this.vy = Math.min(this.vy, 160);
      this.state = "wall";
    }
    collideEntityWithWorld(this, this.game.level.platforms, dt);
    if (this.currentPlatform && this.currentPlatform.dx) this.x += this.currentPlatform.dx;
    if (input.hit("KeyO")) this.startMelee();
    if (input.hit("KeyI")) this.startRanged();
    if (input.hit("KeyK")) this.specialAttack();
    if (input.hit("KeyQ") && this.hasOmnitrix && this.transformCd <= 0) this.game.openTransform();
    this.updateState();
    this.checkWorldInteractions();
  }

  tryJump(s) {
    if (this.coyote > 0 || this.grounded) {
      this.vy = -s.jump; this.grounded = false; this.coyote = 0; this.jumpBuffer = 0; this.game.audio.beep(520, 0.06);
    } else if (this.onWall) {
      this.vy = -s.jump * 0.92; this.vx = -this.wallDir * s.speed * 1.05; this.jumpBuffer = 0; this.game.audio.beep(620, 0.06);
    } else if (this.jumps < 1) {
      this.vy = -s.jump * 0.85; this.jumps++; this.jumpBuffer = 0; this.game.particles.burst(this.x + 28, this.y + 80, "#fff", 8);
    }
  }

  startMelee() {
    if (this.attackCd > 0 || this.attackAction) return;
    if (!this.form) {
      this.game.message("Necesitas el Omnitrix para combatir");
      this.attackCd = 0.35;
      return;
    }
    this.combo = Math.min(3, this.combo + 1);
    this.comboTimer = 0.55;
    this.game.stats.combos = Math.max(this.game.stats.combos, this.combo);
    const s = this.stats();
    this.attackCd = s.recovery + 0.16;
    this.attackAction = {
      kind: "melee", t: 0, active: false, hit: false,
      startup: this.combo === 3 ? 0.12 : 0.08,
      activeEnd: this.combo === 3 ? 0.24 : 0.18,
      end: s.recovery + (this.combo === 3 ? 0.22 : 0.14),
      damage: s.damage + (this.combo - 1) * 5,
      charge: this.combo === 3 ? 18 : 10
    };
    this.state = "attacking";
    this.game.audio.beep(170 + this.combo * 55, 0.045, "square");
  }

  startRanged() {
    if (this.rangeCd > 0 || this.attackAction) return;
    if (!this.form) {
      this.game.message("Necesitas el Omnitrix para combatir");
      this.rangeCd = 0.4;
      return;
    }
    if (this.isRangedReloading || this.rangedCharges <= 0) {
      if (!this.isRangedReloading) this.beginRangedReload();
      this.game.message("Recargando ataque a distancia: " + Math.ceil(this.rangedReloadRemaining) + " s");
      this.rangeCd = 0.25;
      return;
    }
    const s = this.stats();
    this.rangeCd = s.kind === "fire" ? 0.48 : s.kind === "dash" ? 0.32 : 0.42;
    this.attackAction = { kind: "range", t: 0, fired: false, startup: 0.12, activeEnd: 0.2, end: 0.32 };
    this.state = "ranged";
  }

  updateRangedReload(dt) {
    if (!this.isRangedReloading) return;
    this.rangedReloadRemaining = Math.max(0, this.rangedReloadRemaining - dt);
    if (this.rangedReloadRemaining <= 0) {
      this.isRangedReloading = false;
      this.rangedCharges = this.maxRangedCharges;
      this.game.message("Ataque a distancia recargado!");
    }
  }

  beginRangedReload() {
    if (this.isRangedReloading) return;
    this.rangedCharges = 0;
    this.isRangedReloading = true;
    this.rangedReloadRemaining = this.rangedReloadDuration;
    this.game.message("Recargando ataque a distancia: 10 s");
  }

  specialAttack() {
    if (!this.form || this.specialCd > 0 || this.attackAction) return;
    if (this.special < 100) {
      this.game.message("Barra especial incompleta");
      this.specialCd = 0.25;
      return;
    }
    const s = this.stats();
    this.special = 0; this.specialCd = 1.0;
    this.attackAction = { kind: "special", t: 0, fired: false, startup: 0.2, activeEnd: 0.42, end: 0.62, damage: s.special };
    this.state = "special";
    this.game.particles.burst(this.x + this.w / 2, this.y + this.h / 2, s.color, 22);
    this.game.audio.beep(680, 0.12, "sawtooth");
  }

  processAttack(dt) {
    const a = this.attackAction;
    if (!a) return;
    a.t += dt;
    if (a.kind === "melee") {
      const wind = this.facing * (a.t < a.startup ? -8 : 12);
      this.game.effects.push({ x: this.x + this.w / 2 + wind, y: this.y + 25, w: 14, h: 28, life: 0.025, color: this.stats().color });
      if (!a.hit && a.t >= a.startup && a.t <= a.activeEnd) {
        const reach = this.combo === 3 ? 92 : 72;
        const box = { x: this.x + (this.facing > 0 ? this.w - 3 : -reach + 3), y: this.y + 16, w: reach, h: 54 };
        a.hit = true;
        this.hitEnemies(a.damage, box, a.charge, this.combo === 3 ? 1.55 : 1);
        this.game.effects.push({ ...box, life: 0.09, color: this.stats().color });
      }
    }
    if (a.kind === "range" && !a.fired && a.t >= a.startup) {
      a.fired = true;
      this.fireProjectile();
    }
    if (a.kind === "special" && !a.fired && a.t >= a.startup) {
      a.fired = true;
      this.resolveSpecial();
    }
    if (a.t >= a.end) this.attackAction = null;
  }

  fireProjectile() {
    const s = this.stats();
    if (this.rangedCharges <= 0 || this.isRangedReloading) return;
    this.rangedCharges = Math.max(0, this.rangedCharges - 1);
    const styles = { fuego: "orb", veloz: "bolt", fuerte: "rock", agil: "slash", resistente: "bolt" };
    const sizes = { fuego: [24, 24], veloz: [30, 8], fuerte: [28, 22], agil: [34, 10], resistente: [36, 14] };
    const [w, h] = sizes[this.form] || [22, 12];
    const handX = this.x + (this.facing > 0 ? this.w - 4 : -w + 4);
    const handY = this.y + 32;
    this.game.projectiles.push(new Projectile(handX, handY, this.facing * s.projectileSpeed, 0, s.ranged, "player", s.color, {
      style: styles[this.form], w, h, range: s.range, life: 1.4, team: Teams.PLAYER, sourceType: "ranged"
    }));
    this.game.particles.burst(handX + w / 2, handY + h / 2, s.color, 8);
    this.game.audio.beep(430 + s.projectileSpeed * 0.2, 0.055, "triangle");
    if (this.rangedCharges === 0) this.beginRangedReload();
  }

  resolveSpecial() {
    const s = this.stats();
    this.game.shake(14);
    if (s.kind === "dash") {
      this.vx = this.facing * 860;
      const box = { x: this.x + (this.facing > 0 ? 0 : -155), y: this.y + 6, w: 210, h: 78 };
      this.hitEnemies(s.special, box, 18, 1.2);
      this.game.effects.push({ ...box, life: 0.22, color: s.color });
    } else if (s.kind === "fire") {
      const box = { x: this.x - 96, y: this.y - 72, w: 250, h: 210 };
      this.hitEnemies(s.special, box, 18, 1.0);
      this.game.effects.push({ ...box, life: 0.26, color: s.color });
    } else if (s.kind === "spin") {
      const box = { x: this.x - 74, y: this.y - 30, w: 210, h: 150 };
      this.hitEnemies(s.special, box, 18, 0.85);
      this.game.effects.push({ ...box, life: 0.22, color: s.color });
    } else if (s.kind === "shield") {
      const box = { x: this.x - 110, y: this.y + 30, w: 275, h: 66 };
      this.invuln = Math.max(this.invuln, 1.0);
      this.hitEnemies(s.special, box, 16, 1.35);
      this.game.effects.push({ ...box, life: 0.26, color: s.color });
    } else {
      const box = { x: this.x - 110, y: this.y + 44, w: 280, h: 70 };
      this.hitEnemies(s.special, box, 18, 1.5);
      this.game.effects.push({ ...box, life: 0.24, color: s.color });
    }
  }

  hitEnemies(damage, box, charge, knock = 1) {
    let hit = false;
    for (const e of this.game.enemies) {
      if (!e.dead && rectsOverlap(box, e)) { e.takeDamage(damage, this.facing * knock, this.game, { team: Teams.PLAYER, owner: "player", sourceType: "melee" }); hit = true; }
    }
    const boss = this.game.boss;
    if (boss && boss.alive && rectsOverlap(box, boss)) { boss.takeDamage(damage, this.facing, this.game, { team: Teams.PLAYER, owner: "player", sourceType: "melee" }); hit = true; this.special += charge * 0.45; }
    if (hit) {
      this.special = clamp(this.special + charge + this.combo * 3, 0, 100);
      this.game.effects.push({ ...box, life: 0.08, color: "#fff" });
      this.game.hitStop = Math.max(this.game.hitStop || 0, 0.045);
    }
  }

  hurt(amount, dir) {
    if (this.invuln > 0) return;
    const final = Math.ceil(amount * this.stats().defense);
    this.hp -= final; this.game.stats.damage += final; this.invuln = 0.85; this.vx = dir * 260; this.vy = -210;
    this.game.shake(7); this.game.audio.beep(90, 0.12, "sawtooth");
    if (this.hp <= 0) this.loseLife();
  }

  loseLife() {
    this.lives--;
    if (this.lives <= 0) { this.game.state = "gameover"; return; }
    this.hp = this.maxHp;
    this.reset(this.respawn.x, this.respawn.y);
    this.game.message("Reaparicion en punto de recuperacion");
  }

  transform(form) {
    this.form = form;
    this.transformCd = 2.0;
    this.state = "transforming";
    this.game.particles.burst(this.x + 28, this.y + 45, "#8df21e", 34);
    this.game.message("Transformacion: " + AlienForms[form].nombre);
  }

  checkWorldInteractions() {
    const level = this.game.level;
    if (rectsOverlap(this, level.omnitrix) && !level.omnitrix.collected && !this.game.transformationMenuOpen) {
      level.omnitrix.collected = true;
      this.hasOmnitrix = true;
      this.game.stats.omnitrix++;
      this.game.particles.burst(level.omnitrix.x + level.omnitrix.w / 2, level.omnitrix.y + level.omnitrix.h / 2, "#8df21e", 38);
      this.game.pickupPulse = { x: level.omnitrix.x + level.omnitrix.w / 2, y: level.omnitrix.y + level.omnitrix.h / 2, life: 0.35 };
      this.game.openTransform();
      this.game.message("Omnitrix encontrado");
    }
    if (rectsOverlap(this, level.checkpoint) && !level.checkpoint.used) {
      level.checkpoint.active = true; level.checkpoint.used = true;
      this.respawn = { x: level.checkpoint.x, y: level.checkpoint.y - 80 };
      this.hp = this.maxHp; this.lives++; this.game.stats.checkpoints++;
      this.game.message("Punto de recuperacion activado: +1 vida");
      this.game.particles.burst(level.checkpoint.x + 30, level.checkpoint.y + 24, "#8df21e", 24);
    }
    if (rectsOverlap(this, level.door) && level.door.open && (this.game.input.hit("KeyE") || this.game.isMobileTouch())) this.game.completeLevel();
    if (this.y > 760) this.hurt(999, -this.facing);
  }

  updateState() {
    if (this.attackAction) this.state = this.attackAction.kind === "range" ? "ranged" : this.attackAction.kind === "special" ? "special" : "attacking";
    else if (this.invuln > 0) this.state = "hurt";
    else if (!this.grounded && this.vy < 0) this.state = "jumping";
    else if (!this.grounded && this.vy >= 0) this.state = "falling";
    else if (Math.abs(this.vx) > 30) this.state = "running";
    else this.state = "idle";
  }

  draw(ctx, cam, assets, debug) {
    const img = this.form ? assets.get("alien_" + this.form) : assets.get("ben");
    const pulse = this.invuln > 0 && Math.floor(performance.now() / 70) % 2 === 0;
    const a = this.attackAction;
    ctx.save();
    ctx.translate(Math.floor(this.x - cam.x + this.w / 2), Math.floor(this.y - cam.y + this.h / 2));
    if (this.facing < 0) ctx.scale(-1, 1);
    const runSquash = this.state === "running" ? Math.sin(performance.now() / 70) * 0.035 : 0;
    const attackLean = a ? (a.kind === "melee" ? (a.t < a.startup ? -0.14 : 0.18) : a.kind === "range" ? -0.1 : 0.08) : 0;
    ctx.rotate(attackLean);
    const squash = 1 + runSquash + (a && a.kind === "special" ? Math.sin(performance.now() / 45) * 0.03 : 0);
    ctx.scale(squash, 1 / squash);
    ctx.globalAlpha = pulse ? 0.45 : 1;
    ctx.drawImage(img, -this.w / 2 - 9, -this.h / 2 - 8, this.w + 18, this.h + 16);
    if (a && a.kind === "melee" && a.t >= a.startup && a.t <= a.activeEnd) {
      ctx.fillStyle = this.stats().color;
      ctx.fillRect(this.w / 2 - 4, -18 + this.combo * 6, 34 + this.combo * 10, 8);
    }
    ctx.restore();
    if (debug) {
      ctx.strokeStyle = "#0ff";
      ctx.strokeRect(this.x - cam.x, this.y - cam.y, this.w, this.h);
      ctx.fillStyle = "#fff";
      ctx.fillText(this.state + " vx:" + this.vx.toFixed(0), this.x - cam.x, this.y - cam.y - 10);
    }
  }
}

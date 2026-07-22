const Teams = { PLAYER: "PLAYER", ENEMY: "ENEMY", ENVIRONMENT: "ENVIRONMENT" };

class Projectile {
  constructor(x, y, vx, vy, damage, owner, color, options = {}) {
    Object.assign(this, {
      x, y, vx, vy, damage, owner, color,
      team: options.team || (owner === "player" ? Teams.PLAYER : owner === "enemy" ? Teams.ENEMY : Teams.ENVIRONMENT),
      sourceType: options.sourceType || "projectile",
      w: options.w || 18,
      h: options.h || 10,
      maxLife: options.life || 3,
      life: options.life || 3,
      range: options.range || 900,
      traveled: 0,
      style: options.style || "bolt",
      pierce: options.pierce || false
    });
  }
  update(dt) {
    const dx = this.vx * dt;
    const dy = this.vy * dt;
    this.x += dx;
    this.y += dy;
    this.traveled += Math.hypot(dx, dy);
    this.life -= dt;
    if (this.traveled > this.range) this.life = 0;
  }
  draw(ctx, cam) {
    const sx = this.x - cam.x;
    const sy = this.y - cam.y;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = this.color;
    ctx.fillRect(sx - Math.sign(this.vx) * 18, sy + this.h / 2 - 2, 18, 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.color;
    if (this.style === "orb") {
      ctx.beginPath(); ctx.arc(sx + this.w / 2, sy + this.h / 2, this.w / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillRect(sx + 5, sy + 4, 5, 5);
    } else if (this.style === "slash") {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sign(this.vx) * -0.45); ctx.fillRect(0, 0, this.w, this.h); ctx.restore();
    } else if (this.style === "rock") {
      ctx.fillRect(sx, sy + 4, this.w, this.h - 6); ctx.fillRect(sx + 6, sy, this.w - 12, this.h);
    } else {
      ctx.fillRect(sx, sy, this.w, this.h);
      ctx.fillStyle = "#fff"; ctx.fillRect(sx + (this.vx > 0 ? this.w - 5 : 1), sy + 2, 4, this.h - 4);
    }
  }
}

class Enemy {
  constructor(data) {
    const hpByLevel = {
      1: { melee: 65, fast: 50, ranged: 55, tank: 100 },
      2: { melee: 85, fast: 65, ranged: 75, tank: 135 },
      3: { melee: 105, fast: 80, ranged: 95, tank: 170 }
    }[data.level];
    const damageByLevel = { 1: { min: 8, max: 12 }, 2: { min: 11, max: 16 }, 3: { min: 14, max: 20 } }[data.level];
    const intervalByType = {
      1: { melee: [1.3, 1.8], fast: [0.9, 1.3], tank: [1.7, 2.2], ranged: [1.4, 1.9] },
      2: { melee: [1.0, 1.5], fast: [0.7, 1.1], tank: [1.4, 1.9], ranged: [1.1, 1.6] },
      3: { melee: [0.8, 1.2], fast: [0.6, 0.9], tank: [1.1, 1.6], ranged: [0.9, 1.3] }
    };
    const stats = {
      melee: { speed: 112, range: 50, color: "#8df21e", damageBias: 0.55 },
      fast: { speed: 178, range: 44, color: "#19d4ff", damageBias: 0.3 },
      ranged: { speed: 96, range: 340, color: "#1fea72", damageBias: 0.45 },
      tank: { speed: 72, range: 60, color: "#a8d936", damageBias: 1 }
    }[data.type];
    Object.assign(this, {
      x: data.x, y: data.y, spawnX: data.x, spawnY: data.y, w: 48, h: 58,
      vx: 0, vy: 0, type: data.type, facing: -1, state: "INTRO",
      hitFlash: 0, attackCd: 0, jumpCd: 0, landTimer: 0, dead: false,
      team: Teams.ENEMY
    });
    this.level = data.level;
    this.maxHp = Math.round(hpByLevel[data.type] * 1.10);
    this.hp = this.maxHp;
    this.speed = stats.speed * (1 + data.level * 0.08) * 1.08;
    this.damage = Math.ceil((damageByLevel.min + (damageByLevel.max - damageByLevel.min) * stats.damageBias) * 1.08);
    this.attackInterval = intervalByType[data.level][data.type].map((v) => v * 0.88);
    this.range = stats.range;
    this.color = stats.color;
    this.stateTimer = 0;
    this.stateTime = 0;
    this.previousState = this.state;
    this.idleTimer = 0;
    this.recoverTimer = 0;
    this.jumpCd = 0;
    this.stuckTimer = 0;
    this.recoverTimer = 0;
    this.attackWindup = 0;
    this.pendingAttack = false;
    this.lastX = data.x;
    this.travelDistance = 0;
    this.targetX = data.x;
    this.targetY = data.y;
    this.actionSerial = 0;
    this.role = "front";
    this.patrolDir = Math.random() > 0.5 ? 1 : -1;
    this.patrolTimer = 0.7 + Math.random() * 0.9;
    if (data.type === "tank") { this.w = 68; this.h = 74; }
  }

  update(game, dt) {
    if (this.dead) return;
    this.vy += 1450 * dt;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.jumpCd -= dt;
    this.landTimer -= dt;
    this.hitFlash -= dt;
    this.recoverTimer -= dt;
    this.patrolTimer -= dt;
    this.stateTimer += dt;
    const player = game.player;
    const targetX = Number.isFinite(this.targetX) ? this.targetX : player.x;
    const dx = player.x - this.x;
    const targetDx = targetX - this.x;
    const dist = Math.abs(dx);
    const targetDist = Math.abs(targetDx);
    this.facing = dx >= 0 ? 1 : -1;
    const maxIdle = { 1: 0.8, 2: 0.6, 3: 0.4 }[this.level];
    const incoming = game.projectiles.find((pr) => pr.team === Teams.PLAYER && Math.abs(pr.x - this.x) < 150 && Math.abs(pr.y - this.y) < 95);
    if (this.hitFlash > 0) {
      this.state = "HURT";
      this.vx *= Math.pow(0.2, dt);
    } else if (this.recoverTimer > 0) {
      this.state = "RECOVER";
      this.vx *= Math.pow(0.34, dt);
      if (targetDist > 95) this.vx += Math.sign(targetDx || dx || 1) * this.speed * 0.18;
    } else if (incoming && this.grounded && this.type !== "tank") {
      this.state = "DODGE";
      this.vx = -Math.sign(incoming.vx || this.facing) * this.speed * 1.25;
      if (Math.random() < 0.018 * this.level) this.vy = -520;
    } else if (dist < 900 + this.level * 90) {
      this.state = targetDist > 150 ? "CHASE" : targetDist < 38 ? "STRAFE" : "REPOSITION";
      const moveDir = targetDx >= 0 ? 1 : -1;
      if (this.type === "ranged" && dist < 180) this.vx = -this.facing * this.speed * 0.75;
      else if (targetDist > (this.type === "ranged" ? 42 : 28)) this.vx = moveDir * this.speed;
      else this.vx = (this.role === "left" ? -1 : this.role === "right" ? 1 : Math.sign(dx || 1)) * this.speed * 0.28;
      this.considerJump(game, player, dist);
      const verticalOk = Math.abs(player.y - this.y) < (this.type === "ranged" ? 210 : 135);
      const attackRange = this.type === "ranged" ? this.range : this.range + 20;
      if (!this.pendingAttack && this.attackCd <= 0 && dist < attackRange && verticalOk && game.canEnemyAttack(this)) this.attack(game);
    } else {
      this.state = "PATROL";
      if (this.patrolTimer <= 0 || this.onWall) {
        this.patrolDir *= -1;
        this.patrolTimer = 0.7 + Math.random() * 1.1;
      }
      this.vx = this.patrolDir * this.speed * 0.42;
      if (this.grounded && this.jumpCd <= 0 && Math.random() < dt * 0.18) {
        this.vy = -(this.type === "tank" ? 360 : 450);
        this.jumpCd = 1.2;
      }
    }
    const wasGrounded = this.grounded;
    const intendedVx = this.vx;
    collideEntityWithWorld(this, game.level.platforms, dt);
    if (!wasGrounded && this.grounded) { this.state = "LAND"; this.landTimer = 0.16; }
    if (!this.grounded && this.vy < 0) this.state = "JUMP";
    else if (!this.grounded && this.vy >= 0) this.state = "FALL";
    if (Math.abs(this.x - this.lastX) < 1.4 && Math.abs(this.vx) < 10 && this.hitFlash <= 0 && this.recoverTimer <= 0) this.idleTimer += dt;
    else this.idleTimer = 0;
    const movedX = Math.abs(this.x - this.lastX);
    const wantsMove = Math.abs(intendedVx) > 28 || this.state === "CHASE" || this.state === "REPOSITION" || this.onWall;
    if (wantsMove && movedX < 3 && !this.dead && this.hitFlash <= 0) this.stuckTimer += dt;
    else this.stuckTimer = 0;
    this.travelDistance += Math.abs(this.x - this.lastX);
    this.lastX = this.x;
    if (this.idleTimer > maxIdle || this.stuckTimer > 0.8) this.recoverFromStuck(game, false);
    if (this.y > 760 || this.isEmbedded(game)) this.recoverFromStuck(game, true);
  }

  isEmbedded(game) {
    const inner = { x: this.x + 8, y: this.y + 8, w: Math.max(8, this.w - 16), h: Math.max(8, this.h - 18) };
    return game.level.platforms.some((p) => rectsOverlap(inner, p));
  }

  findSafeSpot(game, preferredX = this.x) {
    let best = { x: this.spawnX, y: this.spawnY };
    let bestD = Infinity;
    for (const p of game.level.platforms) {
      if (p.w < this.w + 18) continue;
      const x = clamp(preferredX, p.x + 8, p.x + p.w - this.w - 8);
      const y = p.y - this.h;
      if (y < 40 || y > 650) continue;
      const d = Math.abs(x - preferredX) + Math.abs(y - this.y) * 0.35;
      if (d < bestD) { best = { x, y }; bestD = d; }
    }
    return best;
  }

  recoverFromStuck(game, forced = false) {
    this.actionSerial++;
    const dirToPlayer = Math.sign(game.player.x - this.x) || this.facing || 1;
    const escape = this.onWall ? -this.wallDir || -dirToPlayer : (this.role === "left" ? -1 : this.role === "right" ? 1 : dirToPlayer);
    this.pendingAttack = false;
    game.releaseEnemyAttack?.(this);
    this.recoverTimer = 0;
    this.attackCd = Math.min(this.attackCd, 0.35);
    this.vx = escape * this.speed * (forced ? 1.15 : 0.95);
    if (this.grounded || forced) {
      this.vy = -(this.type === "tank" ? 430 : this.type === "fast" ? 620 : 540);
      this.jumpCd = 0.65;
    }
    this.state = "REPOSITION";
    this.idleTimer = 0;
    this.stuckTimer = 0;
    if (forced) {
      const safe = this.findSafeSpot(game, this.x);
      this.x = safe.x;
      this.y = safe.y;
      this.vx = escape * this.speed * 0.8;
      this.vy = 0;
      game.particles.burst(this.x + this.w / 2, this.y + this.h / 2, this.color, 12);
    }
  }

  considerJump(game, player, dist) {
    if (!this.grounded || this.jumpCd > 0) return;
    const dy = player.y - this.y;
    const playerHigher = dy < -30 && dy > -310 && dist < (this.type === "fast" ? 520 : this.type === "tank" ? 330 : 440);
    const blocked = this.onWall || game.level.platforms.some((p) => {
      const probe = { x: this.x + (this.facing > 0 ? this.w + 4 : -16), y: this.y + this.h - 24, w: 14, h: 22 };
      return rectsOverlap(probe, p);
    });
    const landing = game.level.platforms.some((p) => {
      const targetX = this.x + this.facing * Math.min(Math.max(dist * 0.55, 90), this.type === "fast" ? 340 : this.type === "tank" ? 220 : 290);
        return targetX + this.w > p.x && targetX < p.x + p.w && p.y >= this.y - 330 && p.y <= this.y + 145;
    });
    if ((playerHigher || blocked) && landing) {
      this.state = "PREPARE_JUMP";
      this.jumpCd = this.type === "fast" ? 0.65 : this.type === "tank" ? 1.05 : 0.85;
      const jumpPower = this.type === "fast" ? 690 : this.type === "tank" ? 535 : 620;
      this.vy = -jumpPower;
      this.vx = this.facing * (this.type === "fast" ? 315 : this.type === "tank" ? 185 : 250);
    }
  }

  attack(game) {
    if (this.pendingAttack) return;
    const actionSerial = ++this.actionSerial;
    this.state = "PREPARE_ATTACK";
    this.pendingAttack = true;
    this.attackCd = 999;
    this.recoverTimer = 0;
    game.registerEnemyAttack(this);
    const windup = this.type === "fast" ? 0.12 : this.type === "tank" ? 0.24 : 0.17;
    const recovery = this.type === "fast" ? 0.18 : this.type === "tank" ? 0.36 : 0.25;
    game.delayed(windup, () => {
      if (this.dead || this.actionSerial !== actionSerial) { game.releaseEnemyAttack?.(this); return; }
      this.state = "ATTACK";
      this.recoverTimer = recovery;
      if (this.type === "ranged") {
        game.projectiles.push(new Projectile(this.x + this.w / 2, this.y + 24, this.facing * 330, 0, this.damage, "enemy", this.color, { style: "orb", w: 18, h: 18, range: 460, team: Teams.ENEMY }));
        game.audio.beep(260, 0.05, "sawtooth");
      } else if (rectsOverlap({ x: this.x + this.facing * 28, y: this.y + 8, w: 54, h: 42 }, game.player)) {
        game.player.hurt(this.damage, this.facing);
      }
    });
    game.delayed(windup + recovery, () => {
      if (this.actionSerial !== actionSerial) return;
      this.pendingAttack = false;
      this.recoverTimer = 0;
      this.attackCd = this.attackInterval[0] + Math.random() * (this.attackInterval[1] - this.attackInterval[0]);
      game.releaseEnemyAttack?.(this);
      if (!this.dead) this.state = "CHASE";
    });
  }

  takeDamage(amount, dir, game, source = { team: Teams.PLAYER }) {
    if (!source || source.team !== Teams.PLAYER) return;
    this.hp -= amount;
    this.vx = dir * 210;
    this.hitFlash = 0.12;
    game.particles.burst(this.x + this.w / 2, this.y + 25, this.color, 10);
    if (this.hp <= 0) {
      this.dead = true;
      game.stats.defeated++;
      game.score += 120;
      game.audio.beep(110, 0.12, "triangle");
    }
  }

  draw(ctx, cam, debug, assets) {
    if (this.dead) return;
    ctx.save();
    const bob = this.landTimer > 0 ? 5 : (this.state === "JUMP" || this.state === "FALL") ? -3 : this.state === "CHASE" ? Math.sin(performance.now() / 110 + this.x) * 3 : Math.sin(performance.now() / 260 + this.x) * 1.5;
    const lean = clamp(this.vx / 700, -0.12, 0.12);
    ctx.translate(Math.floor(this.x - cam.x + this.w / 2), Math.floor(this.y - cam.y + this.h / 2 + bob));
    if (this.facing > 0) ctx.scale(-1, 1);
    ctx.rotate(lean);
    const img = assets && assets.get("minion_" + this.type) || null;
    if (this.hitFlash > 0) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "#fff";
      ctx.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
      ctx.globalAlpha = 1;
    }
    if (img) ctx.drawImage(img, -this.w / 2 - 6, -this.h / 2 - 8, this.w + 12, this.h + 16);
    else {
      ctx.fillStyle = this.color;
      ctx.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
    }
    ctx.restore();
    ctx.fillStyle = "#111";
    ctx.fillRect(this.x - cam.x, this.y - cam.y - 10, this.w, 8);
    ctx.fillStyle = "#8df21e";
    ctx.fillRect(this.x - cam.x + 1, this.y - cam.y - 9, (this.w - 2) * Math.max(0, this.hp / this.maxHp), 6);
    if (debug) {
      ctx.strokeStyle = "#ff0";
      ctx.strokeRect(this.x - cam.x, this.y - cam.y, this.w, this.h);
      ctx.fillStyle = "#fff";
      ctx.fillText(this.state + " " + this.role + " cd:" + Math.max(0, this.attackCd).toFixed(1) + " mv:" + Math.round(this.travelDistance), this.x - cam.x, this.y - cam.y - 18);
    }
  }
}

class Boss {
  constructor(data, img) {
    Object.assign(this, data);
    this.img = img;
    this.vx = 0; this.vy = 0; this.facing = -1;
    this.attackCd = 1.2; this.warn = 0; this.phase = 1; this.deadTimer = 0;
    this.state = "IDLE"; this.attackName = ""; this.hurtTimer = 0; this.stun = 0; this.phasePulse = 0;
    this.defeating = false; this.defeatDone = false; this.ghosts = [];
    this.team = Teams.ENEMY;
    this.lastAttack = null;
    this.repeatAttack = 0;
    this.safeX = data.x;
    this.safeY = data.y;
    this.stateTimer = 0;
    this.idleTimer = 0;
    this.recoverTimer = 0;
    this.jumpCd = 0;
    this.introTimer = 0;
    this.battleActive = false;
    this.spawnChecked = false;
    this.stuckTimer = 0;
    this.lastX = data.x;
    this.travelDistance = 0;
    this.attackHistory = [];
    this.actionSerial = 0;
    this.stuckRecoveries = 0;
    this.debugInfo = null;
  }

  ensureSpawnInArena(game) {
    if (this.spawnChecked) return;
    const arenaLeft = Math.max(80, game.level.width - 1420);
    const arenaRight = Math.min(game.level.width - this.w - 180, game.level.door.x - this.w - 110);
    this.x = clamp(this.x, arenaLeft + 120, arenaRight);
    this.safeX = this.x;
    this.safeY = this.y;
    this.lastX = this.x;
    this.maxHp = Math.round(this.maxHp * 1.15);
    this.hp = this.maxHp;
    this.spawnChecked = true;
  }

  arenaBounds(game) {
    return {
      left: Math.max(60, game.level.width - 1520),
      right: Math.min(game.level.width - this.w - 90, game.level.door.x - this.w - 70)
    };
  }

  isEmbedded(game) {
    const inner = { x: this.x + 10, y: this.y + 10, w: Math.max(10, this.w - 20), h: Math.max(10, this.h - 24) };
    return game.level.platforms.some((p) => rectsOverlap(inner, p));
  }

  findSafeSpot(game, preferredX = this.x) {
    const bounds = this.arenaBounds(game);
    let best = { x: this.safeX, y: this.safeY };
    let bestD = Infinity;
    for (const p of game.level.platforms) {
      if (p.w < this.w + 30) continue;
      const x = clamp(preferredX, Math.max(bounds.left, p.x + 12), Math.min(bounds.right, p.x + p.w - this.w - 12));
      const y = p.y - this.h;
      if (y < 40 || y > 650) continue;
      const d = Math.abs(x - preferredX) + Math.abs(y - this.y) * 0.45;
      if (d < bestD) { best = { x, y }; bestD = d; }
    }
    return best;
  }

  recoverFromStuck(game, forced = false) {
    this.actionSerial++;
    const bounds = this.arenaBounds(game);
    const p = game.player;
    let escape = this.onWall ? -this.wallDir || 1 : (this.x < p.x ? -1 : 1);
    if (this.x <= bounds.left + 8) escape = 1;
    if (this.x >= bounds.right - 8) escape = -1;
    this.warn = 0;
    this.recoverTimer = 0.16;
    this.attackCd = Math.min(this.attackCd, 0.38);
    this.vx = escape * (210 + this.level * 46) * (this.phase >= 2 ? 1.2 : 1);
    if (this.grounded || forced) {
      this.vy = -(520 + this.level * 35);
      this.jumpCd = 0.5;
    }
    this.state = "REPOSITION";
    this.stuckTimer = 0;
    this.idleTimer = 0;
    if (forced) {
      const safe = this.findSafeSpot(game, this.x);
      this.x = safe.x;
      this.y = safe.y;
      this.vx = escape * 160;
      this.vy = 0;
      this.safeX = safe.x;
      this.safeY = safe.y;
      game.particles.burst(this.x + this.w / 2, this.y + this.h / 2, "#8df21e", 24);
    }
  }

  shouldActivate(game) {
    const p = game.player;
    const arenaEntry = game.level.width - 1480;
    return p.x > arenaEntry || Math.abs(p.x - this.x) < 1100;
  }

  activateBattle(game) {
    if (this.battleActive) return;
    this.battleActive = true;
    this.intro = true;
    this.introTimer = 0.55;
    this.attackCd = 0.65;
    this.warn = 0;
    this.recoverTimer = 0;
    this.state = "INTRO";
    game.message("Jefe: " + ["Ruinox", "Megaclaw", "Sombra Final"][this.level - 1]);
  }

  update(game, dt) {
    if (this.defeating) {
      this.deadTimer += dt;
      this.vx *= Math.pow(0.02, dt);
      this.vy += 900 * dt;
      collideEntityWithWorld(this, game.level.platforms, dt);
      if (this.deadTimer < 0.8) game.particles.burst(this.x + this.w / 2, this.y + this.h / 2, "#8df21e", 1);
      if (this.deadTimer > 1.55) this.defeatDone = true;
      return;
    }
    this.vy += 1450 * dt;
    this.attackCd -= dt;
    this.attackCd = Math.max(0, this.attackCd);
    this.jumpCd -= dt;
    this.warn -= dt;
    this.recoverTimer -= dt;
    this.hurtTimer -= dt;
    this.stun -= dt;
    this.phasePulse -= dt;
    this.ghosts = this.ghosts.filter((g) => (g.life -= dt) > 0);
    this.ensureSpawnInArena(game);
    const p = game.player;
    const dxToPlayer = p.x - this.x;
    if (Math.abs(dxToPlayer) > 24) this.facing = dxToPlayer > 0 ? 1 : -1;
    if (!this.battleActive && this.shouldActivate(game)) this.activateBattle(game);
    if (!this.battleActive) {
      this.state = "IDLE";
      collideEntityWithWorld(this, game.level.platforms, dt);
      if (this.grounded) { this.safeX = this.x; this.safeY = this.y; }
      return;
    }
    this.introTimer = Math.max(0, this.introTimer - dt);
    this.stateTimer += dt;
    let nextPhase = this.hp < this.maxHp * 0.4 ? 2 : 1;
    if (this.level === 3) nextPhase = this.hp < this.maxHp * 0.3 ? 3 : this.hp < this.maxHp * 0.65 ? 2 : 1;
    if (nextPhase !== this.phase) {
      this.phase = nextPhase;
      this.phasePulse = 0.8;
      this.state = "PHASE_CHANGE";
      game.message(this.level === 3 && nextPhase === 3 ? "Fase final" : "Segunda fase");
      game.particles.burst(this.x + this.w / 2, this.y + 70, "#8df21e", 30);
    }
    if (this.introTimer > 0) {
      this.state = "INTRO";
      this.vx = 0;
    } else if (this.phasePulse > 0) {
      this.state = "PHASE_CHANGE";
      this.vx *= Math.pow(0.25, dt);
    } else if (this.stun > 0) {
      this.state = "HURT";
      this.vx *= Math.pow(0.05, dt);
    } else if (this.warn > 0) {
      this.state = "PREPARE_ATTACK";
    } else if (this.recoverTimer > 0) {
      this.state = "RECOVER";
      this.vx *= Math.pow(0.22, dt);
    } else if (this.intro && this.attackCd <= 0) {
      this.chooseAttack(game);
    } else if (!this.grounded && this.vy < 0) {
      this.state = "JUMP";
    } else if (!this.grounded && this.vy >= 0) {
      this.state = "FALL";
    } else if (Math.abs(this.vx) > 80) {
      this.state = "CHASE";
    } else {
      this.state = "REPOSITION";
    }
    if (this.battleActive && this.introTimer <= 0 && this.phasePulse <= 0 && this.warn <= 0 && this.stun <= 0 && this.recoverTimer <= 0) this.moveActively(game, dt);
    const intendedVx = this.vx;
    collideEntityWithWorld(this, game.level.platforms, dt);
    const bounds = this.arenaBounds(game);
    const arenaLeft = bounds.left;
    const arenaRight = bounds.right;
    if (this.x <= arenaLeft || this.x >= arenaRight) {
      this.x = clamp(this.x, arenaLeft, arenaRight);
      this.vx = (this.x < p.x ? 1 : -1) * Math.max(120, Math.abs(this.vx));
      this.state = "REPOSITION";
    }
    if (this.grounded) { this.safeX = this.x; this.safeY = this.y; }
    if (this.y > 780 || this.isEmbedded(game)) this.recoverFromStuck(game, true);
    const movedX = Math.abs(this.x - this.lastX);
    const wantsMove = Math.abs(intendedVx) > 34 || this.state === "CHASE" || this.state === "REPOSITION" || this.onWall;
    if (wantsMove && movedX < 3 && this.warn <= 0 && !this.defeating) this.stuckTimer += dt;
    else this.stuckTimer = 0;
    this.travelDistance += Math.abs(this.x - this.lastX);
    this.lastX = this.x;
    if (this.stuckTimer > 0.8) this.recoverFromStuck(game, false);
    if (this.state !== this.previousState) {
      this.previousState = this.state;
      this.stateTime = 0;
    } else {
      this.stateTime += dt;
    }
    this.debugInfo = {
      playerX: Math.round(p.x),
      playerY: Math.round(p.y),
      dist: Math.round(Math.abs(p.x - this.x)),
      vx: Math.round(this.vx),
      vy: Math.round(this.vy),
      platform: this.currentPlatform ? Math.round(this.currentPlatform.x) + "," + Math.round(this.currentPlatform.y) : "aire",
      targetX: Math.round(p.x),
      cd: Math.max(0, this.attackCd).toFixed(1),
      stateTime: this.stateTime.toFixed(1),
      stuck: this.stuckTimer.toFixed(1)
    };
    if (Math.abs(this.vx) > 260) this.ghosts.push({ x: this.x, y: this.y, facing: this.facing, life: 0.18 });
  }

  chooseAttack(game) {
    const actionSerial = ++this.actionSerial;
    const p = game.player;
    const dx = Math.abs(p.x - this.x);
    const dy = p.y - this.y;
    let candidates = [];
    if (dx < 170) candidates = [0, 3, 2, 1];
    else if (dx < 520) candidates = [1, dy < -40 ? 2 : 0, 3];
    else candidates = [3, 1, 2];
    if (this.level >= 3 && game.enemies.length < 14) candidates.push(4);
    let pattern = candidates[Math.floor(Math.random() * candidates.length)];
    const recent = this.attackHistory.slice(-3);
    const filtered = candidates.filter((c) => recent.filter((r) => r === c).length < 2);
    if (filtered.length) pattern = filtered[Math.floor(Math.random() * filtered.length)];
    if (pattern === this.lastAttack && this.repeatAttack >= 2) pattern = candidates.find((c) => c !== this.lastAttack) ?? pattern;
    this.repeatAttack = pattern === this.lastAttack ? this.repeatAttack + 1 : 1;
    this.lastAttack = pattern;
    this.attackHistory.push(pattern);
    if (this.attackHistory.length > 3) this.attackHistory.shift();
    this.warn = pattern === 2 ? 0.38 : 0.28;
    this.attackName = ["melee", "rush", "slam", "area", "summon"][pattern] || "melee";
    this.state = "PREPARE_ATTACK";
    const ranges = {
      1: this.phase >= 2 ? [0.76, 1.1] : [1.1, 1.53],
      2: this.phase >= 2 ? [0.6, 0.94] : [0.85, 1.28],
      3: this.phase >= 3 ? [0.39, 0.64] : this.phase === 2 ? [0.5, 0.77] : [0.68, 1.02]
    }[this.level];
    const recovery = pattern === 1 ? 0.38 : pattern === 2 ? 0.46 : 0.32;
    this.attackCd = 999;
    this.recoverTimer = this.warn + recovery;
    game.delayed(this.warn + recovery, () => {
      if (this.defeating || this.actionSerial !== actionSerial) return;
      this.recoverTimer = 0;
      this.attackCd = ranges[0] + Math.random() * (ranges[1] - ranges[0]);
      this.state = "CHASE";
    });
    game.particles.burst(this.x + this.w / 2, this.y + 88, "#8df21e", 8);
    if (pattern === 0) {
      game.delayed(this.warn, () => { if (!this.defeating && this.actionSerial === actionSerial) this.hitArea(game, 112, 58, 0, "melee"); });
    } else if (pattern === 1) {
      game.delayed(this.warn, () => {
        if (this.defeating || this.actionSerial !== actionSerial) return;
        this.vx = this.facing * (520 + this.level * 80 + this.phase * 55);
        this.state = "ATTACK";
        this.hitArea(game, 120, 62, 0, "rush");
      });
    } else if (pattern === 2) {
      this.vy = -540;
      game.delayed(this.warn + 0.18, () => { if (!this.defeating && this.actionSerial === actionSerial) this.hitArea(game, 180, 60, 0, "slam"); });
    } else if (pattern === 3) {
      game.delayed(this.warn, () => {
        if (this.defeating || this.actionSerial !== actionSerial) return;
        if (this.level === 1) {
          const dmg = this.bossDamage("projectile");
          game.projectiles.push(new Projectile(this.x + this.w / 2, this.y + 72, this.facing * 430, -18, dmg, "enemy", "#8df21e", { style: "orb", w: 18, h: 18, range: 560, team: Teams.ENEMY }));
        } else if (this.level === 2) {
          const dmg = this.bossDamage("projectile");
          game.projectiles.push(new Projectile(this.x + this.w / 2, this.y + 70, this.facing * 520, -35, dmg, "enemy", "#8df21e", { style: "orb", w: 24, h: 24, range: 650, team: Teams.ENEMY }));
        } else {
          const dmg = this.bossDamage("projectile");
          game.projectiles.push(new Projectile(this.x + this.w / 2, this.y + 70, this.facing * 540, -20, dmg, "enemy", "#8df21e", { style: "orb", w: 24, h: 24, range: 700, team: Teams.ENEMY }));
          if (this.phase >= 3) game.projectiles.push(new Projectile(this.x + this.w / 2, this.y + 96, this.facing * 500, 35, dmg, "enemy", "#8df21e", { style: "orb", w: 22, h: 22, range: 700, team: Teams.ENEMY }));
          game.hazardsTemp.push({ x: p.x - 90, y: 598, w: 180, h: 52, life: 0.75, damage: this.bossDamage("special"), color: "#8df21e", team: Teams.ENEMY, sourceType: "boss_area" });
        }
      });
    } else if (pattern === 4 && this.level >= 3 && game.enemies.length < 14) {
      game.delayed(this.warn, () => { if (!this.defeating && this.actionSerial === actionSerial) game.enemies.push(new Enemy({ x: this.x - 140, y: this.y, type: "fast", level: 3 })); });
    }
  }

  moveActively(game, dt) {
    const p = game.player;
    const dx = p.x - this.x;
    const dist = Math.abs(dx);
    const phaseBoost = this.phase === 3 ? 1.58 : this.phase === 2 ? 1.30 : 1.1;
    const speed = (150 + this.level * 38) * phaseBoost;
    const tooClose = dist < 105;
    const ideal = this.level === 1 ? 190 : this.level === 2 ? 230 : 260;
    const dodge = game.projectiles.find((pr) => pr.team === Teams.PLAYER && Math.abs(pr.x - this.x) < 180 && Math.abs(pr.y - this.y) < 120);
    if (dodge && this.grounded && this.attackCd > 0.25) {
      this.vx = -Math.sign(dodge.vx || this.facing) * speed * 1.25;
      this.state = "REPOSITION";
      if (this.jumpCd !== undefined && Math.random() < 0.02) this.vy = -430;
      return;
    }
    if (tooClose) {
      this.vx = -this.facing * speed * 0.32;
      this.state = "REPOSITION";
    } else if (dist > ideal) {
      this.vx = this.facing * speed;
      this.state = "CHASE";
    } else {
      this.vx = this.facing * speed * 0.42;
      this.state = "CHASE";
    }
    const playerHigher = p.y < this.y - 45 && dist < 720;
    const playerLower = p.y > this.y + 90 && dist > 180;
    const needsJump = playerHigher || this.onWall || (dist > 280 && Math.random() < dt * (0.9 + this.level * 0.35));
    if (needsJump && this.grounded && this.jumpCd <= 0) {
      this.vy = -(570 + this.level * 45);
      this.vx += this.facing * speed * 0.55;
      this.jumpCd = 0.65;
      this.state = "JUMP";
    } else if (playerLower && this.grounded && Math.random() < dt * (0.8 + this.level * 0.2)) {
      this.vx = this.facing * speed * 1.15;
      this.state = "CHASE";
    }
    const maxIdle = { 1: 0.8, 2: 0.6, 3: 0.4 }[this.level];
    if (Math.abs(this.vx) < 18) this.idleTimer += dt; else this.idleTimer = 0;
    if (this.idleTimer > maxIdle) {
      this.vx = (Math.random() > 0.5 ? 1 : -1) * speed;
      this.idleTimer = 0;
      this.state = "REPOSITION";
    }
  }

  hitArea(game, w, h, damage, kind) {
    damage = this.bossDamage(kind);
    const box = { x: this.x + (this.facing > 0 ? this.w - 10 : -w + 10), y: this.y + 70, w, h };
    this.state = kind || "attack";
    game.effects.push({ x: box.x + box.w / 2 - 8, y: box.y + box.h / 2 - 8, w: 16, h: 16, life: 0.16, color: "#8df21e", shape: "ring" });
    game.particles.burst(box.x + box.w / 2, box.y + box.h / 2, "#8df21e", 14);
    game.shake(kind === "slam" ? 10 : 5);
    if (rectsOverlap(box, game.player)) game.player.hurt(damage, this.facing);
  }

  bossDamage(kind) {
    const table = {
      1: { melee: 16, rush: 20, slam: 23, special: 23, projectile: 18 },
      2: { melee: 21, projectile: 24, rush: 27, slam: 30, special: 30 },
      3: { melee: 27, projectile: 31, rush: 34, slam: 38, special: 38 }
    }[this.level];
    return Math.ceil((table[kind] || table.special || table.melee) * 1.10);
  }

  takeDamage(amount, dir, game, source = { team: Teams.PLAYER }) {
    if (!source || source.team !== Teams.PLAYER) return;
    if (!this.alive || this.defeating) return;
    this.hp -= amount;
    this.vx += dir * 75;
    this.hurtTimer = 0.18;
    this.stun = Math.max(this.stun, 0.06);
    game.particles.burst(this.x + this.w / 2, this.y + 80, "#8df21e", 18);
    if (this.hp <= 0) {
      this.alive = false;
      this.defeating = true;
      this.deadTimer = 0;
      this.state = "DEFEATED";
      this.vx = -this.facing * 180;
      this.vy = -260;
      game.stats.defeated++;
      game.stats.bosses = (game.stats.bosses || 0) + 1;
      game.score += 800 * this.level;
      game.message("Jefe derrotado");
      game.shake(14);
    }
  }

  draw(ctx, cam, debug) {
    const now = performance.now();
    for (const g of this.ghosts) {
      ctx.save();
      ctx.globalAlpha = g.life * 1.2;
      ctx.translate(Math.floor(g.x - cam.x + this.w / 2), Math.floor(g.y - cam.y + this.h / 2));
      if (g.facing > 0) ctx.scale(-1, 1);
      ctx.drawImage(this.img, -this.w / 2, -this.h / 2, this.w, this.h);
      ctx.restore();
    }
    ctx.save();
    const breath = Math.sin(now / 260 + this.level) * 0.025;
    const bob = this.state === "CHASE" || this.state === "ATTACK" ? Math.sin(now / 75) * 5 : Math.sin(now / 360) * 2;
    const prepLean = this.state === "PREPARE_ATTACK" ? -0.12 : this.state === "ATTACK" || this.state === "melee" ? 0.16 : 0;
    const hurtShake = this.hurtTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
    const defeatTilt = this.defeating ? Math.min(0.55, this.deadTimer * 0.35) : 0;
    ctx.translate(Math.floor(this.x - cam.x + this.w / 2 + hurtShake), Math.floor(this.y - cam.y + this.h / 2 + bob));
    if (this.facing > 0) ctx.scale(-1, 1);
    ctx.rotate(prepLean + defeatTilt);
    ctx.scale(1 + breath + (this.phasePulse > 0 ? 0.06 : 0), 1 - breath * 0.5);
    ctx.globalAlpha = this.defeating ? Math.max(0, 1 - Math.max(0, this.deadTimer - 0.6) / 0.95) : 1;
    ctx.drawImage(this.img, -this.w / 2, -this.h / 2, this.w, this.h);
    if (this.warn > 0) {
      ctx.strokeStyle = "#8df21e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, this.h / 2 - 8, 30 + Math.sin(now / 50) * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#d9ff9b";
      ctx.fillRect(-4, -this.h / 2 - 14, 8, 8);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(this.x + this.w / 2 - cam.x, this.y + this.h - 2 - cam.y, this.w * 0.42, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    if (debug) {
      ctx.strokeStyle = "#ff0";
      ctx.strokeRect(this.x - cam.x, this.y - cam.y, this.w, this.h);
      ctx.fillStyle = "#fff";
      const info = this.debugInfo;
      ctx.fillText(this.state + " " + this.attackName + " mv:" + Math.round(this.travelDistance), this.x - cam.x, this.y - cam.y - 34);
      if (info) {
        ctx.fillText("p:" + info.playerX + "," + info.playerY + " d:" + info.dist + " v:" + info.vx + "," + info.vy, this.x - cam.x, this.y - cam.y - 20);
        ctx.fillText("plat:" + info.platform + " tgt:" + info.targetX + " cd:" + info.cd + " st:" + info.stateTime + " stuck:" + info.stuck, this.x - cam.x, this.y - cam.y - 6);
      }
    }
  }
}

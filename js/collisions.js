function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function resolveAxis(entity, platforms, axis) {
  for (const p of platforms) {
    if (!rectsOverlap(entity, p)) continue;
    if (axis === "x") {
      if (entity.vx > 0) entity.x = p.x - entity.w;
      else if (entity.vx < 0) entity.x = p.x + p.w;
      entity.vx = 0;
      entity.onWall = true;
      entity.wallDir = entity.x + entity.w <= p.x + 4 ? 1 : -1;
    } else {
      if (entity.vy > 0) {
        entity.y = p.y - entity.h;
        entity.vy = 0;
        entity.grounded = true;
        entity.currentPlatform = p;
      } else if (entity.vy < 0) {
        entity.y = p.y + p.h;
        entity.vy = 0;
      }
    }
  }
}

function collideEntityWithWorld(entity, platforms, dt) {
  entity.grounded = false;
  entity.onWall = false;
  entity.currentPlatform = null;
  entity.x += entity.vx * dt;
  resolveAxis(entity, platforms, "x");
  entity.y += entity.vy * dt;
  resolveAxis(entity, platforms, "y");
}

function entityCenter(e) {
  return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
}

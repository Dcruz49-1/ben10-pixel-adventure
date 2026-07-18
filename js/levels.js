function makeLevel(index) {
  const themes = [
    { name: "Zona industrial abandonada", bg: ["#26352f", "#111815"], floor: "#59605d", accent: "#8df21e", bossHp: 260, minions: 6, speed: 1 },
    { name: "Laboratorio alienigena", bg: ["#122633", "#070f18"], floor: "#45606b", accent: "#19d4ff", bossHp: 400, minions: 9, speed: 1.2 },
    { name: "Fortaleza final", bg: ["#34172e", "#100711"], floor: "#62505f", accent: "#ff7b1f", bossHp: 600, minions: 12, speed: 1.45 }
  ];
  const t = themes[index - 1];
  const width = [3600, 4600, 5600][index - 1];
  const base = [
    { x: 0, y: 650, w: width, h: 90 },
    { x: 280, y: 535, w: 260, h: 30 },
    { x: 700, y: 470, w: 220, h: 30 },
    { x: 1080, y: 560, w: 280, h: 30 },
    { x: 1500, y: 485, w: 220, h: 30 },
    { x: 1900, y: 410, w: 210, h: 30 },
    { x: 2300, y: 540, w: 260, h: 30 },
    { x: width - 1000, y: 520, w: 280, h: 30 },
    { x: width - 620, y: 460, w: 520, h: 30 }
  ];
  if (index >= 2) {
    base.push({ x: 2700, y: 430, w: 190, h: 26, move: "x", from: 2650, to: 3030, speed: 80 });
    base.push({ x: 3250, y: 350, w: 180, h: 26, move: "y", from: 300, to: 540, speed: 70 });
  }
  if (index >= 3) {
    base.push({ x: 3750, y: 470, w: 170, h: 26, move: "x", from: 3650, to: 4160, speed: 110 });
    base.push({ x: 4350, y: 360, w: 160, h: 26, move: "y", from: 270, to: 555, speed: 90 });
  }
  const hazards = [
    { x: 1380, y: 628, w: 170, h: 22 },
    { x: 2140, y: 628, w: 190, h: 22 }
  ];
  if (index >= 2) hazards.push({ x: 2920, y: 628, w: 250, h: 22 }, { x: 3480, y: 628, w: 240, h: 22 });
  if (index >= 3) hazards.push({ x: 4050, y: 628, w: 260, h: 22 }, { x: 4650, y: 628, w: 300, h: 22 });
  const enemyTypes = ["melee", "fast", "ranged", "tank"];
  const enemies = Array.from({ length: t.minions }, (_, i) => ({
    x: 900 + i * (index === 1 ? 420 : 360),
    y: 500,
    type: enemyTypes[i % enemyTypes.length],
    level: index
  }));
  return {
    index, name: t.name, theme: t, width, height: 720,
    start: { x: 70, y: 520 },
    platforms: base,
    hazards,
    omnitrix: { x: index === 1 ? 1180 : index === 2 ? 3320 : 4440, y: index === 1 ? 490 : index === 2 ? 280 : 290, w: 52, h: 52, collected: false },
    checkpoint: { x: index === 1 ? 1930 : index === 2 ? 2860 : 3840, y: index === 1 ? 350 : index === 2 ? 360 : 400, w: 58, h: 86, active: false, used: false },
    enemies,
    boss: { x: width - 500, y: 330, w: 130, h: 170, hp: t.bossHp, maxHp: t.bossHp, level: index, alive: true, intro: false },
    door: { x: width - 120, y: 355, w: 86, h: 295, open: false }
  };
}

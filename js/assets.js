const AssetPaths = {
  ben: "assets/processed/ben.png",
  omnitrix: "assets/processed/omnitrix.png",
  aliens: {
    fuerte: "assets/processed/alien_fuerte.png",
    resistente: "assets/processed/alien_resistente.png",
    veloz: "assets/processed/alien_veloz.png",
    agil: "assets/processed/alien_agil.png",
    fuego: "assets/processed/alien_fuego.png"
  },
  bosses: [
    "assets/processed/boss_1.png",
    "assets/processed/boss_2.png",
    "assets/processed/boss_3.png"
  ],
  minions: {
    melee: "assets/processed/minion_basic.png",
    fast: "assets/processed/minion_fast.png",
    ranged: "assets/processed/minion_ranged.png",
    tank: "assets/processed/minion_tank.png"
  }
};

const AlienForms = {
  fuerte: { nombre: "Fuerte", speed: 285, jump: 620, damage: 26, ranged: 16, projectileSpeed: 360, range: 480, special: 74, defense: 0.9, color: "#ff7a1a", kind: "quake", recovery: 0.36 },
  veloz: { nombre: "Veloz", speed: 430, jump: 650, damage: 14, ranged: 12, projectileSpeed: 680, range: 620, special: 50, defense: 1.1, color: "#15d6ff", kind: "dash", recovery: 0.22 },
  fuego: { nombre: "Fuego", speed: 330, jump: 640, damage: 18, ranged: 22, projectileSpeed: 500, range: 560, special: 66, defense: 1.0, color: "#ffb21c", kind: "fire", recovery: 0.3 },
  agil: { nombre: "Agil", speed: 360, jump: 760, damage: 17, ranged: 15, projectileSpeed: 590, range: 540, special: 56, defense: 1.0, color: "#81ffd5", kind: "spin", recovery: 0.24 },
  resistente: { nombre: "Resistente", speed: 260, jump: 590, damage: 23, ranged: 17, projectileSpeed: 420, range: 500, special: 68, defense: 0.65, color: "#e8f2df", kind: "shield", recovery: 0.4 }
};

class AssetManager {
  constructor() {
    this.images = {};
  }

  loadImage(key, src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { this.images[key] = img; resolve(img); };
      img.onerror = () => reject(new Error("No se pudo cargar " + src));
      img.src = src;
    });
  }

  async loadAll() {
    const jobs = [
      this.loadImage("ben", AssetPaths.ben),
      this.loadImage("omnitrix", AssetPaths.omnitrix)
    ];
    Object.entries(AssetPaths.aliens).forEach(([key, src]) => jobs.push(this.loadImage("alien_" + key, src)));
    AssetPaths.bosses.forEach((src, i) => jobs.push(this.loadImage("boss_" + (i + 1), src)));
    Object.entries(AssetPaths.minions).forEach(([key, src]) => jobs.push(this.loadImage("minion_" + key, src)));
    await Promise.all(jobs);
  }

  get(key) {
    return this.images[key];
  }
}

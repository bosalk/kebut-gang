import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

export class ParticleSystem {
  readonly points: THREE.Points;
  private readonly particles: Particle[] = [];
  private readonly maxParticles = 240;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private cursor = 0;

  constructor(sprite: THREE.Texture) {
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);

    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        color: new THREE.Color(1, 1, 1),
      });
      this.positions[i * 3 + 1] = -999;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.65,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    spread = 4.5,
    upBias = 2.8,
    life = 0.52,
  ): void {
    const col = new THREE.Color(hexColor);
    for (let i = 0; i < count; i += 1) {
      const p = this.particles[this.cursor];
      if (!p) continue;
      this.cursor = (this.cursor + 1) % this.maxParticles;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.45;
      p.y = y + Math.random() * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.45;
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = upBias + Math.random() * spread * 0.65;
      p.vz = (Math.random() - 0.3) * spread;
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.color.copy(col);
    }
  }

  update(dt: number, worldSpeed: number): void {
    const posAttr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.points.geometry.getAttribute('color') as THREE.BufferAttribute;

    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p || !p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.positions[i * 3 + 1] = -999;
        continue;
      }

      p.vy -= 10.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += (p.vz + worldSpeed * 0.35) * dt;

      const fade = Math.max(0, p.life / p.maxLife);
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
      this.colors[i * 3] = p.color.r * fade;
      this.colors[i * 3 + 1] = p.color.g * fade;
      this.colors[i * 3 + 2] = p.color.b * fade;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (p) p.active = false;
      this.positions[i * 3 + 1] = -999;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

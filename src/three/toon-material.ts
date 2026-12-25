import * as THREE from 'three';

let sharedToonRamp: THREE.DataTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;
let sharedContactShadowTex: THREE.CanvasTexture | null = null;

export const INK_COLOR = 0x1e1624;

export function getToonRamp(): THREE.DataTexture {
  if (sharedToonRamp) return sharedToonRamp;
  // Painterly 4-step cel ramp — keeps warm highlights crisp and cool shadows readable
  const data = new Uint8Array([
    108, 108, 108, 255,
    168, 168, 168, 255,
    220, 220, 220, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonRamp = tex;
  return tex;
}

export function makeToonMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap: getToonRamp(),
    ...params,
  });
}

export function getInkOutlineMaterial(): THREE.MeshBasicMaterial {
  if (sharedOutlineMat) return sharedOutlineMat;
  sharedOutlineMat = new THREE.MeshBasicMaterial({
    color: INK_COLOR,
    side: THREE.BackSide,
  });
  return sharedOutlineMat;
}

/**
 * Adds a lightweight inverted-hull ink outline to a Mesh for cohesive cel-shaded polish.
 */
export function addInkOutline(mesh: THREE.Mesh, thickness = 1.045): void {
  if (mesh.userData['__hasOutline']) return;
  const outline = new THREE.Mesh(mesh.geometry, getInkOutlineMaterial());
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.name = `${mesh.name || 'mesh'}_ink_outline`;
  mesh.add(outline);
  mesh.userData['__hasOutline'] = true;
}

/**
 * Converts loaded GLB PBR materials into cohesive cel-shaded MeshToonMaterials while
 * keeping embedded albedo textures & colors intact, plus optional subtle ink outlines.
 */
export function stylizeObjectToToon(root: THREE.Object3D, outlineThickness = 1.045): void {
  const matCache = new Map<THREE.Material, THREE.MeshToonMaterial>();
  const targets: THREE.Mesh[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name.endsWith('_ink_outline')) return;

    const convertOne = (mat: THREE.Material): THREE.Material => {
      const cached = matCache.get(mat);
      if (cached) return cached;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        // Keep transparent glass crisp instead of flat toon
        if (mat.transparent && mat.opacity < 0.7) {
          return mat;
        }
        const toon = makeToonMaterial({
          color: mat.color.clone(),
          map: mat.map ?? null,
          emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
          emissiveIntensity: mat.emissiveIntensity ?? 0,
          side: mat.side,
          transparent: mat.transparent,
          opacity: mat.opacity,
        });
        matCache.set(mat, toon);
        return toon;
      }
      return mat;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(convertOne);
    } else {
      obj.material = convertOne(obj.material);
    }

    const isGlass =
      !Array.isArray(obj.material) &&
      obj.material instanceof THREE.Material &&
      obj.material.transparent &&
      obj.material.opacity < 0.7;

    if (!isGlass && outlineThickness > 1.0) {
      targets.push(obj);
    }
  });

  // Add outlines outside traversal so we never recurse onto newly created outline meshes
  for (const mesh of targets) {
    addInkOutline(mesh, outlineThickness);
  }
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grd = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grd.addColorStop(0, 'rgba(24, 14, 30, 0.62)');
    grd.addColorStop(0.55, 'rgba(24, 14, 30, 0.28)');
    grd.addColorStop(1, 'rgba(24, 14, 30, 0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedContactShadowTex = tex;
  return tex;
}

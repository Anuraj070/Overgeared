// BowlingLab V26 R2 — Procedural PBR Material & Box-UV Library (100% Local, Zero Network)
// Generates realistic CNC aluminum, bead-blasted cast iron, powder-coated steel, turned bronze,
// diamond-knurled TPU grip elastomer, anodized satin metals, and ribbed HTD belt maps.
// Includes fast box-projection UV generation so OpenCASCADE B-Rep tessellations sample cleanly.

import * as THREE from 'three';

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, repeat = 1, srgb = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Fast box-projection UV generator so B-Rep STEP meshes without UVs show crisp PBR maps. */
export function ensureBoxUVs(geo: THREE.BufferGeometry, uvScale = 3.2): void {
  if (geo.attributes.uv) return;
  const pos = geo.attributes.position;
  if (!pos) return;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (ax >= ay && ax >= az) {
      uvs[i * 2] = y * uvScale;
      uvs[i * 2 + 1] = z * uvScale;
    } else if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * uvScale;
      uvs[i * 2 + 1] = z * uvScale;
    } else {
      uvs[i * 2] = x * uvScale;
      uvs[i * 2 + 1] = y * uvScale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export interface CadPbrLibrary {
  brushedAlBump: THREE.CanvasTexture;
  brushedAlRough: THREE.CanvasTexture;
  castBump: THREE.CanvasTexture;
  castRough: THREE.CanvasTexture;
  powderBump: THREE.CanvasTexture;
  knurlBump: THREE.CanvasTexture;
  bronzeTurnBump: THREE.CanvasTexture;
  beltBump: THREE.CanvasTexture;
  createMaterial: (meshNameUpper: string) => THREE.Material;
  dispose: () => void;
}

export function createCadPbrLibrary(): CadPbrLibrary {
  // 1. Directional Brushed Aluminum
  const [cAlB, gAlB] = makeCanvas(256);
  const [cAlR, gAlR] = makeCanvas(256);
  const rng1 = mulberry32(101);
  gAlB.fillStyle = '#808080';
  gAlB.fillRect(0, 0, 256, 256);
  gAlR.fillStyle = '#484848';
  gAlR.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 105 + Math.floor(rng1() * 52);
    gAlB.fillStyle = `rgb(${v},${v},${v})`;
    gAlB.fillRect(0, y, 256, 1);
    const rv = 56 + Math.floor(rng1() * 34);
    gAlR.fillStyle = `rgb(${rv},${rv},${rv})`;
    gAlR.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 600; i++) {
    const x = rng1() * 256, y = rng1() * 256, len = 18 + rng1() * 90;
    const v = rng1() > 0.5 ? 168 : 88;
    gAlB.fillStyle = `rgba(${v},${v},${v},0.35)`;
    gAlB.fillRect(x, y, len, 1);
  }

  // 2. Bead-Blasted Cast Grey Steel/Iron
  const [cCastB, gCastB] = makeCanvas(256);
  const [cCastR, gCastR] = makeCanvas(256);
  const rng2 = mulberry32(202);
  const imgCB = gCastB.createImageData(256, 256);
  const imgCR = gCastR.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const n = 112 + Math.floor((rng2() + rng2()) * 20);
    const r = 122 + Math.floor(rng2() * 44);
    imgCB.data[i * 4] = imgCB.data[i * 4 + 1] = imgCB.data[i * 4 + 2] = n;
    imgCB.data[i * 4 + 3] = 255;
    imgCR.data[i * 4] = imgCR.data[i * 4 + 1] = imgCR.data[i * 4 + 2] = r;
    imgCR.data[i * 4 + 3] = 255;
  }
  gCastB.putImageData(imgCB, 0, 0);
  gCastR.putImageData(imgCR, 0, 0);

  // 3. Powder-Coated Fine Orange-Peel Steel
  const [cPwdB, gPwdB] = makeCanvas(256);
  const rng3 = mulberry32(303);
  gPwdB.fillStyle = '#808080';
  gPwdB.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = rng3() * 256, y = rng3() * 256, rad = 1.2 + rng3() * 2.8;
    const v = 108 + Math.floor(rng3() * 42);
    gPwdB.fillStyle = `rgba(${v},${v},${v},0.35)`;
    gPwdB.beginPath();
    gPwdB.arc(x, y, rad, 0, Math.PI * 2);
    gPwdB.fill();
  }

  // 4. Diamond-Knurled Shore-75A TPU Grip Pad
  const [cKnB, gKnB] = makeCanvas(256);
  gKnB.fillStyle = '#505050';
  gKnB.fillRect(0, 0, 256, 256);
  gKnB.strokeStyle = '#d8d8d8';
  gKnB.lineWidth = 5;
  for (let k = -256; k < 512; k += 24) {
    gKnB.beginPath(); gKnB.moveTo(k, 0); gKnB.lineTo(k + 256, 256); gKnB.stroke();
    gKnB.beginPath(); gKnB.moveTo(k, 256); gKnB.lineTo(k + 256, 0); gKnB.stroke();
  }

  // 5. Turned Bronze / Brass Lathe Grain (pulleys & spur gears)
  const [cBrB, gBrB] = makeCanvas(256);
  const rng5 = mulberry32(505);
  gBrB.fillStyle = '#808080';
  gBrB.fillRect(0, 0, 256, 256);
  for (let r = 4; r < 180; r += 2) {
    const v = 102 + Math.floor(rng5() * 54);
    gBrB.strokeStyle = `rgb(${v},${v},${v})`;
    gBrB.lineWidth = 1.4;
    gBrB.beginPath();
    gBrB.arc(128, 128, r, 0, Math.PI * 2);
    gBrB.stroke();
  }

  // 6. Fiberglass-Reinforced HTD Rubber Belt Ribbing
  const [cBlt, gBlt] = makeCanvas(256);
  gBlt.fillStyle = '#606060';
  gBlt.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    gBlt.fillStyle = y % 16 === 0 ? '#a8a8a8' : '#3a3a3a';
    gBlt.fillRect(0, y, 256, 4);
  }

  const brushedAlBump = toTex(cAlB, 1.5);
  const brushedAlRough = toTex(cAlR, 1.5);
  const castBump = toTex(cCastB, 2.0);
  const castRough = toTex(cCastR, 2.0);
  const powderBump = toTex(cPwdB, 2.0);
  const knurlBump = toTex(cKnB, 4.0);
  const bronzeTurnBump = toTex(cBrB, 1.2);
  const beltBump = toTex(cBlt, 2.0);

  const allTex = [brushedAlBump, brushedAlRough, castBump, castRough, powderBump, knurlBump, bronzeTurnBump, beltBump];

  const createMaterial = (up: string): THREE.Material => {
    if (up.includes('ESTOP_BUTTON') || up.includes('ESTOP_MUSHROOM')) {
      return new THREE.MeshPhysicalMaterial({ color: 0xc91a1c, roughness: 0.28, metalness: 0.05, clearcoat: 0.45, clearcoatRoughness: 0.22 });
    }
    if (up.includes('ESTOP_COLLAR') || up.includes('ESTOP_GUARD') || up.includes('ESTOP_HOUSING')) {
      return new THREE.MeshStandardMaterial({ color: 0xe3b114, roughness: 0.36, metalness: 0.08, bumpMap: powderBump, bumpScale: 0.0005 });
    }
    if (up.includes('ORANGE') || up.includes('FOOTFLANGE') || up.includes('COLUMNFOOT') || up.includes('CAPPLATE') || up.includes('DRIVEN_HUB') || up.includes('ACCENT') || up.includes('DISTALTRIM') || up.includes('TRIM') || up.includes('SPIDER') || up.includes('NAMEPLATE') || up.includes('ROOTHUB_BENCH') || up.includes('CRADLEFINGER') || up.includes('CRADLE_FINGER') || up.includes('CRADLE_STEM') || up.includes('WRIST_FINGER') || up.includes('GATE_ARTICULATED') || up.includes('GATE_THUMB') || up.includes('KNUCKLE') || up.includes('SHANK') || up.includes('ANCHORLUG') || up.includes('CABLEGUIDE') || up.includes('RAIL_TOP') || up.includes('HANDLE')) {
      // Signature satin anodized burnt-orange CNC finish (echoes high-precision robotics / Fusion 360 aesthetic)
      return new THREE.MeshPhysicalMaterial({
        color: 0xd95619,
        roughness: 0.28,
        metalness: 0.62,
        bumpMap: brushedAlBump,
        bumpScale: 0.0008,
        clearcoat: 0.22,
        clearcoatRoughness: 0.35,
      });
    }
    if (up.includes('TPU')) {
      return new THREE.MeshStandardMaterial({
        color: 0x20242a,
        roughness: 0.84,
        metalness: 0.04,
        bumpMap: knurlBump,
        bumpScale: 0.0020,
      });
    }
    if (up.includes('TENSIONER_IDLER') || up.includes('BUSHING') || up.includes('GREASENIPPLE') || up.includes('TORSIONSPRING')) {
      return new THREE.MeshStandardMaterial({
        color: 0xc89642,
        roughness: 0.24,
        metalness: 0.90,
        bumpMap: bronzeTurnBump,
        bumpScale: 0.0007,
      });
    }
    if (up.includes('PULLEY_DRIVEN_D288_SPOKED')) {
      return new THREE.MeshStandardMaterial({
        color: 0xcad3dc,
        roughness: 0.28,
        roughnessMap: brushedAlRough,
        metalness: 0.90,
        bumpMap: brushedAlBump,
        bumpScale: 0.0009,
      });
    }
    if (up.includes('PULLEY') || up.includes('SPURGEAR')) {
      return new THREE.MeshStandardMaterial({
        color: 0xc09044,
        roughness: 0.26,
        metalness: 0.88,
        bumpMap: bronzeTurnBump,
        bumpScale: 0.0008,
      });
    }
    if (up.includes('SPRING')) {
      return new THREE.MeshStandardMaterial({ color: 0xadb6c0, roughness: 0.22, metalness: 0.96 });
    }
    if (up.includes('BELT') || up.includes('FOOT') || up.includes('CONDUIT') || up.includes('SIGNALDUCT')) {
      return new THREE.MeshStandardMaterial({
        color: 0x16181c,
        roughness: 0.88,
        metalness: 0.04,
        bumpMap: beltBump,
        bumpScale: 0.0012,
      });
    }
    if (up.includes('BASEPLATE') || up.includes('BASE_')) {
      return new THREE.MeshStandardMaterial({
        color: 0x1d232b,
        roughness: 0.56,
        metalness: 0.48,
        bumpMap: powderBump,
        bumpScale: 0.0014,
      });
    }
    if (up.includes('MOTOR') || up.includes('SERVO') || up.includes('STEPPER') || up.includes('COLLAR') || up.includes('SLEEVE') || up.includes('COUPLING') || up.includes('BEARINGINNER') || up.includes('CABLEGUIDE') || up.includes('PHASETRIGGERMODULE') || up.includes('LATCH') || up.includes('LOUVER')) {
      return new THREE.MeshStandardMaterial({
        color: 0x1f252e,
        roughness: 0.36,
        metalness: 0.72,
        bumpMap: brushedAlBump,
        bumpScale: 0.0007,
      });
    }
    if (up.includes('ARM') || up.includes('BEAM') || up.includes('GUARDPOST') || up.includes('GUARDRAIL') || up.includes('ENDBELL') || up.includes('PHASETRIGGERFACE')) {
      return new THREE.MeshStandardMaterial({
        color: 0xcad3dc,
        roughness: 0.30,
        roughnessMap: brushedAlRough,
        metalness: 0.90,
        bumpMap: brushedAlBump,
        bumpScale: 0.0010,
      });
    }
    if (up.includes('SHAFT') || up.includes('PIN') || up.includes('BOLT') || up.includes('TIEROD') || up.includes('BEARINGBALL') || up.includes('BEARINGOUTER') || up.includes('IDLER') || up.includes('LOCKNUT') || up.includes('PUSHROD') || up.includes('DUCTCLIP') || up.includes('CONNECTOR') || up.includes('PLUG') || up.includes('PIVOTNUT')) {
      return new THREE.MeshStandardMaterial({
        color: 0xd9e0e7,
        roughness: 0.16,
        metalness: 0.96,
      });
    }
    if (up.includes('BEARING') || up.includes('PILLOWBLOCK')) {
      return new THREE.MeshStandardMaterial({
        color: 0x626c76,
        roughness: 0.44,
        roughnessMap: castRough,
        metalness: 0.76,
        bumpMap: castBump,
        bumpScale: 0.0018,
      });
    }
    if (up.includes('ENCODER')) {
      return new THREE.MeshStandardMaterial({
        color: 0x1f768c,
        roughness: 0.34,
        metalness: 0.68,
        bumpMap: brushedAlBump,
        bumpScale: 0.0006,
      });
    }
    if (up.includes('GATE') || up.includes('CRADLE') || up.includes('WRIST')) {
      return new THREE.MeshStandardMaterial({
        color: 0x3b4856,
        roughness: 0.34,
        metalness: 0.68,
        bumpMap: brushedAlBump,
        bumpScale: 0.0009,
      });
    }
    if (up.includes('CABINET')) {
      return new THREE.MeshStandardMaterial({
        color: 0x3b444f,
        roughness: 0.56,
        metalness: 0.38,
        bumpMap: powderBump,
        bumpScale: 0.0014,
      });
    }
    if (up.includes('POLYCARBONATE')) {
      return new THREE.MeshPhysicalMaterial({
        color: 0xcbe3f7,
        transparent: true,
        opacity: 0.16,
        roughness: 0.06,
        metalness: 0.04,
        depthWrite: false,
      });
    }
    if (up.includes('GUARD_POST') || up.includes('GUARD_RAIL')) {
      return new THREE.MeshStandardMaterial({
        color: 0x4b5563,
        roughness: 0.48,
        metalness: 0.62,
        bumpMap: powderBump,
        bumpScale: 0.0010,
      });
    }
    if (up.includes('GUARD')) {
      return new THREE.MeshPhysicalMaterial({
        color: 0xcbe3f7,
        transparent: true,
        opacity: 0.16,
        roughness: 0.06,
        metalness: 0.04,
        depthWrite: false,
      });
    }
    // Bead-blasted cast grey structural steel (columns, trestles, gussets, bridge, brackets)
    return new THREE.MeshStandardMaterial({
      color: 0x5c656f,
      roughness: 0.58,
      roughnessMap: castRough,
      metalness: 0.46,
      bumpMap: castBump,
      bumpScale: 0.0022,
    });
  };

  return {
    brushedAlBump,
    brushedAlRough,
    castBump,
    castRough,
    powderBump,
    knurlBump,
    bronzeTurnBump,
    beltBump,
    createMaterial,
    dispose: () => {
      allTex.forEach((t) => t.dispose());
    },
  };
}

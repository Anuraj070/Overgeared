import { beltPoint, beltLength, driveAngles, pulleyRadii } from './transmissionMotion';
import { shoulderHeightM, wristGripOffsetM } from '../physics/configs';
import { createCadPbrLibrary, ensureBoxUVs, type CadPbrLibrary } from './cadMaterials';
// BowlingLab V20 — Stadium Edition Three.js PBR Scene Viewport
// Integrates:
//   - Genuine 360° 3D oval cricket stadium + dynamic scoreboard + instanced crowd
//   - 4 lighting environments (Golden Hour default, Afternoon, Night Match, Engineering Studio)
//   - 5 graphics quality presets (Auto, Performance, Balanced, High, Ultra)
//   - Dynamic live Box3 camera framing (fixes V19 empty grip close-up bug permanently!)
//   - 3D broadcast trajectory ribbon + previous delivery ghosts + impact dust (only on real impact!)
//   - Exact CAD Z-up -> Three.js Y-up hierarchical joint rig

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraPresetId,
  ConfigKey,
  CrowdDensityId,
  DynamicsRecord,
  EnvironmentTheme,
  FlightSample3D,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  RenderDiagnostics,
  SimulationResult,
  ThemeMode,
  WicketFrame,
} from '../types/domain';
import { CAMERA_PRESETS } from './cameraPresets';
import { CameraController } from './CameraController';
import {
  buildCricketStadium,
  BOWLER_STUMP_X,
  STUMP_PLANE_X,
  type ScoreboardData,
  type StadiumRig,
} from './stadiumBuilder';
import {
  loadV21Texture,
} from './pitchTextures';

export interface SceneViewportCallbacks {
  onSelectComponent?: (groupName: string | null) => void;
  onCameraChange?: (azDeg: number, elDeg: number) => void;
  onDiagnostics?: (diag: RenderDiagnostics) => void;
  onContextLost?: (lost: boolean) => void;
}

export interface SceneCameraState {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

const STUMP_H = 0.711;
const STUMP_R = 0.018;
const BAIL_L = 0.096;
const BAIL_R = 0.009;

// Supersample ordinary displays and retain native detail on dense displays.
// Budget extra samples per canvas because dual views also allocate two MSAA buffers.
const RENDER_PROFILES = {
  low:    { minScale: 1,    maxScale: 1,    pixels: 0,         shadowSize: 0 },
  medium: { minScale: 1.35, maxScale: 2,    pixels: 4_194_304, shadowSize: 1024 },
  high:   { minScale: 1.65, maxScale: 2.25, pixels: 6_291_456, shadowSize: 2048 },
  ultra:  { minScale: 2,    maxScale: 3,    pixels: 8_388_608, shadowSize: 4096 },
};

function physToThree(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, z, -y);
}

export class SceneViewport {
  private container: HTMLElement;
  private callbacks: SceneViewportCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private envTex: THREE.Texture | null = null;
  private loader = new GLTFLoader();

  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private disposed = false;

  // Stadium & Environments
  private stadium: StadiumRig;
  private studioEnvGroup = new THREE.Group();
  private pitchStripMesh: THREE.Mesh;
  private currentPitchCondition: PitchConditionId = 'balanced';
  private pitchTexDisposables: THREE.Texture[] = [];

  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private environmentTheme: EnvironmentTheme = 'day_match';
  private uiTheme: ThemeMode = 'dark';
  private graphicsPreset: GraphicsPresetId = 'medium';
  private activeQuality: Exclude<GraphicsPresetId, 'auto'> = 'medium';
  private displayScale = window.devicePixelRatio || 1;
  private crowdDensity: CrowdDensityId = 'partial';

  // CAD Hierarchy & Transforms (GLBs are CAD Z-up; machineRoot rotates -90° around X into Three.js Y-up)
  private machineRoot = new THREE.Group();
  private loadedAssemblyKey: 'v26_servo' | 'v26_benchtop' | null = null;
  private modelCache = new Map<'v26_servo' | 'v26_benchtop', THREE.Group>();
  private cadPbr: CadPbrLibrary = createCadPbrLibrary();
  private jointNodes: {
    shoulder: THREE.Object3D | null;
    wrist: THREE.Object3D | null;
    gate: THREE.Object3D | null;
    ball: THREE.Object3D | null;
  } = { shoulder: null, wrist: null, gate: null, ball: null };
  private partGroups: Record<string, THREE.Object3D[]> = {
    FIX: [], DRIVE: [], ARM: [], WRIST: [], GATE: [], BALL: [], GUARD: [],
  };
  private rotatingDrive: {obj: THREE.Mesh; center: THREE.Vector3; ratio: number}[] = [];
  private beltMarkers: THREE.Mesh[] = [];
  private beltVisual: THREE.Group | null = null;
  private mechanismView = false;
  private mechanismCamera: CameraPresetId = 'full_machine';
  public setMechanismView(enabled: boolean) { this.mechanismView = enabled; }
  private baseLocalPos = new Map<THREE.Object3D, THREE.Vector3>();
  // Pre-allocated scratch vectors to prevent per-frame GC allocations in setSimulationTime
  private readonly _axisY = new THREE.Vector3(0, 1, 0);
  private readonly _axisZ = new THREE.Vector3(0, 0, 1);
  private readonly _tmpRotated = new THREE.Vector3();
  private readonly _tmpBasePos = new THREE.Vector3();

  private explodedFactor = 0;
  private targetExploded = 0;
  private sectionEnabled = false;
  private sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.004);
  private xrayEnabled = false;
  private isolatedGroup: string | null = null;
  private hiddenGroups = new Set<string>();
  private selectedGroup: string | null = null;

  // Dynamic Free Ball + Spin Axis Arrow + Tracked Halo
  private freeBallGroup = new THREE.Group();
  private freeBallHalo: THREE.Mesh;
  private spinAxisArrow: THREE.ArrowHelper;
  private freeBallQuat = new THREE.Quaternion();
  private lastBallSimTime = 0;

  // 5-Body Independent Wicket + Dust Particles (real impulse only!)
  private fieldPropsGroup = new THREE.Group();
  private wicketGroup = new THREE.Group();
  private stumpMeshes: Record<'off' | 'middle' | 'leg', THREE.Mesh>;
  private bailMeshes: Record<'off_bail' | 'leg_bail', THREE.Mesh>;
  private dustPoints: THREE.Points;
  private dustVel: Float32Array;
  private dustTriggered = false;
  private dustAge = 0;

  // Overlays & Trajectory Ribbons
  private overlayRoot = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private overlayFlags: OverlayFlags = {
    velocityVectors: false,
    accelerationVectors: false,
    angularVelocity: false,
    appliedTorque: false,
    gravitationalForce: false,
    contactForces: false,
    jointReactionForces: false,
    centresOfGravity: false,
    jointAxes: false,
    angularDisplacement: false,
    ballTrajectory: false,
    predictedTrajectory: false,
    actualReleasePoint: false,
    intendedReleasePoint: false,
    positionError: false,
    mechanicalLoading: false,
  };
  private velArrow: THREE.ArrowHelper;
  private accArrow: THREE.ArrowHelper;
  private gravArrow: THREE.ArrowHelper;
  private contactArrow: THREE.ArrowHelper;
  private reactionArrow: THREE.ArrowHelper;
  private torqueRing: THREE.Mesh;
  private angVelRing: THREE.Mesh;
  private jointAxesGroup = new THREE.Group();
  private cogGroup = new THREE.Group();
  private actualTrajRibbon: THREE.Mesh | null = null;
  private predTrajLine: THREE.Line | null = null;
  private releaseMarker: THREE.Mesh;
  private intendedMarker: THREE.Mesh;
  private posErrorLine: THREE.Line;
  private bounceRing: THREE.Mesh;
  private targetRing: THREE.Mesh;

  // Authoritative single-owner camera controller (V21)
  private camCtrl!: CameraController;
  private reducedMotion = false;
  private lastRafTime = performance.now();

  // Simulation state & picking
  private simResult: SimulationResult | null = null;
  private currentSimTime = 0;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  // Performance sampling
  private fpsFrames = 0;
  private fpsLastCheck = performance.now();
  private lastFrameMs = 16.6;
  private lastSimComputeMs = 0;
  private lastWorkerMs = 0;

  constructor(container: HTMLElement, callbacks: SceneViewportCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const w = container.clientWidth || 320;
    const h = container.clientHeight || 240;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.resizeBuffer(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTex = this.pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.03, 520);
    const initCam = CAMERA_PRESETS.broadcast_bowling;
    this.camera.position.set(...initCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.reducedMotion;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.16;
    this.controls.maxDistance = 125;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(...initCam.target);
    this.controls.update();
    this.camCtrl = new CameraController(this.camera, this.controls);
    this.camCtrl.applyPreset('broadcast_bowling', true);

    this.controls.addEventListener('change', () => {
      const { azDeg, elDeg } = this.getCameraAzimuthElevation();
      this.callbacks.onCameraChange?.(azDeg, elDeg);
    });

    // Global Lighting Rig (Golden Hour default)
    this.hemiLight = new THREE.HemisphereLight('#c4dcf5', '#3e4e2f', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffd7a3', 2.45);
    this.sunLight.position.set(28, 17, -26);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -24;
    this.sunLight.shadow.bias = -0.00035;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#93c5fd', 0.65);
    this.fillLight.position.set(-18, 14, 24);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#54c8ff', 0.35);
    this.rimLight.position.set(-8, 6, 14);
    this.scene.add(this.rimLight);

    // 1. Genuine 360° 3D Cricket Stadium
    this.stadium = buildCricketStadium();
    this.scene.add(this.stadium.root);

    // 2. Engineering Studio Environment (for Machine & Engineering modes)
    this.buildEngineeringStudioEnvironment();
    this.scene.add(this.studioEnvGroup);

    // 3. Central Rolled Clay Cricket Pitch Strip (20.12 m MCC Law 6.1) + Creases
    this.pitchStripMesh = this.buildPitchSurface();
    this.fieldPropsGroup.add(this.pitchStripMesh);
    this.buildPitchCreasesAndBowlerStumps();
    this.scene.add(this.fieldPropsGroup);

    // 4. Upright CAD Machine Root (Z-up -> Y-up)
    this.machineRoot.rotation.x = -Math.PI / 2;
    this.scene.add(this.machineRoot);

    // 5. Realistic Stitched Red Leather Free Ball + Halo + Spin Axis
    const { group, halo, spinArrow } = this.buildFreeBall();
    this.freeBallGroup = group;
    this.freeBallHalo = halo;
    this.spinAxisArrow = spinArrow;
    this.scene.add(this.freeBallGroup);

    // 6. Grained 5-Body Independent Wicket + Impact Dust System
    const { stumps, bails } = this.buildWicketMeshes();
    this.stumpMeshes = stumps;
    this.bailMeshes = bails;
    this.fieldPropsGroup.add(this.wicketGroup);

    const { points, vel } = this.buildImpactDust();
    this.dustPoints = points;
    this.dustVel = vel;
    this.fieldPropsGroup.add(this.dustPoints);

    // 7. Engineering Overlays & Ghost Trajectory Group
    this.velArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.5, 0x54c8ff, 0.12, 0.06);
    this.accArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.4, 0xffb547, 0.1, 0.05);
    this.gravArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 0.35, 0x94a3b8, 0.09, 0.04);
    this.contactArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.4, 0xff5263, 0.1, 0.05);
    this.reactionArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.45, 0xf59e0b, 0.11, 0.05);
    this.overlayRoot.add(this.velArrow, this.accArrow, this.gravArrow, this.contactArrow, this.reactionArrow);

    this.torqueRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.012, 12, 48, Math.PI * 1.4),
      new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.85 })
    );
    this.angVelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.009, 10, 48, Math.PI * 1.6),
      new THREE.MeshBasicMaterial({ color: 0xc5f82a, transparent: true, opacity: 0.85 })
    );
    this.overlayRoot.add(this.torqueRing, this.angVelRing);

    this.buildJointAxesAndCoG();
    this.overlayRoot.add(this.jointAxesGroup, this.cogGroup);

    this.releaseMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x42d392, wireframe: true })
    );
    this.intendedMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffb547, wireframe: true })
    );
    this.posErrorLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0.01, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0xff5263 })
    );

    this.bounceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.09, 0.19, 32),
      new THREE.MeshBasicMaterial({ color: 0xc5f82a, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this.bounceRing.rotation.x = -Math.PI / 2;
    this.bounceRing.visible = false;

    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.28, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb547, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.set(16.0, 0.008, 0);
    this.targetRing.visible = false;

    this.overlayRoot.add(
      this.releaseMarker,
      this.intendedMarker,
      this.posErrorLine,
      this.bounceRing,
      this.targetRing,
      this.ghostGroup
    );
    this.scene.add(this.overlayRoot);

    this.applyEnvironmentAndTheme();

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private buildPitchSurface(): THREE.Mesh {
    const map = loadV21Texture(`./assets/v22/textures/pitch_v22_${this.currentPitchCondition}_albedo.png`, true);
    const normalMap = loadV21Texture('./assets/v21/textures/pitch_normal.png', false);
    const roughnessMap = loadV21Texture('./assets/v21/textures/pitch_roughness.png', false);
    const aoMap = loadV21Texture('./assets/v21/textures/pitch_ao.png', false);
    this.pitchTexDisposables = [map, normalMap, roughnessMap, aoMap];
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap,
      roughness: 1.0,
      aoMap,
      aoMapIntensity: 0.65,
      metalness: 0.0,
      transparent: true,
    });
    const geo = new THREE.PlaneGeometry(24.8, 3.25);
    geo.setAttribute('uv2', geo.attributes.uv);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(9.086, 0.002, 0);
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildPitchCreasesAndBowlerStumps() {
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.92 });
    const addCrease = (cx: number, cz: number, lenX: number, lenZ: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(lenX, lenZ), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, 0.004, cz);
      this.fieldPropsGroup.add(m);
    };
    for (const endX of [BOWLER_STUMP_X, STUMP_PLANE_X]) {
      const dir = endX < 5 ? 1 : -1;
      addCrease(endX, 0, 0.05, 2.64);
      addCrease(endX + dir * 1.22, 0, 0.05, 3.66);
      for (const side of [-1.32, 1.32]) {
        addCrease(endX - dir * 0.61, side, 2.44, 0.05);
      }
    }

    // Non-striker (bowler end) stumps at x = -0.974 m
    const woodTex = loadV21Texture('./assets/v21/textures/stump_wood_albedo.png', true);
    const woodNorm = loadV21Texture('./assets/v21/textures/stump_wood_normal.png', false);
    const bowlerMat = new THREE.MeshStandardMaterial({ map: woodTex, normalMap: woodNorm, roughness: 0.56, metalness: 0.04 });
    for (const y0 of [-0.096, 0, 0.096]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(STUMP_R, STUMP_R, STUMP_H, 14), bowlerMat);
      st.castShadow = true;
      st.position.copy(physToThree(BOWLER_STUMP_X, y0, STUMP_H / 2));
      this.fieldPropsGroup.add(st);
    }
  }

  private buildEngineeringStudioEnvironment() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.62, metalness: 0.22 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.002, 0);
    floor.receiveShadow = true;
    floor.name = 'studio_floor';
    this.studioEnvGroup.add(floor);

    // Subtle crisp engineering CAD grid centered around the machine datum (0, 0, 0)
    const grid = new THREE.GridHelper(32, 64, 0x38bdf8, 0x233040);
    grid.position.set(0, 0.0005, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    this.studioEnvGroup.add(grid);

    // Concentric machined datum turntable rings beneath machine baseplate
    for (const [rIn, rOut, op] of [[0.72, 0.735, 0.45], [1.15, 1.162, 0.28], [1.65, 1.66, 0.16]] as const) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rIn, rOut, 96),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: op })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.001, 0);
      this.studioEnvGroup.add(ring);
    }

    // Subtle hairline pitch outline (20.12 m) without harsh dark rectangle patch under the machine
    const pitchOutlinePts = [
      new THREE.Vector3(-0.974, 0.0015, -1.525),
      new THREE.Vector3(19.146, 0.0015, -1.525),
      new THREE.Vector3(19.146, 0.0015, 1.525),
      new THREE.Vector3(-0.974, 0.0015, 1.525),
      new THREE.Vector3(-0.974, 0.0015, -1.525),
    ];
    const pitchOutline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pitchOutlinePts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 })
    );
    this.studioEnvGroup.add(pitchOutline);
  }

  private buildFreeBall() {
    const group = new THREE.Group();
    const ballMap = loadV21Texture('./assets/v22/textures/ball_v22_albedo.png', true);
    const ballNormal = loadV21Texture('./assets/v21/textures/ball_leather_normal.png', false);
    const ballRough = loadV21Texture('./assets/v22/textures/ball_v22_roughness.png', false);
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 40, 28),
      new THREE.MeshPhysicalMaterial({
        map: ballMap,
        normalMap: ballNormal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: ballRough,
        roughness: 1.0,
        metalness: 0.04,
        clearcoat: 0.52,
        clearcoatRoughness: 0.24,
      })
    );
    ballMesh.castShadow = true;
    ballMesh.receiveShadow = true;
    group.add(ballMesh);

    const seamMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.78 });
    for (const dz of [-0.0018, 0.0018]) {
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.0363, 0.0012, 8, 48), seamMat);
      seam.position.z = dz;
      group.add(seam);
    }

    // Subtle distance-visibility broadcast halo (keeps ball physically scaled at R=36 mm!)
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.068, 0.088, 24),
      new THREE.MeshBasicMaterial({ color: 0xc5f82a, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    group.add(halo);

    const spinArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 0.24, 0xc5f82a, 0.06, 0.03);
    spinArrow.visible = false;
    group.add(spinArrow);

    group.visible = false;
    return { group, halo, spinArrow };
  }

  private buildWicketMeshes() {
    const woodTex = loadV21Texture('./assets/v21/textures/stump_wood_albedo.png', true);
    const woodNorm = loadV21Texture('./assets/v21/textures/stump_wood_normal.png', false);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, normalMap: woodNorm, roughness: 0.52, metalness: 0.04 });
    const bailMat = new THREE.MeshStandardMaterial({ color: 0xe6c486, roughness: 0.44, metalness: 0.06 });

    const makeStump = (id: 'off' | 'middle' | 'leg', y0: number) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(STUMP_R, STUMP_R, STUMP_H, 16), woodMat.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.copy(physToThree(STUMP_PLANE_X, y0, STUMP_H / 2));
      mesh.userData.group = 'WICKET';
      mesh.name = `stump_${id}`;
      this.wicketGroup.add(mesh);
      return mesh;
    };

    const makeBail = (id: 'off_bail' | 'leg_bail', y0: number) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(BAIL_R, BAIL_R, BAIL_L, 12), bailMat.clone());
      mesh.castShadow = true;
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(physToThree(STUMP_PLANE_X, y0, STUMP_H + BAIL_R));
      mesh.userData.group = 'WICKET';
      mesh.name = id;
      this.wicketGroup.add(mesh);
      return mesh;
    };

    return {
      stumps: {
        off: makeStump('off', -0.096),
        middle: makeStump('middle', 0),
        leg: makeStump('leg', 0.096),
      },
      bails: {
        off_bail: makeBail('off_bail', -0.048),
        leg_bail: makeBail('leg_bail', 0.048),
      },
    };
  }

  private buildImpactDust() {
    const N = 48;
    const pos = new Float32Array(N * 3);
    const vel = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xd8c39b,
      size: 0.055,
      transparent: true,
      opacity: 0.0,
    });
    const points = new THREE.Points(geo, mat);
    points.visible = false;
    return { points, vel };
  }

  private buildJointAxesAndCoG() {
    const makeAxis = (color: number, len: number, name: string) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, len, 12),
        new THREE.MeshBasicMaterial({ color })
      );
      m.rotation.x = Math.PI / 2;
      m.name = name;
      return m;
    };
    this.jointAxesGroup.add(
      makeAxis(0x54c8ff, 0.65, 'axis_shoulder'),
      makeAxis(0xffb547, 0.32, 'axis_wrist'),
      makeAxis(0xc5f82a, 0.24, 'axis_gate')
    );

    const makeCoG = (color: number, name: string) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.032, 0),
        new THREE.MeshBasicMaterial({ color })
      );
      m.name = name;
      return m;
    };
    this.cogGroup.add(
      makeCoG(0x54c8ff, 'cog_arm'),
      makeCoG(0xffb547, 'cog_wrist'),
      makeCoG(0xff5263, 'cog_ball')
    );
  }

  public setPitchCondition(condition: PitchConditionId) {
    if (this.currentPitchCondition === condition) return;
    this.currentPitchCondition = condition;
    this.pitchTexDisposables.forEach((t) => t.dispose());
    const map = loadV21Texture(`./assets/v22/textures/pitch_v22_${condition}_albedo.png`, true);
    const normalMap = loadV21Texture('./assets/v21/textures/pitch_normal.png', false);
    const roughnessMap = loadV21Texture('./assets/v21/textures/pitch_roughness.png', false);
    const aoMap = loadV21Texture('./assets/v21/textures/pitch_ao.png', false);
    this.pitchTexDisposables = [map, normalMap, roughnessMap, aoMap];
    const mat = this.pitchStripMesh.material as THREE.MeshStandardMaterial;
    mat.map = map;
    mat.normalMap = normalMap;
    mat.roughnessMap = roughnessMap;
    mat.aoMap = aoMap;
    mat.needsUpdate = true;
  }

  public setCrowdDensity(density: CrowdDensityId) {
    this.crowdDensity = density;
    this.stadium.setCrowdDensity(density);
  }

  public setTheme(theme: ThemeMode) {
    this.uiTheme = theme;
    this.applyEnvironmentAndTheme();
  }

  public setEnvironment(env: EnvironmentTheme) {
    this.environmentTheme = env;
    this.applyEnvironmentAndTheme();
  }

  public setGraphicsPreset(preset: GraphicsPresetId) {
    this.graphicsPreset = preset;
    this.displayScale = window.devicePixelRatio || 1;
    this.activeQuality = preset === 'auto' ? (this.displayScale >= 2 ? 'medium' : 'high') : preset;
    this.handleResize();
    const { shadowSize } = RENDER_PROFILES[this.activeQuality];
    this.renderer.shadowMap.enabled = shadowSize > 0;
    this.stadium.setGrassTuftsVisible(this.activeQuality !== 'low');
    const shadow = this.sunLight.shadow;
    if (!shadowSize || shadow.mapSize.width !== shadowSize) {
      shadow.map?.dispose();
      shadow.map = null;
      if (shadowSize) shadow.mapSize.set(shadowSize, shadowSize);
    }
  }

  public setScoreboardData(data: ScoreboardData) {
    this.stadium.updateScoreboard(data);
  }

  public setPerfStats(simComputeMs: number, workerMs: number) {
    this.lastSimComputeMs = simComputeMs;
    this.lastWorkerMs = workerMs;
  }

  public addGhostTrajectory(samples: FlightSample3D[], colorHex = 0x54c8ff) {
    if (samples.length < 2) return;
    if (this.ghostGroup.children.length >= 6) {
      const oldest = this.ghostGroup.children[0] as THREE.Line;
      oldest.geometry?.dispose();
      this.ghostGroup.remove(oldest);
    }
    const pts = samples.map((s) => physToThree(s.x, s.y, s.z));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.34 })
    );
    this.ghostGroup.add(line);
  }

  public clearGhostTrajectories() {
    while (this.ghostGroup.children.length) {
      const ch = this.ghostGroup.children.pop() as THREE.Line;
      ch.geometry?.dispose();
    }
  }

  private applyEnvironmentAndTheme() {
    const isStudio = this.environmentTheme === 'engineering_studio';
    this.stadium.setEnvironment(this.environmentTheme);
    this.studioEnvGroup.visible = isStudio;
    this.fieldPropsGroup.visible = !isStudio;
    this.ghostGroup.visible = !isStudio;
    this.bounceRing.visible = !isStudio && this.overlayFlags.ballTrajectory && Boolean(this.simResult?.bouncePoint);
    if (this.actualTrajRibbon) this.actualTrajRibbon.visible = !isStudio && this.overlayFlags.ballTrajectory;
    if (this.predTrajLine) this.predTrajLine.visible = !isStudio && this.overlayFlags.predictedTrajectory;

    if (isStudio) {
      const bg = this.uiTheme === 'light' ? '#e6ecf3' : '#121820';
      this.scene.background = new THREE.Color(bg);
      this.scene.fog = new THREE.FogExp2(bg, 0.042);
      this.scene.environmentIntensity = 1.25;
      const floor = this.studioEnvGroup.getObjectByName('studio_floor') as THREE.Mesh | undefined;
      if (floor && floor.material instanceof THREE.MeshStandardMaterial) {
        floor.material.color.set(this.uiTheme === 'light' ? '#d8e1eb' : '#18202a');
      }
      // Crisp 3-point CNC photography softbox lighting with wide shadow frustum (zero harsh rectangular shadow cutoff!)
      this.sunLight.color.set('#fffaf2');
      this.sunLight.intensity = 2.6;
      this.sunLight.position.set(7, 11, -9);
      this.sunLight.shadow.camera.left = -10;
      this.sunLight.shadow.camera.right = 10;
      this.sunLight.shadow.camera.top = 10;
      this.sunLight.shadow.camera.bottom = -10;
      this.sunLight.shadow.camera.near = 1;
      this.sunLight.shadow.camera.far = 36;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.hemiLight.color.set('#d8e6f5');
      this.hemiLight.groundColor.set('#303843');
      this.hemiLight.intensity = 1.15;
      this.fillLight.color.set('#a8ccf5');
      this.fillLight.intensity = 1.35;
      this.fillLight.position.set(-9, 7, 10);
      this.rimLight.color.set('#ffe4c4');
      this.rimLight.intensity = 0.95;
      this.rimLight.position.set(-4, 6, -11);
      this.renderer.toneMappingExposure = 1.12;
    } else if (this.environmentTheme === 'golden_hour') {
      // Golden Hour — unmistakable warm low amber sun, rich elongated shadows, peach-amber haze
      this.scene.background = new THREE.Color('#6b5862');
      this.scene.fog = new THREE.FogExp2('#c98d59', 0.0029);
      this.scene.environmentIntensity = 0.56;
      this.sunLight.color.set('#ffa34d');
      this.sunLight.intensity = 3.15;
      this.sunLight.position.set(38, 12, -24);
      this.hemiLight.color.set('#ffcf9e');
      this.hemiLight.groundColor.set('#383b24');
      this.hemiLight.intensity = 0.54;
      this.fillLight.color.set('#6f96c4');
      this.fillLight.intensity = 0.42;
      this.rimLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.02;
    } else if (this.environmentTheme === 'overcast') {
      // Cool diffused English test-match overcast lighting (distinctly desaturated & flat)
      this.scene.background = new THREE.Color('#7f8d9c');
      this.scene.fog = new THREE.FogExp2('#9ba7b4', 0.0031);
      this.scene.environmentIntensity = 0.58;
      this.sunLight.color.set('#dce4ee');
      this.sunLight.intensity = 0.72;
      this.sunLight.position.set(10, 38, 12);
      this.hemiLight.color.set('#bcc8d6');
      this.hemiLight.groundColor.set('#333e34');
      this.hemiLight.intensity = 0.92;
      this.fillLight.color.set('#aebbc9');
      this.fillLight.intensity = 0.55;
      this.rimLight.intensity = 0.22;
      this.renderer.toneMappingExposure = 0.98;
    } else if (this.environmentTheme === 'day_match') {
      this.scene.background = new THREE.Color('#6db3e8');
      this.scene.fog = new THREE.FogExp2('#cbe0f2', 0.0021);
      this.scene.environmentIntensity = 1.0;
      this.sunLight.color.set('#fffbf2');
      this.sunLight.intensity = 2.6;
      this.sunLight.position.set(18, 36, 22);
      this.hemiLight.color.set('#cce3fa');
      this.hemiLight.groundColor.set('#3f5434');
      this.hemiLight.intensity = 0.92;
      this.fillLight.color.set('#93c5fd');
      this.fillLight.intensity = 0.68;
      this.rimLight.intensity = 0.28;
      this.renderer.toneMappingExposure = 0.94;
    } else {
      // Believable modern broadcast Night Match — rich navy sky, vivid emerald night turf, glowing VIP suites, ZERO washout & ZERO cones!
      this.scene.background = new THREE.Color('#091326');
      this.scene.fog = new THREE.FogExp2('#0c182c', 0.0021);
      this.scene.environmentIntensity = 0.22;
      this.sunLight.color.set('#c7ddf8');
      this.sunLight.intensity = 0.52;
      this.sunLight.position.set(16, 30, 22);
      this.hemiLight.color.set('#6d97cc');
      this.hemiLight.groundColor.set('#1f3220');
      this.hemiLight.intensity = 0.36;
      this.fillLight.color.set('#7fb2ec');
      this.fillLight.intensity = 0.65;
      this.rimLight.color.set('#b8d6fa');
      this.rimLight.intensity = 0.30;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  public async loadAssembly(configKey: ConfigKey): Promise<void> {
    const key: 'v26_servo' | 'v26_benchtop' = configKey === 'A' ? 'v26_benchtop' : 'v26_servo';
    if (this.loadedAssemblyKey === key) return;
    this.loadedAssemblyKey = key;

    let group = this.modelCache.get(key);
    if (!group) {
      const url = `./models/${key}.glb`;
      const gltf = await this.loader.loadAsync(url);
      group = gltf.scene;
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m) {
              m.clippingPlanes = this.sectionEnabled ? [this.sectionPlane] : [];
              m.clipShadows = true;
            }
          });
        }
      });
      this.modelCache.set(key, group);
    }

    if (this.disposed || this.loadedAssemblyKey !== key) return;
    this.machineRoot.clear();
    const instance = group.clone(true);
    instance.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((m) => m.clone());
        else if (mesh.material) mesh.material = mesh.material.clone();
      }
    });

    this.machineRoot.add(instance);
    this.jointNodes = { shoulder: null, wrist: null, gate: null, ball: null };
    this.partGroups = { FIX: [], DRIVE: [], ARM: [], WRIST: [], GATE: [], BALL: [], GUARD: [] };
    this.baseLocalPos.clear();
    this.rotatingDrive = [];
    this.beltMarkers = [];
    this.beltVisual = null;

    const cadBallTex = loadV21Texture('./assets/v22/textures/ball_v22_albedo.png', true);
    const cadBallNorm = loadV21Texture('./assets/v21/textures/ball_leather_normal.png', false);
    const cadBallRough = loadV21Texture('./assets/v22/textures/ball_v22_roughness.png', false);

    instance.traverse((obj) => {
      const name = obj.name || '';
      const up = name.toUpperCase();

      if (name === 'JOINT_Shoulder') this.jointNodes.shoulder = obj;
      else if (name === 'JOINT_Wrist') this.jointNodes.wrist = obj;
      else if (name === 'JOINT_ThumbGate') this.jointNodes.gate = obj;
      else if (name === 'BALL_Cricket') this.jointNodes.ball = obj;

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        // Generate box-projected UVs so OpenCASCADE B-Rep solids display crisp brushed/cast/knurled PBR maps
        ensureBoxUVs(mesh.geometry, up.includes('TPU') ? 18.0 : up.includes('ARM') || up.includes('CRADLE') || up.includes('THUMB') ? 6.5 : 3.2);
        if (up.includes('SEAM')) {
          mesh.material = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.78 });
        } else if (up.includes('BALL')) {
          mesh.material = new THREE.MeshPhysicalMaterial({
            map: cadBallTex,
            normalMap: cadBallNorm,
            normalScale: new THREE.Vector2(1.0, 1.0),
            roughnessMap: cadBallRough,
            roughness: 1.0,
            metalness: 0.04,
            clearcoat: 0.50,
            clearcoatRoughness: 0.24,
          });
        } else {
          mesh.material = this.cadPbr.createMaterial(up);
        }
      }

      let matchedGrp: string | null = null;
      if (up.includes('GUARD')) matchedGrp = 'GUARD';
      else if (up.startsWith('ENCLOSURE_')) matchedGrp = 'FIX';
      else if (up.startsWith('DRIVE_') || up.startsWith('SENSOR_')) matchedGrp = 'DRIVE';
      else if (up.startsWith('FIX_')) matchedGrp = 'FIX';
      else if (up.startsWith('ARM_')) matchedGrp = 'ARM';
      else if (up.startsWith('WRIST_')) matchedGrp = 'WRIST';
      else if (up.startsWith('GATE_')) matchedGrp = 'GATE';
      else if (up.startsWith('BALL_')) matchedGrp = 'BALL';

      if (matchedGrp) {
        this.partGroups[matchedGrp].push(obj);
        this.baseLocalPos.set(obj, obj.position.clone());
        obj.traverse((child) => { child.userData.group = matchedGrp; });
      }
    });

    // Animate actual CAD meshes about their baked geometry centers, not about world origin.
    instance.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (!/DRIVE_(Pulley_|Shaft_|Rigid_Coupling|CouplingSpider|SpurGear_|Tensioner_Idler|Tensioner_Flange|MotorShaft_|PinionShaft_)/i.test(mesh.name)) return;
      mesh.geometry.computeBoundingBox();
      const center = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
      const isIdler = /Tensioner_Idler|Tensioner_Flange/i.test(mesh.name);
      const isSmall = /Small|MotorShaft_|PinionShaft_|Rigid_Coupling|CouplingSpider/i.test(mesh.name);
      const isSpur = /SpurGear_|PinionShaft_/i.test(mesh.name);
      // Belt pulleys & motor shaft spin SAME sign; external spur gear/pinion shaft & backside belt idler spin OPPOSITE sign!
      const ratio = isIdler
        ? -(pulleyRadii.large / pulleyRadii.idler)
        : isSmall
          ? key === 'v26_servo'
            ? 6
            : isSpur
              ? -3
              : 3
          : 1;
      this.rotatingDrive.push({ obj: mesh, center, ratio });
    // Subtle machined radial witness stripes on BOTH faces (toned down from glaring yellow to crisp hairline steel-white/amber).
      if (/Pulley_|SpurGear_|Tensioner_Idler/i.test(mesh.name)) {
        const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
        const sMat = new THREE.MeshStandardMaterial({ color: 0xf4e4c1, metalness: 0.25, roughness: 0.32 });
        const sGeo = new THREE.BoxGeometry(Math.max(0.0022, size.z * 0.018), 0.0018, size.z * 0.32);
        for (const sgn of [-1, 1]) {
          const line = new THREE.Mesh(sGeo, sMat);
          line.position.copy(center).add(new THREE.Vector3(0, sgn * (size.y / 2 + 0.0010), size.z * 0.24));
          mesh.add(line);
        }
      }
    });
    if (key === 'v26_servo') {
      // Realistic molded HTD 8M timing belt loop: dark neoprene backing + inner molded pitch teeth
      // + subtle amber fiberglass timing witness ticks (replaces clunky floating yellow blocks!).
      const root = instance.getObjectByName('ROOT_V26_Servo');
      if (root) {
        const group = new THREE.Group();
        group.name = 'V26_HTDBeltMotion';
        root.add(group);
        this.beltVisual = group;
        const verts: number[] = [];
        const indices: number[] = [];
        const n = 256;
        for (let i = 0; i <= n; i++) {
          const p = beltPoint((i * beltLength) / n);
          const next = beltPoint((i * beltLength) / n + 0.001);
          const dx = next[0] - p[0], dz = next[2] - p[2], norm = Math.hypot(dx, dz) || 1;
          const nx = dz / norm, nz = -dx / norm;
          // 5.0 mm belt backing matches the exact Fusion 360 HTD-8M belt CAD thickness so the
          // visual belt cleanly meets the Ø56 mm backside tensioner idler at (112.07, -195, 1127.08) mm.
          for (const [offset, y] of [[0.005, -0.0175], [0.005, 0.0175], [0.0, 0.0175], [0.0, -0.0175]]) {
            verts.push(p[0] + nx * offset, p[1] + y, p[2] + nz * offset);
          }
          if (i < n) {
            for (let k = 0; k < 4; k++) {
              const a = i * 4 + k, b = i * 4 + ((k + 1) % 4);
              indices.push(a, b, b + 4, a, b + 4, a + 4);
            }
          }
        }
        const bandGeo = new THREE.BufferGeometry();
        bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        bandGeo.setIndex(indices);
        bandGeo.computeVertexNormals();
        group.add(new THREE.Mesh(bandGeo, new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.90, metalness: 0.05, side: THREE.DoubleSide })));

        // 72 molded rubber inner pitch teeth + subtle fiberglass timing tick every 6th tooth
        const toothGeo = new THREE.BoxGeometry(0.0052, 0.032, 0.0038);
        const tickGeo = new THREE.BoxGeometry(0.0018, 0.0355, 0.0052);
        const toothMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.88, metalness: 0.04 });
        const tickMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.60, metalness: 0.12 });
        const numTeeth = 72;
        for (let i = 0; i < numTeeth; i++) {
          const isTick = i % 6 === 0;
          const marker = new THREE.Mesh(isTick ? tickGeo : toothGeo, isTick ? tickMat : toothMat);
          group.add(marker);
          this.beltMarkers.push(marker);
        }
      }
    }
    this.applyMaterialOverrides();
    if (this.simResult) {
      this.setSimulationTime(this.currentSimTime);
    }
    if(this.mechanismView) this.setCameraPreset(this.mechanismCamera, true);
  }

  public setSimulationResult(res: SimulationResult, targetX = 16.0, targetY = 0.0) {
    this.simResult = res;
    this.freeBallQuat.identity();
    this.lastBallSimTime = 0;
    this.dustTriggered = false;
    this.dustAge = 0;
    this.dustPoints.visible = false;

    if (this.actualTrajRibbon) {
      this.overlayRoot.remove(this.actualTrajRibbon);
      this.actualTrajRibbon.geometry.dispose();
      this.actualTrajRibbon = null;
    }
    if (this.predTrajLine) {
      this.overlayRoot.remove(this.predTrajLine);
      this.predTrajLine.geometry.dispose();
      this.predTrajLine = null;
    }

    // Broadcast 3D Trajectory Ribbon (smooth TubeGeometry!)
    if (res.flight.length > 2) {
      const sampled: THREE.Vector3[] = [];
      const stride = Math.max(1, Math.floor(res.flight.length / 80));
      for (let i = 0; i < res.flight.length; i += stride) {
        const s = res.flight[i];
        sampled.push(physToThree(s.x, s.y, s.z));
      }
      const last = res.flight[res.flight.length - 1];
      sampled.push(physToThree(last.x, last.y, last.z));
      const curve = new THREE.CatmullRomCurve3(sampled);
      const ribbonGeo = new THREE.TubeGeometry(curve, Math.min(120, sampled.length * 2), 0.018, 6, false);
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: res.acceptance.combinedSuccess ? 0x54c8ff : 0xffb547,
        transparent: true,
        opacity: 0.78,
      });
      this.actualTrajRibbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      this.overlayRoot.add(this.actualTrajRibbon);
    }

    if (res.predictedFlight.length > 1) {
      const pts = res.predictedFlight.map((s) => physToThree(s.x, s.y, s.z));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineDashedMaterial({
        color: 0xc5f82a,
        dashSize: 0.35,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.6,
      });
      this.predTrajLine = new THREE.Line(geo, mat);
      this.predTrajLine.computeLineDistances();
      this.overlayRoot.add(this.predTrajLine);
    }

    if (res.bouncePoint) {
      this.bounceRing.position.copy(physToThree(res.bouncePoint.x, res.bouncePoint.y, 0.012));
    }
    this.targetRing.position.copy(physToThree(targetX, targetY, 0.01));

    if (res.out) {
      const act = physToThree(res.out.x, res.out.y, res.out.z);
      const intd = physToThree(res.out.intendedX, 0, res.out.intendedZ);
      this.releaseMarker.position.copy(act);
      this.intendedMarker.position.copy(intd);
      this.posErrorLine.geometry.setFromPoints([act, intd]);
    }

    this.loadAssembly(res.configKey);
    this.setSimulationTime(this.currentSimTime);
  }

  public setTargetMarker(x: number, y: number, visible: boolean) {
    this.targetRing.position.copy(physToThree(x, y, 0.01));
    this.targetRing.visible = visible;
  }

  public setOverlays(flags: OverlayFlags) {
    this.overlayFlags = { ...flags };
    this.updateOverlayVisibility();
  }

  public setExploded(on: boolean, customAmount?: number) {
    this.targetExploded = customAmount !== undefined ? customAmount : (on ? 1 : 0);
  }

  public setSectionCut(on: boolean, offsetM = 0) {
    this.sectionEnabled = on;
    this.sectionPlane.constant = offsetM;
    this.applyMaterialOverrides();
  }

  public setXray(on: boolean) {
    this.xrayEnabled = on;
    this.applyMaterialOverrides();
  }

  public setHiddenGroups(hidden: Set<string>) {
    this.hiddenGroups = new Set(hidden);
    this.applyMaterialOverrides();
  }

  public setIsolatedGroup(group: string | null) {
    this.isolatedGroup = group;
    this.applyMaterialOverrides();
  }

  public setSelectedGroup(group: string | null) {
    this.selectedGroup = group;
    this.applyMaterialOverrides();
  }

  public setCameraLocked(locked: boolean) {
    this.camCtrl.setLocked(locked);
  }

  public getCameraState(): SceneCameraState {
    const st = this.camCtrl.getState();
    return { pos: st.position, target: st.target, fov: st.fov };
  }

  public applyCameraState(st: SceneCameraState) {
    this.camCtrl.applyState({
      position: st.pos,
      target: st.target,
      fov: st.fov,
      preset: this.camCtrl.activePreset,
    });
  }

  public getCameraAzimuthElevation(): { azDeg: number; elDeg: number } {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const r = Math.max(offset.length(), 1e-6);
    const azDeg = (Math.atan2(offset.x, offset.z) * 180) / Math.PI;
    const elDeg = (Math.asin(THREE.MathUtils.clamp(offset.y / r, -1, 1)) * 180) / Math.PI;
    return { azDeg, elDeg };
  }

  // Computes clean Box3 excluding transparent GUARD & diagnostic overlays
  private computeGroupBox(grp: string): THREE.Box3 {
    this.scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    if (grp === 'WICKET') {
      box.setFromObject(this.wicketGroup);
      return box;
    }
    if (grp === 'BALL') {
      if (this.freeBallGroup.visible) {
        box.setFromCenterAndSize(this.freeBallGroup.position, new THREE.Vector3(.074,.074,.074));
        return box;
      }
      if (this.jointNodes.ball) {
        box.setFromObject(this.jointNodes.ball);
        return box;
      }
    }
    if (grp === 'GATE' && this.jointNodes.gate) {
      box.setFromObject(this.jointNodes.gate);
      if (this.freeBallGroup.visible && this.simResult && this.currentSimTime < (this.simResult.out?.time ?? Infinity)) {
        const bBox = new THREE.Box3().setFromCenterAndSize(this.freeBallGroup.position, new THREE.Vector3(0.074,0.074,0.074));
        const gCenter = box.getCenter(new THREE.Vector3());
        const bCenter = bBox.getCenter(new THREE.Vector3());
        if (gCenter.distanceTo(bCenter) < 0.28) box.union(bBox);
      }
      if (!box.isEmpty()) return box;
    }
    if (grp === 'MACHINE') {
      // Complete machine bounding box excluding transparent GUARD, expanded by the full swept
      // reach envelope of the bowling arm + wrist + ball so the arm tip never leaves the viewport
      // during top-dead-center acceleration, release, or follow-through.
      this.machineRoot.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible && o.userData.group !== 'GUARD') {
          box.expandByObject(o);
        }
      });
      if (this.simResult) {
        const shZ = shoulderHeightM(this.simResult.configKey);
        const reach = this.simResult.p.L + this.simResult.p.H + 0.055;
        // Include top-dead-center peak (+Y in Three.js = +Z in physics) and forward/rear swing span (+X/-X)
        box.expandByPoint(new THREE.Vector3(0, shZ + reach, 0));
        box.expandByPoint(new THREE.Vector3(reach * 0.88, shZ + reach * 0.45, 0));
        box.expandByPoint(new THREE.Vector3(-reach * 0.94, shZ - reach * 0.15, 0));
      }
      if (this.freeBallGroup.visible && (!this.simResult?.out || this.currentSimTime <= this.simResult.out.time)) {
        box.expandByPoint(this.freeBallGroup.position.clone().add(new THREE.Vector3(0, 0.05, 0)));
      }
      if (!box.isEmpty()) return box;
    }
    if (grp === 'MOTOR') {
      for (const o of this.partGroups.DRIVE ?? []) {
        const up = (o.name || '').toUpperCase();
        if (o.visible && (up.includes('HG_JR703') || up.includes('STEPPER') || up.includes('MOTORFIN') || up.includes('MOTORSHAFT') || up.includes('MOTORMOU') || up.includes('PINIONSHAFT') || up.includes('PULLEY_SMALL') || up.includes('SPURGEAR_SMALL') || up.includes('COUPLING'))) {
          box.expandByObject(o);
        }
      }
      if (!box.isEmpty()) return box;
    }
    if (grp === 'BEARINGS') {
      // Focus tightly on front pillow block housing, bearing races, visible chrome balls & grease nipple!
      for (const o of this.partGroups.FIX ?? []) {
        const up = (o.name || '').toUpperCase();
        if (o.visible && (up.includes('PILLOWBLOCK_FRONT') || up.includes('BEARINGOUTER') || up.includes('BEARINGINNER') || up.includes('BEARINGBALL') || up.includes('PILLOWBOLT_FRONT') || up.includes('PBBOLT_FRONT') || up.includes('GREASENIPPLE_FRONT'))) {
          if (!up.includes('_REAR')) box.expandByObject(o);
        }
      }
      if (!box.isEmpty()) return box;
    }
    if (grp === 'DRIVE') {
      // Focus tightly on pulleys, belt/gears, tensioner idler, shaft & encoder housing
      for (const o of this.partGroups.DRIVE ?? []) {
        const up = (o.name || '').toUpperCase();
        if (o.visible && (up.includes('PULLEY') || up.includes('SPURGEAR') || up.includes('IDLER') || up.includes('SHAFT') || up.includes('ENCODER') || up.includes('COUPLING') || up.includes('BELT'))) {
          box.expandByObject(o);
        }
      }
      if (!box.isEmpty()) return box;
    }
    if (grp === 'WRIST' && this.jointNodes.wrist) {
      box.setFromObject(this.jointNodes.wrist);
      if (!box.isEmpty()) return box;
    }
    for (const o of this.partGroups[grp] ?? []) {
      if (o.visible && o.userData.group !== 'GUARD') box.expandByObject(o);
    }
    return box;
  }

  // Dynamic live Box3 camera framing via single-owner CameraController
  public setCameraPreset(id: CameraPresetId, instant = false) {
    const preset = CAMERA_PRESETS[id];
    if (!preset) return;
    this.mechanismCamera=id;

    if (preset.exploded !== undefined) this.setExploded(preset.exploded);
    if (preset.section !== undefined) this.setSectionCut(preset.section);

    const dynamicBox = preset.dynamicFocusGroup
      ? this.computeGroupBox(preset.dynamicFocusGroup)
      : null;

    this.camCtrl.applyPreset(
      id,
      instant || this.reducedMotion,
      dynamicBox && !dynamicBox.isEmpty() ? dynamicBox : null
    );
    this.applyMaterialOverrides();
  }

  public focusComponentByGroup(group: string, instant = false) {
    const box = this.computeGroupBox(group);
    if (box.isEmpty()) return;
    // Unobstructed close-up viewing vectors (CAD +Y front -> Three.js -Z)
    const dir =
      group === 'MOTOR'
        ? new THREE.Vector3(0.68, 0.20, -0.70)
        : group === 'BEARINGS'
          ? new THREE.Vector3(0.76, 0.24, -0.60)
          : group === 'DRIVE'
            ? new THREE.Vector3(0.32, 0.14, -0.94)
            : new THREE.Vector3(0.50, 0.22, -0.84);
    this.camCtrl.focusBoundingBox(box, instant || this.reducedMotion, dir);
  }

  public captureDataUrl(): string {
    this.stadium.updateAmbient(performance.now() * 0.001);
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private applyMaterialOverrides() {
    const closeUpHideGuard =
      this.explodedFactor < 0.05 &&
      (this.camCtrl.activePreset === 'thumb_grip_closeup' ||
        this.camCtrl.activePreset === 'wrist_mechanism' ||
        this.camCtrl.activePreset === 'ball_separation' ||
        this.camCtrl.activePreset === 'shoulder_drivetrain');
    this.machineRoot.traverse((obj) => {
      const grp = obj.userData.group as string | undefined;
      if (grp && (obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const hiddenByUser = this.hiddenGroups.has(grp);
        const hiddenByIsolation = this.isolatedGroup !== null && this.isolatedGroup !== grp;
        const hiddenForCloseUp = closeUpHideGuard && grp === 'GUARD';
        mesh.visible = !hiddenByUser && !hiddenByIsolation && !hiddenForCloseUp;

        const isGuard = grp === 'GUARD';
        const isSelected = this.selectedGroup === grp;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          m.clippingPlanes = this.sectionEnabled ? [this.sectionPlane] : [];
          m.clipShadows = true;
          if (m instanceof THREE.MeshStandardMaterial) {
            if (isGuard) {
              m.transparent = true;
              m.opacity = this.xrayEnabled ? 0.1 : 0.22;
            } else {
              m.transparent = this.xrayEnabled;
              m.opacity = this.xrayEnabled ? 0.34 : 1.0;
            }
            m.emissive.set(isSelected ? '#54c8ff' : '#000000');
            m.emissiveIntensity = isSelected ? 0.38 : 0.0;
            m.needsUpdate = true;
          }
        });
      }
    });
    if(this.beltVisual) {
      const visible=!this.hiddenGroups.has('DRIVE') && (!this.isolatedGroup || this.isolatedGroup==='DRIVE');
      this.beltVisual.visible=visible && this.explodedFactor<.01 && !this.sectionEnabled && !this.xrayEnabled;
      for(const obj of this.partGroups.DRIVE) if(obj.name.startsWith('DRIVE_HTD_Belt_')) obj.visible=visible && !this.beltVisual.visible;
    }
  }

  private interpolateRecord(records: DynamicsRecord[], t: number): DynamicsRecord | null {
    if (!records.length) return null;
    if (t <= records[0].time) return records[0];
    if (t >= records[records.length - 1].time) return records[records.length - 1];
    let lo = 0, hi = records.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (records[mid].time <= t) lo = mid; else hi = mid;
    }
    const a = records[lo], b = records[hi];
    const f = (t - a.time) / Math.max(b.time - a.time, 1e-9);
    const lerp = (u: number, v: number) => u + (v - u) * f;
    return {
      ...a,
      time: t,
      q: [lerp(a.q[0], b.q[0]), lerp(a.q[1], b.q[1]), lerp(a.q[2], b.q[2])],
      w: [lerp(a.w[0], b.w[0]), lerp(a.w[1], b.w[1]), lerp(a.w[2], b.w[2])],
      a: [lerp(a.a[0], b.a[0]), lerp(a.a[1], b.a[1]), lerp(a.a[2], b.a[2])],
      x: lerp(a.x, b.x), z: lerp(a.z, b.z),
      vx: lerp(a.vx, b.vx), vz: lerp(a.vz, b.vz),
      ax: lerp(a.ax, b.ax), az: lerp(a.az, b.az),
      force: lerp(a.force, b.force), normal: lerp(a.normal, b.normal),
      tau: [lerp(a.tau[0], b.tau[0]), lerp(a.tau[1], b.tau[1]), lerp(a.tau[2], b.tau[2])],
      shoulderReaction: [lerp(a.shoulderReaction[0], b.shoulderReaction[0]), lerp(a.shoulderReaction[1], b.shoulderReaction[1])],
      held: f < 0.5 ? a.held : b.held,
    };
  }

  private interpolateFlight(flight: FlightSample3D[], t: number): FlightSample3D | null {
    if (!flight.length) return null;
    if (t <= flight[0].t) return flight[0];
    if (t >= flight[flight.length - 1].t) return flight[flight.length - 1];
    let lo = 0, hi = flight.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (flight[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = flight[lo], b = flight[hi];
    const f = (t - a.t) / Math.max(b.t - a.t, 1e-9);
    const lerp = (u: number, v: number) => u + (v - u) * f;
    return {
      t,
      x: lerp(a.x, b.x), y: lerp(a.y, b.y), z: lerp(a.z, b.z),
      vx: lerp(a.vx, b.vx), vy: lerp(a.vy, b.vy), vz: lerp(a.vz, b.vz),
      wx: lerp(a.wx, b.wx), wy: lerp(a.wy, b.wy), wz: lerp(a.wz, b.wz),
      phi: lerp(a.phi, b.phi), speed: lerp(a.speed, b.speed),
      bounced: a.bounced || b.bounced,
    };
  }

  private interpolateWicket(frames: WicketFrame[], t: number): WicketFrame | null {
    if (!frames.length) return null;
    if (t <= frames[0].t) return frames[0];
    if (t >= frames[frames.length - 1].t) return frames[frames.length - 1];
    let lo = 0, hi = frames.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= t) lo = mid; else hi = mid;
    }
    return frames[lo];
  }

  public setSimulationTime(t: number) {
    this.currentSimTime = t;
    const res = this.simResult;
    if (!res) return;

    const shZ = shoulderHeightM(res.configKey);
    const gripOff = wristGripOffsetM(res.configKey);
    const L = res.p.L;
    const H = res.p.H;
    const rec = this.interpolateRecord(res.records, t);
    const q0 = rec ? rec.q[0] : -1.91986;
    const q1 = rec ? rec.q[1] : q0 - 0.2;
    const q2 = rec ? rec.q[2] : q1;
    const isFree = res.out !== null && t >= res.out.time;

    if (this.jointNodes.shoulder) this.jointNodes.shoulder.rotation.set(0, q0, 0);
    if (this.jointNodes.wrist) this.jointNodes.wrist.rotation.set(0, q1 - q0, 0);
    if (this.jointNodes.gate) this.jointNodes.gate.rotation.set(0, q2 - q1, 0);

    const exp = this.explodedFactor;
    const setExpOffset = (grp: string, dx: number, dy: number, dz: number) => {
      for (const obj of this.partGroups[grp] ?? []) {
        const base = this.baseLocalPos.get(obj);
        if (base) obj.position.set(base.x + dx * exp, base.y + dy * exp, base.z + dz * exp);
      }
    };
    setExpOffset('DRIVE', 0, -0.26, 0);
    setExpOffset('GUARD', 0, -0.44, 0);
    setExpOffset('ARM', 0, 0, 0.14);
    setExpOffset('WRIST', 0, 0, 0.20);
    setExpOffset('GATE', 0.14, 0, 0.08);
    const initialQ = res.records[0]?.q[0] ?? q0;
    const drive = driveAngles(q0, initialQ, res.p.ratio, res.configKey === 'A' ? 'gear' : 'belt');
    // Anti-drift exact rigid-body rotation about each rotating mesh's baked center!
    // Uses pre-allocated scratch vectors to avoid per-frame GC pressure.
    for (const { obj, center, ratio } of this.rotatingDrive) {
      this._tmpBasePos.copy(obj.position);
      const angle = (q0 - initialQ) * ratio;
      obj.rotation.y = angle;
      this._tmpRotated.copy(center).applyAxisAngle(this._axisY, angle);
      obj.position.set(
        this._tmpBasePos.x + (center.x - this._tmpRotated.x),
        this._tmpBasePos.y + (center.y - this._tmpRotated.y),
        this._tmpBasePos.z + (center.z - this._tmpRotated.z)
      );
    }
    if (this.beltVisual) {
      const visible = !this.hiddenGroups.has('DRIVE') && (!this.isolatedGroup || this.isolatedGroup === 'DRIVE');
      this.beltVisual.visible = visible && exp < 0.01 && !this.sectionEnabled && !this.xrayEnabled;
      for (const obj of this.partGroups.DRIVE) {
        if (obj.name.startsWith('DRIVE_HTD_Belt_')) obj.visible = visible && !this.beltVisual.visible;
      }
      // Also hide old split static L/R belt spans if present
      for (const obj of this.partGroups.DRIVE) {
        if (obj.name === 'DRIVE_HTD_Belt_Loop') obj.visible = visible && !this.beltVisual.visible;
      }
      for (let i = 0; i < this.beltMarkers.length; i++) {
        const d = (i * beltLength) / this.beltMarkers.length - drive.beltTravel;
        const a = beltPoint(d), b = beltPoint(d + 0.001);
        const dx = b[0] - a[0], dz = b[2] - a[2], norm = Math.hypot(dx, dz) || 1;
        // Outward normal is (dz/norm, -dx/norm); inner pitch teeth sit cleanly inside the loop (-0.0018 m)
        const nx = dz / norm, nz = -dx / norm;
        const marker = this.beltMarkers[i];
        marker.position.set(a[0] - nx * 0.0016, a[1], a[2] - nz * 0.0016);
        marker.rotation.y = Math.atan2(dx, dz);
      }
    }

    const wrX = L * Math.sin(q0);
    const wrY = shZ + L * Math.cos(q0);
    const gOffX = gripOff.x;
    const gOffZ = gripOff.z;
    const gx = wrX + gOffX * Math.cos(q1) + gOffZ * Math.sin(q1);
    const gy = wrY - gOffX * Math.sin(q1) + gOffZ * Math.cos(q1);

    const bx = rec ? rec.x : L * Math.sin(q0) + H * Math.sin(q1);
    const bz = rec ? rec.z : shZ + L * Math.cos(q0) + H * Math.cos(q1);
    let currentBallThree = physToThree(bx, 0, bz);

    // One centered ball + seam in scene coordinates for the entire delivery.
    // The STEP-derived ball meshes have baked offsets and shoulder-parent transforms;
    // never apply simulated world coordinates to those meshes.
    for (const mesh of this.partGroups.BALL ?? []) mesh.visible = false;
    const ballVisible = !this.hiddenGroups.has('BALL') &&
      (this.isolatedGroup === null || this.isolatedGroup === 'BALL' || this.isolatedGroup === 'GATE');
    this.freeBallGroup.visible = ballVisible;
    this.freeBallHalo.visible = isFree && this.overlayFlags.ballTrajectory;
    this.spinAxisArrow.visible = false;
    let phi = rec?.phi ?? 0;
    if (isFree) {
      const wf = res.wicket.anyHit && res.wicket.strikeTime !== null && t >= res.wicket.strikeTime
        ? this.interpolateWicket(res.wicket.frames, t) : null;
      const fs = this.interpolateFlight(res.flight, t);
      if (fs) {
        currentBallThree = physToThree(fs.x, fs.y, fs.z);
        phi = fs.phi;
      }
      if (wf) currentBallThree = physToThree(wf.ballPos[0], wf.ballPos[1], wf.ballPos[2]);
      if (fs && this.overlayFlags.angularVelocity) {
        const axis = physToThree(fs.wx, fs.wy, fs.wz);
        if (axis.lengthSq() > 1e-8) {
          this.spinAxisArrow.setDirection(axis.normalize());
          this.spinAxisArrow.visible = true;
        }
      }
    }
    this.freeBallGroup.position.copy(currentBallThree);
    this.freeBallGroup.quaternion.setFromAxisAngle(this._axisZ, phi);
    this.freeBallHalo.lookAt(this.camera.position);

    this.lastBallSimTime = t;

    // 5-Body Independent Wicket Frame + Real-Impulse Dust Burst
    const wf =
      res.wicket.anyHit && res.wicket.strikeTime !== null && t >= res.wicket.strikeTime
        ? this.interpolateWicket(res.wicket.frames, t)
        : null;
    if (wf) {
      for (const st of wf.stumps) {
        const mesh = this.stumpMeshes[st.id];
        if (!mesh) continue;
        mesh.position.copy(physToThree(st.pos[0], st.pos[1], st.pos[2]));
        mesh.rotation.set(st.rot[0], st.rot[2], -st.rot[1]);
      }
      for (const bl of wf.bails) {
        const mesh = this.bailMeshes[bl.id];
        if (!mesh) continue;
        mesh.position.copy(physToThree(bl.pos[0], bl.pos[1], bl.pos[2]));
        mesh.rotation.set(Math.PI / 2 + bl.rot[0], bl.rot[2], -bl.rot[1]);
      }
      // Subtle impact dust ONLY when actual collision impulse > 0.5 N·s!
      if (!this.dustTriggered && res.wicket.totalImpulseNs > 0.5 && res.wicket.impactLocationM) {
        this.dustTriggered = true;
        this.dustAge = 0;
        const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
        const imp = physToThree(...res.wicket.impactLocationM);
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setXYZ(i, imp.x, imp.y, imp.z);
          this.dustVel[i * 3] = (Math.random() - 0.35) * 1.6;
          this.dustVel[i * 3 + 1] = 0.2 + Math.random() * 1.1;
          this.dustVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
        }
        posAttr.needsUpdate = true;
        this.dustPoints.visible = true;
      }
    } else {
      this.dustTriggered = false;
      this.dustPoints.visible = false;
      const ys: Record<'off' | 'middle' | 'leg', number> = { off: -0.096, middle: 0, leg: 0.096 };
      (['off', 'middle', 'leg'] as const).forEach((id) => {
        const m = this.stumpMeshes[id];
        m.position.copy(physToThree(STUMP_PLANE_X, ys[id], STUMP_H / 2));
        m.rotation.set(0, 0, 0);
      });
      const bys: Record<'off_bail' | 'leg_bail', number> = { off_bail: -0.048, leg_bail: 0.048 };
      (['off_bail', 'leg_bail'] as const).forEach((id) => {
        const m = this.bailMeshes[id];
        m.position.copy(physToThree(STUMP_PLANE_X, bys[id], STUMP_H + BAIL_R));
        m.rotation.set(Math.PI / 2, 0, 0);
      });
    }

    this.updateOverlaysAtState(rec, currentBallThree, shZ, wrX, wrY, gx, gy, isFree);

    if (this.camCtrl.activePreset === 'ball_follow' && !this.camCtrl.locked) {
      this.camCtrl.trackBall(currentBallThree);
    } else if (
      (this.camCtrl.activePreset === 'thumb_grip_closeup' ||
        this.camCtrl.activePreset === 'wrist_mechanism' ||
        this.camCtrl.activePreset === 'ball_separation') &&
      !this.camCtrl.locked
    ) {
      const grpKey = this.camCtrl.activePreset === 'wrist_mechanism' ? 'WRIST' : 'GATE';
      const box = this.computeGroupBox(grpKey);
      if (!box.isEmpty()) {
        this.camCtrl.trackGroupInstant(box, true);
      }
    }
  }

  private updateOverlaysAtState(
    rec: DynamicsRecord | null,
    ballPos: THREE.Vector3,
    shZ: number,
    wrX: number,
    wrY: number,
    gx: number,
    gy: number,
    isFree: boolean
  ) {
    this.updateOverlayVisibility();
    if (!rec) return;

    const vVec = isFree && this.simResult
      ? (() => {
          const fs = this.interpolateFlight(this.simResult.flight, this.currentSimTime);
          return fs ? physToThree(fs.vx, fs.vy, fs.vz) : physToThree(rec.vx, 0, rec.vz);
        })()
      : physToThree(rec.vx, 0, rec.vz);
    if (vVec.length() > 0.05) {
      this.velArrow.position.copy(ballPos);
      this.velArrow.setDirection(vVec.clone().normalize());
      this.velArrow.setLength(THREE.MathUtils.clamp(vVec.length() / 35, 0.12, 1.35), 0.12, 0.055);
    }

    const aVec = physToThree(rec.ax, 0, rec.az);
    if (aVec.length() > 1) {
      this.accArrow.position.copy(ballPos);
      this.accArrow.setDirection(aVec.clone().normalize());
      this.accArrow.setLength(THREE.MathUtils.clamp(aVec.length() / 1200, 0.12, 1.1), 0.1, 0.05);
    }

    this.gravArrow.position.copy(ballPos);
    this.gravArrow.setLength(0.32, 0.09, 0.045);

    this.contactArrow.position.copy(ballPos);
    this.contactArrow.setLength(THREE.MathUtils.clamp(Math.abs(rec.force) / 350, 0.08, 0.85), 0.09, 0.045);

    const rVec = physToThree(rec.shoulderReaction[0], 0, rec.shoulderReaction[1]);
    this.reactionArrow.position.set(0, shZ, 0);
    if (rVec.length() > 1) {
      this.reactionArrow.setDirection(rVec.clone().normalize());
      this.reactionArrow.setLength(THREE.MathUtils.clamp(rVec.length() / 900, 0.12, 1.0), 0.11, 0.05);
    }

    this.torqueRing.position.set(0, shZ, 0.16);
    this.torqueRing.scale.setScalar(THREE.MathUtils.clamp(Math.abs(rec.tau[0]) / 260, 0.4, 1.8));
    this.angVelRing.position.set(0, shZ, 0.19);
    this.angVelRing.scale.setScalar(THREE.MathUtils.clamp(Math.abs(rec.w[0]) / 35, 0.4, 1.8));

    const axSh = this.jointAxesGroup.getObjectByName('axis_shoulder');
    const axWr = this.jointAxesGroup.getObjectByName('axis_wrist');
    const axGt = this.jointAxesGroup.getObjectByName('axis_gate');
    if (axSh) axSh.position.set(0, shZ, 0);
    if (axWr) axWr.position.set(wrX, wrY, 0);
    if (axGt) axGt.position.set(gx, gy, 0);

    const cogArm = this.cogGroup.getObjectByName('cog_arm');
    const cogWr = this.cogGroup.getObjectByName('cog_wrist');
    const cogBall = this.cogGroup.getObjectByName('cog_ball');
    if (cogArm) cogArm.position.set(wrX * 0.5, shZ + (wrY - shZ) * 0.5, 0);
    if (cogWr) cogWr.position.set(wrX, wrY, 0);
    if (cogBall) cogBall.position.copy(ballPos);
  }

  private updateOverlayVisibility() {
    const f = this.overlayFlags;
    this.velArrow.visible = f.velocityVectors;
    this.accArrow.visible = f.accelerationVectors;
    this.gravArrow.visible = f.gravitationalForce;
    this.contactArrow.visible = f.contactForces;
    this.reactionArrow.visible = f.jointReactionForces || f.mechanicalLoading;
    this.torqueRing.visible = f.appliedTorque || f.mechanicalLoading;
    this.angVelRing.visible = f.angularVelocity || f.angularDisplacement;
    this.jointAxesGroup.visible = f.jointAxes;
    this.cogGroup.visible = f.centresOfGravity;
    const isStudio = this.environmentTheme === 'engineering_studio';
    if (this.actualTrajRibbon) this.actualTrajRibbon.visible = !isStudio && f.ballTrajectory;
    if (this.predTrajLine) this.predTrajLine.visible = !isStudio && f.predictedTrajectory;
    // Never show unexplained wireframe diagnostic spheres in Engineering Studio or by default!
    this.releaseMarker.visible = !isStudio && f.actualReleasePoint && Boolean(this.simResult?.out);
    this.intendedMarker.visible = !isStudio && f.intendedReleasePoint && Boolean(this.simResult?.out);
    this.posErrorLine.visible = !isStudio && f.positionError && Boolean(this.simResult?.out);
    this.bounceRing.visible = !isStudio && f.ballTrajectory && Boolean(this.simResult?.bouncePoint);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 5) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.machineRoot, this.wicketGroup], true);
    const hitObj = hits.find((h) => h.object.visible && h.object.userData.group);
    const grp = hitObj ? (hitObj.object.userData.group as string) : null;
    this.selectedGroup = grp;
    this.applyMaterialOverrides();
    this.callbacks.onSelectComponent?.(grp);
  };

  private resizeBuffer(w: number, h: number) {
    const { minScale, maxScale, pixels } = RENDER_PROFILES[this.activeQuality];
    const desired = THREE.MathUtils.clamp(this.displayScale, minScale, maxScale);
    const budget = Math.max(1, Math.sqrt(pixels / (w * h)));
    const maxSide = this.renderer.capabilities.maxTextureSize / Math.max(w, h);
    const scale = Math.min(desired, budget, maxSide);
    const canvas = this.renderer.domElement;
    if (canvas.width !== Math.floor(w * scale) || canvas.height !== Math.floor(h * scale)
      || this.renderer.getPixelRatio() !== scale) {
      // Set both dimensions and density at once, leaving layout and picking in CSS pixels.
      this.renderer.setDrawingBufferSize(w, h, scale);
    }
  }

  private handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.resizeBuffer(w, h);
  }

  private animate = () => {
    if (this.disposed) return;
    const t0 = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
    // Moving a window to another monitor can change density without a CSS resize.
    if (this.displayScale !== (window.devicePixelRatio || 1)) {
      this.setGraphicsPreset(this.graphicsPreset);
    }

    if (Math.abs(this.explodedFactor - this.targetExploded) > 0.002) {
      this.explodedFactor += (this.targetExploded - this.explodedFactor) * (this.reducedMotion ? 1 : 0.14);
      if (this.simResult) this.setSimulationTime(this.currentSimTime);
    }

    const frameNow = performance.now();
    const dtSec = Math.min(Math.max((frameNow - this.lastRafTime) / 1000, 0.001), 0.05);
    this.lastRafTime = frameNow;
    this.camCtrl.update(dtSec);
    if (this.controls.enableDamping) {
      this.controls.update();
    }

    // Subtle impact dust drift & fade
    if (this.dustPoints.visible && this.dustAge < 0.7) {
      this.dustAge += 0.016;
      const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setXYZ(
          i,
          posAttr.getX(i) + this.dustVel[i * 3] * 0.016,
          Math.max(0.02, posAttr.getY(i) + this.dustVel[i * 3 + 1] * 0.016),
          posAttr.getZ(i) + this.dustVel[i * 3 + 2] * 0.016
        );
        this.dustVel[i * 3 + 1] -= 2.2 * 0.016;
      }
      posAttr.needsUpdate = true;
      (this.dustPoints.material as THREE.PointsMaterial).opacity = Math.max(0, 0.55 * (1 - this.dustAge / 0.7));
    }

    this.stadium.updateAmbient(frameNow * 0.001);
    this.renderer.render(this.scene, this.camera);
    this.lastFrameMs = performance.now() - t0;

    this.fpsFrames++;
    const now = performance.now();
    if (now - this.fpsLastCheck >= 1000) {
      const fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsLastCheck));
      const info = this.renderer.info;
      this.callbacks.onDiagnostics?.({
        fps,
        frameTimeMs: Number(this.lastFrameMs.toFixed(2)),
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        simComputeMs: Number(this.lastSimComputeMs.toFixed(2)),
        workerMs: Number(this.lastWorkerMs.toFixed(1)),
        activeQuality: this.activeQuality,
      });
      this.fpsFrames = 0;
      this.fpsLastCheck = now;
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls.dispose();
    this.stadium.dispose();
    this.cadPbr.dispose();
    this.pitchTexDisposables.forEach((t) => t.dispose());
    this.pmrem.dispose();
    this.envTex?.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
    this.renderer.dispose();
  }
}

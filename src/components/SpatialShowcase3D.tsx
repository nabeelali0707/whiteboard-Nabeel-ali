import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Pause, Play, RotateCcw } from 'lucide-react';

export type SpatialModelId = 'motor' | 'calculus' | 'bst';

interface SpatialShowcase3DProps {
  initialModel?: SpatialModelId;
  activeModel?: SpatialModelId;
  onModelChange?: (model: SpatialModelId) => void;
  heightClass?: string;
}

const MODEL_META: Record<
  SpatialModelId,
  { title: string; subtitle: string; formula: string }
> = {
  motor: {
    title: 'DC Electric Motor',
    subtitle: 'Stator magnets, copper rotor coil & split-ring commutator',
    formula: 'F = I · L × B',
  },
  calculus: {
    title: 'Paraboloid & Tangent Plane',
    subtitle: 'Surface gradient and normal vector moving along f(x, z)',
    formula: '∇f(x, z) = (∂f/∂x, ∂f/∂z)',
  },
  bst: {
    title: 'Binary Search Tree',
    subtitle: 'Logarithmic path trace through sorted hierarchical nodes',
    formula: 'T(n) = O(log n)',
  },
};

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export const SpatialShowcase3D: React.FC<SpatialShowcase3DProps> = ({
  initialModel = 'motor',
  activeModel,
  onModelChange,
  heightClass = 'h-[380px] sm:h-[420px]',
}) => {
  const [internalModel, setInternalModel] = useState<SpatialModelId>(initialModel);
  const currentModel = activeModel ?? internalModel;
  const [spinning, setSpinning] = useState(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const currentModelRef = useRef<SpatialModelId>(currentModel);
  const spinningRef = useRef<boolean>(spinning);
  const resetCameraFnRef = useRef<(() => void) | null>(null);

  currentModelRef.current = currentModel;
  spinningRef.current = spinning;

  const selectModel = (next: SpatialModelId) => {
    setInternalModel(next);
    onModelChange?.(next);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const isSoftwareGl = detectSoftwareGl();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6f1e7);
    scene.fog = new THREE.FogExp2(0xf6f1e7, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    const defaultCamPos = new THREE.Vector3(4.3, 3.1, 5.2);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.75, 0);
    controls.update();

    resetCameraFnRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.set(0, 0.75, 0);
      controls.update();
    };

    // 3-Point Warm Editorial Studio Lighting
    const hemi = new THREE.HemisphereLight(0xfff9ee, 0xcab99e, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(5, 7.5, 5.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbe2ff, 1.15);
    rimLight.position.set(-5.5, 4, -5);
    scene.add(rimLight);

    // Grounded Stage Plinth + Grid
    const floorGeo = new THREE.CircleGeometry(6.2, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xeee6d7,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.02;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(10, 20, 0xd4c7b0, 0xe4dac8);
    grid.position.y = -0.01;
    scene.add(grid);

    // -------------------------------------------------------------------------
    // MODEL 1: DC ELECTRIC MOTOR (Composite 10+ part mechanical assembly)
    // -------------------------------------------------------------------------
    const motorGroup = new THREE.Group();
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.68, metalness: 0.25 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97724, roughness: 0.26, metalness: 0.86 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.22, metalness: 0.9 });
    const northMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.12 });
    const southMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.12 });
    const brushMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.08 });
    const fluxMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    });

    // Pedestal Base & Bearing Pillars
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 2.2), slateMat);
    basePlinth.position.y = 0.1;
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    motorGroup.add(basePlinth);

    const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 0.28), slateMat);
    frontPillar.position.set(0, 0.72, 1.02);
    frontPillar.castShadow = true;
    motorGroup.add(frontPillar);

    const rearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 0.28), slateMat);
    rearPillar.position.set(0, 0.72, -1.02);
    rearPillar.castShadow = true;
    motorGroup.add(rearPillar);

    // North & South Stator Magnet Blocks
    const northMagnet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 1.45), northMat);
    northMagnet.position.set(-1.3, 1.12, 0);
    northMagnet.castShadow = true;
    motorGroup.add(northMagnet);

    const southMagnet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 1.45), southMat);
    southMagnet.position.set(1.3, 1.12, 0);
    southMagnet.castShadow = true;
    motorGroup.add(southMagnet);

    // Magnetic Flux Arcs between N and S poles + gliding flux beads
    const fluxBeads: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; offset: number }> = [];
    for (const yOff of [-0.28, 0.28]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.02, 1.12 + yOff, 0),
        new THREE.Vector3(0, 1.12 + yOff * 1.65, 0),
        new THREE.Vector3(1.02, 1.12 + yOff, 0)
      );
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.02, 8, false), fluxMat);
      motorGroup.add(tube);

      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.6, roughness: 0.3 })
      );
      motorGroup.add(bead);
      fluxBeads.push({ mesh: bead, curve, offset: yOff > 0 ? 0 : 0.5 });
    }

    // Spinning Rotor Assembly
    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 1.12, 0);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 16), steelMat);
    axle.rotation.x = Math.PI / 2;
    axle.castShadow = true;
    rotorGroup.add(axle);

    // Copper Armature Loop (2 side bars + end bars)
    const coilSideL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 14), copperMat);
    coilSideL.rotation.x = Math.PI / 2;
    coilSideL.position.set(-0.55, 0, -0.05);
    coilSideL.castShadow = true;
    rotorGroup.add(coilSideL);

    const coilSideR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 14), copperMat);
    coilSideR.rotation.x = Math.PI / 2;
    coilSideR.position.set(0.55, 0, -0.05);
    coilSideR.castShadow = true;
    rotorGroup.add(coilSideR);

    const coilBack = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.14, 14), copperMat);
    coilBack.rotation.z = Math.PI / 2;
    coilBack.position.set(0, 0, -0.62);
    rotorGroup.add(coilBack);

    const coilFrontL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12), copperMat);
    coilFrontL.rotation.z = Math.PI / 2;
    coilFrontL.position.set(-0.35, 0, 0.52);
    rotorGroup.add(coilFrontL);

    const coilFrontR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12), copperMat);
    coilFrontR.rotation.z = Math.PI / 2;
    coilFrontR.position.set(0.35, 0, 0.52);
    rotorGroup.add(coilFrontR);

    // Split-Ring Commutator Halves
    const commGeoA = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 18, 1, false, 0.25, Math.PI - 0.5);
    const commA = new THREE.Mesh(commGeoA, copperMat);
    commA.rotation.x = Math.PI / 2;
    commA.position.z = 0.72;
    rotorGroup.add(commA);

    const commGeoB = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 18, 1, false, Math.PI + 0.25, Math.PI - 0.5);
    const commB = new THREE.Mesh(commGeoB, copperMat);
    commB.rotation.x = Math.PI / 2;
    commB.position.z = 0.72;
    rotorGroup.add(commB);

    motorGroup.add(rotorGroup);

    // Carbon Brushes flanking Commutator
    const brushL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), brushMat);
    brushL.position.set(-0.3, 1.12, 0.72);
    motorGroup.add(brushL);
    const brushR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), brushMat);
    brushR.position.set(0.3, 1.12, 0.72);
    motorGroup.add(brushR);

    scene.add(motorGroup);

    // -------------------------------------------------------------------------
    // MODEL 2: CALCULUS PARABOLOID & GLIDING TANGENT PLANE
    // -------------------------------------------------------------------------
    const calcGroup = new THREE.Group();
    const axisMat = new THREE.MeshStandardMaterial({ color: 0x3f3831, roughness: 0.5, metalness: 0.65 });

    // Coordinate Axes (X, Y, Z)
    const xAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 12), axisMat);
    xAxis.rotation.z = Math.PI / 2;
    xAxis.position.y = 0.25;
    calcGroup.add(xAxis);

    const zAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 12), axisMat);
    zAxis.rotation.x = Math.PI / 2;
    zAxis.position.y = 0.25;
    calcGroup.add(zAxis);

    const yAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 12), axisMat);
    yAxis.position.y = 1.25;
    calcGroup.add(yAxis);

    // Procedural Paraboloid f(x, z) = 0.28 * (x^2 + z^2) + 0.35
    const fnY = (x: number, z: number) => 0.28 * (x * x + z * z) + 0.35;
    const segs = 28;
    const size = 2.6;
    const surfGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    surfGeo.rotateX(-Math.PI / 2);
    const posAttr = surfGeo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const lowCol = new THREE.Color(0x1d4ed8);
    const highCol = new THREE.Color(0xd97724);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = fnY(vx, vz);
      posAttr.setY(i, vy);
      const t = THREE.MathUtils.clamp((vy - 0.35) / 0.95, 0, 1);
      tmpCol.copy(lowCol).lerp(highCol, t);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
    surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    surfGeo.computeVertexNormals();

    const surfMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.castShadow = true;
    surfMesh.receiveShadow = true;
    calcGroup.add(surfMesh);

    const wireSurf = new THREE.Mesh(
      surfGeo,
      new THREE.MeshBasicMaterial({ color: 0x1d1915, wireframe: true, transparent: true, opacity: 0.14 })
    );
    wireSurf.position.y = 0.004;
    calcGroup.add(wireSurf);

    // Moving Tangent Probe Group
    const tangentRig = new THREE.Group();
    const probeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xd97724, emissive: 0x9a3412, emissiveIntensity: 0.35, roughness: 0.25 })
    );
    tangentRig.add(probeSphere);

    const tangentPlane = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.025, 1.15),
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        roughness: 0.18,
        metalness: 0.05,
        transparent: true,
        opacity: 0.45,
      })
    );
    tangentRig.add(tangentPlane);

    const normalRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0x1d1915, roughness: 0.4 })
    );
    normalRod.position.y = 0.44;
    tangentRig.add(normalRod);

    const normalTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: 0xd97724, roughness: 0.3 })
    );
    normalTip.position.y = 0.88;
    tangentRig.add(normalTip);

    calcGroup.add(tangentRig);
    calcGroup.visible = false;
    scene.add(calcGroup);

    // -------------------------------------------------------------------------
    // MODEL 3: BINARY SEARCH TREE & LOGARITHMIC PATH TRACE
    // -------------------------------------------------------------------------
    const bstGroup = new THREE.Group();
    const nodePositions = [
      new THREE.Vector3(0, 2.05, 0),       // 0: Root
      new THREE.Vector3(-1.15, 1.2, 0.2),  // 1: L
      new THREE.Vector3(1.15, 1.2, -0.2),  // 2: R
      new THREE.Vector3(-1.75, 0.4, 0.45), // 3: LL
      new THREE.Vector3(-0.55, 0.4, 0.45), // 4: LR
      new THREE.Vector3(0.55, 0.4, -0.45), // 5: RL
      new THREE.Vector3(1.75, 0.4, -0.45), // 6: RR
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [0, 2],
      [1, 3], [1, 4],
      [2, 5], [2, 6],
    ];

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x786c5f, roughness: 0.55, metalness: 0.4 });
    const yUp = new THREE.Vector3(0, 1, 0);
    for (const [a, b] of edges) {
      const pA = nodePositions[a];
      const pB = nodePositions[b];
      const dir = new THREE.Vector3().subVectors(pB, pA);
      const len = dir.length();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 10), edgeMat);
      cyl.position.copy(pA).addScaledVector(dir, 0.5);
      cyl.quaternion.setFromUnitVectors(yUp, dir.clone().normalize());
      cyl.castShadow = true;
      bstGroup.add(cyl);
    }

    const bstNodes: THREE.Mesh[] = [];
    for (let i = 0; i < nodePositions.length; i++) {
      const nMat = new THREE.MeshStandardMaterial({
        color: i === 0 ? 0x1d4ed8 : 0xfaf6ee,
        roughness: 0.35,
        metalness: 0.15,
      });
      const nodeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), nMat);
      nodeMesh.position.copy(nodePositions[i]);
      nodeMesh.castShadow = true;
      bstGroup.add(nodeMesh);
      bstNodes.push(nodeMesh);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.025, 10, 28), copperMat);
      collar.position.copy(nodePositions[i]);
      collar.rotation.x = Math.PI / 2;
      bstGroup.add(collar);
    }

    const activeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.032, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xd97724, emissive: 0xd97724, emissiveIntensity: 0.65, roughness: 0.25 })
    );
    activeRing.rotation.x = Math.PI / 2;
    activeRing.position.copy(nodePositions[0]);
    bstGroup.add(activeRing);

    bstGroup.visible = false;
    scene.add(bstGroup);

    // -------------------------------------------------------------------------
    // RENDER & ANIMATION LOOP (Honoring software WebGL pacing + clean disposal)
    // -------------------------------------------------------------------------
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 100);
      const h = Math.max(entry.contentRect.height, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(next);
        return;
      }
      const gl = renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          if (!sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
            if (sync) gl.deleteSync(sync);
            rafId = requestAnimationFrame(next);
          } else {
            timerId = window.setTimeout(poll, 4);
          }
        };
        timerId = window.setTimeout(poll, 4);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(next);
        }, 16);
      }
    };

    const upVec = new THREE.Vector3(0, 1, 0);
    const targetNormal = new THREE.Vector3();
    const targetQuat = new THREE.Quaternion();
    const tracePath = [0, 1, 4, 0, 2, 5];

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (spinningRef.current) {
        elapsed += dt;
      }

      const mode = currentModelRef.current;
      motorGroup.visible = mode === 'motor';
      calcGroup.visible = mode === 'calculus';
      bstGroup.visible = mode === 'bst';

      if (mode === 'motor') {
        if (spinningRef.current) {
          rotorGroup.rotation.z += dt * 1.9;
        }
        for (const fb of fluxBeads) {
          const t = (elapsed * 0.45 + fb.offset) % 1;
          fb.curve.getPointAt(t, fb.mesh.position);
        }
      } else if (mode === 'calculus') {
        const radius = 0.78;
        const px = Math.cos(elapsed * 0.75) * radius;
        const pz = Math.sin(elapsed * 0.75) * radius;
        const py = fnY(px, pz);
        tangentRig.position.x = THREE.MathUtils.damp(tangentRig.position.x, px, 8, dt);
        tangentRig.position.z = THREE.MathUtils.damp(tangentRig.position.z, pz, 8, dt);
        tangentRig.position.y = THREE.MathUtils.damp(tangentRig.position.y, py, 8, dt);

        // Normal to y = 0.28(x^2 + z^2) + 0.35 is (-0.56x, 1, -0.56z)
        targetNormal.set(-0.56 * px, 1, -0.56 * pz).normalize();
        targetQuat.setFromUnitVectors(upVec, targetNormal);
        tangentRig.quaternion.slerp(targetQuat, 1 - Math.exp(-8 * dt));
      } else if (mode === 'bst') {
        const stepIdx = Math.floor(elapsed * 0.85) % tracePath.length;
        const activeIdx = tracePath[stepIdx];
        const targetPos = nodePositions[activeIdx];
        activeRing.position.x = THREE.MathUtils.damp(activeRing.position.x, targetPos.x, 7, dt);
        activeRing.position.y = THREE.MathUtils.damp(activeRing.position.y, targetPos.y, 7, dt);
        activeRing.position.z = THREE.MathUtils.damp(activeRing.position.z, targetPos.z, 7, dt);
        activeRing.rotation.z = elapsed * 0.8;

        for (let i = 0; i < bstNodes.length; i++) {
          const mat = bstNodes[i].material as THREE.MeshStandardMaterial;
          const isTarget = i === activeIdx;
          mat.emissive.setHex(isTarget ? 0xd97724 : 0x000000);
          mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, isTarget ? 0.55 : 0, 8, dt);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(() => tick(performance.now()));
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  const meta = MODEL_META[currentModel];

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-[#DED4C2] bg-[#F6F1E7]">
      {webglUnavailable ? (
        <div className={`${heightClass} flex flex-col items-center justify-center p-6 text-center space-y-2`}>
          <p className="font-display text-lg font-bold text-[#1D1915]">{meta.title}</p>
          <p className="text-xs text-[#5C5349] max-w-sm">{meta.subtitle}</p>
          <p className="font-mono text-xs font-semibold text-[var(--cobalt)]">{meta.formula}</p>
        </div>
      ) : (
        <div ref={mountRef} className={`w-full ${heightClass}`} />
      )}

      {/* Minimal Top-Left Readout (Plain typography, zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-4 flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <p className="font-display text-sm font-bold text-[#1D1915]">{meta.title}</p>
          <p className="text-[11px] text-[#5C5349]">{meta.subtitle}</p>
        </div>
        <span className="font-mono text-[11px] font-semibold text-[var(--cobalt)] bg-[#FAF6EE]/95 border border-[#E4DCCD] rounded-md px-2 py-1 shrink-0">
          {meta.formula}
        </span>
      </div>

      {/* Compact Bottom HUD Bar (Solid paper background, zero backdrop-blur over WebGL) */}
      <div className="border-t border-[#E4DCCD] bg-[#FCFBF8] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#EFE9DC] border border-[#E4DCCD]">
          {(
            [
              { id: 'motor', label: '3D Motor' },
              { id: 'calculus', label: 'Surface ∇f' },
              { id: 'bst', label: 'Binary Tree' },
            ] as const
          ).map((item) => {
            const active = currentModel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectModel(item.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'bg-white text-[#1D1915] shadow-2xs' : 'text-[#5C5349] hover:text-[#1D1915]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px] text-[#7A6F62]">Drag to orbit · Scroll to zoom</span>
          <button
            type="button"
            onClick={() => setSpinning((s) => !s)}
            className="inline-flex items-center gap-1 rounded-full bg-[#1E1A16] hover:bg-[#332C25] px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
          >
            {spinning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{spinning ? 'Pause' : 'Animate'}</span>
          </button>
          <button
            type="button"
            onClick={() => resetCameraFnRef.current?.()}
            aria-label="Reset 3D camera"
            className="p-1 text-[#5C5349] hover:text-[#1D1915] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

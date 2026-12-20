import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, RotateCcw, Layers, Camera } from 'lucide-react';
import { CLADDING_FINISHES, ROOF_MATERIAL_OPTIONS } from '../data/catalog';
import { getAllPlacedWindows } from '../utils/architectureEngine';
import type { HouseConfig, RoomSpec } from '../types/architecture';

interface House3DViewerProps {
  config: HouseConfig;
  rooms: RoomSpec[];
}

type ConstructionStage = 1 | 2 | 3 | 4;
type CameraPreset = 'iso' | 'front' | 'top' | 'pilotes';

const STAGE_LABELS: Record<ConstructionStage, string> = {
  1: '1. Pilotes y base',
  2: '2. Estructura',
  3: '3. Muros y ventanas',
  4: '4. Casa terminada',
};

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function createWoodOrSidingTexture(baseHex: string, vertical = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural plank lines
  const plankCount = 16;
  const step = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 3 === 0 ? 10 : i % 2 === 0 ? -8 : 3);
    ctx.fillStyle = shade > 0 ? `rgba(255,255,255,0.035)` : `rgba(0,0,0,0.045)`;
    if (vertical) {
      ctx.fillRect(i * step, 0, step - 2, 512);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(i * step + step - 2, 0, 2, 512);
    } else {
      ctx.fillRect(0, i * step, 512, step - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(0, i * step + step - 2, 512, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EAE9E3';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m) {
          if ('map' in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m.dispose();
        }
      });
    }
  });
}

export const House3DViewer: React.FC<House3DViewerProps> = ({ config, rooms }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<ConstructionStage>(4);
  const [preset, setPreset] = useState<CameraPreset>('iso');
  const [hudOpen, setHudOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const stageRef = useRef<ConstructionStage>(stage);
  stageRef.current = stage;

  const sceneApiRef = useRef<{
    rebuild: (cfg: HouseConfig, st: ConstructionStage, rms: RoomSpec[]) => void;
    goPreset: (p: CameraPreset, cfg: HouseConfig) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E8ECF0');
    scene.fog = new THREE.Fog('#E8ECF0', 22, 58);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    camera.position.set(13, 8.5, 13.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 5;
    controls.maxDistance = 36;
    controls.target.set(0, 1.8, 0);

    // Three-point architectural lighting rig
    const hemi = new THREE.HemisphereLight('#DCE9F7', '#B8B0A2', 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF6E8', 2.05);
    keyLight.position.set(14, 18, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    const d = 13;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#CFE0F5', 0.65);
    rimLight.position.set(-12, 9, -10);
    scene.add(rimLight);

    // Architectural terrain pad
    const groundTex = createGroundTexture();
    groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const groundGeo = new THREE.PlaneGeometry(80, 80);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.94,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Stylized southern Chile perimeter trees (InstancedMesh outside the building footprint)
    const treeCount = 24;
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 2.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5A4636', roughness: 0.9 });
    const canopyGeo = new THREE.ConeGeometry(1.15, 3.6, 8);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#3F5E4D', roughness: 0.85 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    trunks.castShadow = !isSoftwareGl;
    canopies.castShadow = !isSoftwareGl;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.14;
      const radius = 14 + (i % 4) * 3.5;
      const scale = 0.85 + (i % 5) * 0.12;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius;

      dummy.position.set(tx, 1.1 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 3.1 * scale, tz);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
    }
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    scene.add(trunks, canopies);

    // House root group
    const houseGroup = new THREE.Group();
    scene.add(houseGroup);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let lastTime = performance.now();
    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        if (transitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7, dt);

          if (
            camera.position.distanceTo(_targetPos) < 0.04 &&
            controls.target.distanceTo(_targetLook) < 0.04
          ) {
            transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        const needsDamp = controls.update();
        if (needsDamp) renderDirty = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const onControlStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', requestRender);

    const buildHouse = (cfg: HouseConfig, st: ConstructionStage, rms: RoomSpec[]) => {
      disposeGroup(houseGroup);
      houseGroup.clear();

      const W = cfg.widthM;
      const L = cfg.lengthM;
      const H = cfg.wallHeightM;
      const terrainSlope = cfg.terrainSlope ?? 'plano';
      const soilType = cfg.soilType ?? 'arcilloso';
      const slopeGrad =
        terrainSlope === 'pendiente_pronunciada'
          ? 0.16
          : terrainSlope === 'pendiente_suave'
          ? 0.08
          : 0;
      const padW = W + 3.6;
      const padFrontZ = L / 2 + (cfg.hasTerrace ? 3.8 : 2.0);
      const padBackZ = -L / 2 - 1.8;
      const padDepth = padFrontZ - padBackZ;
      const getTerrainY = (pz: number) =>
        slopeGrad === 0 ? 0.015 : 0.015 + Math.max(0, padFrontZ - pz) * slopeGrad;

      const rearGroundY = getTerrainY(-L / 2);
      const baseElev = rearGroundY + (cfg.foundation === 'pilotes' ? 0.7 : 0.14);
      const finish =
        CLADDING_FINISHES.find((f) => f.id === cfg.claddingId) ?? CLADDING_FINISHES[0];

      const frameColorMap: Record<HouseConfig['windowFrameColor'], string> = {
        antracita: '#2A3038',
        negro: '#111827',
        blanco: '#F1F5F9',
        madera: '#9A6B42',
      };
      const frameHex = frameColorMap[cfg.windowFrameColor];

      // Materials
      const concreteMat = new THREE.MeshStandardMaterial({
        color: '#94999E',
        roughness: 0.92,
        metalness: 0.02,
      });
      const timberMat = new THREE.MeshStandardMaterial({
        color: '#B48453',
        roughness: 0.78,
        metalness: 0.04,
      });
      const treatedWoodMat = new THREE.MeshStandardMaterial({
        color: '#8D7351',
        roughness: 0.85,
        metalness: 0.03,
      });
      const metalconMat = new THREE.MeshStandardMaterial({
        color: '#B8C4D0',
        roughness: 0.32,
        metalness: 0.85,
      });
      const sipMat = new THREE.MeshStandardMaterial({
        color: '#D5B98E',
        roughness: 0.82,
        metalness: 0.04,
      });
      const wallTex = createWoodOrSidingTexture(finish.wallHex, finish.id === 'tinglado_natural');
      wallTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const exteriorWallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: finish.roughness,
        metalness: finish.metalness,
      });
      const interiorWallMat = new THREE.MeshStandardMaterial({
        color: '#F3F2EE',
        roughness: 0.86,
        metalness: 0.02,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: frameHex,
        roughness: 0.42,
        metalness: cfg.windowFrameColor === 'madera' ? 0.05 : 0.45,
      });
      const roofMatOpt =
        ROOF_MATERIAL_OPTIONS[cfg.roofMaterial ?? 'zincalum_ondulado'];
      const roofMat = new THREE.MeshStandardMaterial({
        color: roofMatOpt.roofHex ?? finish.roofHex,
        roughness: roofMatOpt.roughness,
        metalness: roofMatOpt.metalness,
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#B8D4E8',
        metalness: 0.05,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.48 : 0.88,
        ior: 1.5,
        thickness: 0.15,
      });

      const soilColorMap: Record<NonNullable<HouseConfig['soilType']>, string> = {
        arcilloso: '#C5AC8E',
        arenoso: '#DFD2B4',
        rocoso: '#B0B6BD',
      };
      const soilPadMat = new THREE.MeshStandardMaterial({
        color: soilColorMap[soilType],
        roughness: soilType === 'rocoso' ? 0.86 : 0.97,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });

      if (slopeGrad === 0) {
        const shadowPad = new THREE.Mesh(new THREE.PlaneGeometry(padW, padDepth), soilPadMat);
        shadowPad.rotation.x = -Math.PI / 2;
        shadowPad.position.set(0, 0.015, (padFrontZ + padBackZ) / 2);
        shadowPad.receiveShadow = true;
        houseGroup.add(shadowPad);
      } else {
        const slopeShape = new THREE.Shape();
        slopeShape.moveTo(padBackZ, 0);
        slopeShape.lineTo(padFrontZ, 0);
        slopeShape.lineTo(padFrontZ, 0.015);
        slopeShape.lineTo(padBackZ, 0.015 + padDepth * slopeGrad);
        slopeShape.closePath();

        const slopeGeo = new THREE.ExtrudeGeometry(slopeShape, {
          depth: padW,
          bevelEnabled: false,
        });
        const slopeMesh = new THREE.Mesh(slopeGeo, soilPadMat);
        slopeMesh.rotation.y = -Math.PI / 2;
        slopeMesh.position.x = padW / 2;
        slopeMesh.receiveShadow = true;
        houseGroup.add(slopeMesh);
      }

      // ── STAGE 1: FOUNDATIONS (PILOTES 6x6" + POYOS OR RADIER) ──
      const poyoType = cfg.poyoType ?? 'hormigon_prefabricado';
      const darkTreatedWoodMat = new THREE.MeshStandardMaterial({
        color: '#5B4B36',
        roughness: 0.88,
        metalness: 0.03,
      });

      const addPoyoSupport = (px: number, pz: number, topY: number) => {
        const y0 = getTerrainY(pz);
        const piloteHeight = Math.max(0.32, topY - y0);
        if (poyoType === 'hormigon_prefabricado') {
          // Precast stepped concrete poyo + galvanized bracket + pilote
          const basePad = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.08, 0.38),
            concreteMat
          );
          basePad.position.set(px, y0 + 0.04, pz);
          basePad.castShadow = !isSoftwareGl;
          basePad.receiveShadow = true;

          const pier = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.14, 0.28),
            concreteMat
          );
          pier.position.set(px, y0 + 0.15, pz);
          pier.castShadow = !isSoftwareGl;
          pier.receiveShadow = true;

          const bracket = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.06, 0.18),
            metalconMat
          );
          bracket.position.set(px, y0 + 0.24, pz);

          const pH = Math.max(0.2, piloteHeight - 0.22);
          const pilote = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, pH, 0.15),
            treatedWoodMat
          );
          pilote.position.set(px, y0 + 0.22 + pH / 2, pz);
          pilote.castShadow = !isSoftwareGl;

          houseGroup.add(basePad, pier, bracket, pilote);
        } else if (poyoType === 'madera_tratada') {
          // Cross-laid impregnated timber sleeper poyo + pilote
          const sleeperBottom = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.08, 0.2),
            darkTreatedWoodMat
          );
          sleeperBottom.position.set(px, y0 + 0.04, pz);
          sleeperBottom.castShadow = !isSoftwareGl;
          sleeperBottom.receiveShadow = true;

          const sleeperTop = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.09, 0.38),
            darkTreatedWoodMat
          );
          sleeperTop.position.set(px, y0 + 0.125, pz);
          sleeperTop.castShadow = !isSoftwareGl;
          sleeperTop.receiveShadow = true;

          const pH = Math.max(0.2, piloteHeight - 0.17);
          const pilote = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, pH, 0.15),
            treatedWoodMat
          );
          pilote.position.set(px, y0 + 0.17 + pH / 2, pz);
          pilote.castShadow = !isSoftwareGl;

          houseGroup.add(sleeperBottom, sleeperTop, pilote);
        } else {
          // Galvanized metallic adjustable leveling pedestal + pilote
          const plate = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.025, 0.28),
            metalconMat
          );
          plate.position.set(px, y0 + 0.015, pz);
          plate.castShadow = !isSoftwareGl;
          plate.receiveShadow = true;

          const rod = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.032, 0.22, 10),
            metalconMat
          );
          rod.position.set(px, y0 + 0.13, pz);
          rod.castShadow = !isSoftwareGl;

          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 0.035, 6),
            metalconMat
          );
          collar.position.set(px, y0 + 0.15, pz);

          const saddle = new THREE.Mesh(
            new THREE.BoxGeometry(0.19, 0.07, 0.19),
            metalconMat
          );
          saddle.position.set(px, y0 + 0.245, pz);
          saddle.castShadow = !isSoftwareGl;

          const pH = Math.max(0.2, piloteHeight - 0.24);
          const pilote = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, pH, 0.15),
            treatedWoodMat
          );
          pilote.position.set(px, y0 + 0.24 + pH / 2, pz);
          pilote.castShadow = !isSoftwareGl;

          houseGroup.add(plate, rod, collar, saddle, pilote);
        }
      };

      if (cfg.foundation === 'pilotes') {
        const colsX = Math.max(3, Math.ceil(W / Math.max(0.8, cfg.piloteSpacingM)) + 1);
        const colsZ = Math.max(3, Math.ceil(L / Math.max(0.8, cfg.piloteSpacingM)) + 1);

        for (let ix = 0; ix < colsX; ix++) {
          for (let iz = 0; iz < colsZ; iz++) {
            const px = -W / 2 + 0.15 + (ix / (colsX - 1)) * (W - 0.3);
            const pz = -L / 2 + 0.15 + (iz / (colsZ - 1)) * (L - 0.3);
            addPoyoSupport(px, pz, baseElev - 0.04);
          }
        }

        // Vigas maestras along X
        for (let iz = 0; iz < colsZ; iz++) {
          const pz = -L / 2 + 0.15 + (iz / (colsZ - 1)) * (L - 0.3);
          const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.12), treatedWoodMat);
          beam.position.set(0, baseElev - 0.08, pz);
          beam.castShadow = !isSoftwareGl;
          houseGroup.add(beam);
        }
      } else {
        const radier = new THREE.Mesh(
          new THREE.BoxGeometry(W + 0.2, baseElev, L + 0.2),
          concreteMat
        );
        radier.position.set(0, baseElev / 2, 0);
        radier.receiveShadow = true;
        radier.castShadow = !isSoftwareGl;
        houseGroup.add(radier);
      }

      // Floor structural platform
      const floorDeck = new THREE.Mesh(
        new THREE.BoxGeometry(W, 0.14, L),
        st >= 3 ? timberMat : treatedWoodMat
      );
      floorDeck.position.set(0, baseElev + 0.07, 0);
      floorDeck.castShadow = !isSoftwareGl;
      floorDeck.receiveShadow = true;
      houseGroup.add(floorDeck);

      // Optional Terrace deck
      if (cfg.hasTerrace && cfg.terraceM2 > 0) {
        const tDepth = Math.max(1.8, Math.min(3.0, cfg.terraceM2 / W));
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(W, 0.12, tDepth),
          treatedWoodMat
        );
        deck.position.set(0, baseElev + 0.05, L / 2 + tDepth / 2);
        deck.castShadow = !isSoftwareGl;
        deck.receiveShadow = true;
        houseGroup.add(deck);

        // Terrace pilotes + corner roof posts
        const tCols = Math.max(3, Math.ceil(W / 1.6) + 1);
        for (let i = 0; i < tCols; i++) {
          const px = -W / 2 + 0.15 + (i / (tCols - 1)) * (W - 0.3);
          const pz = L / 2 + tDepth - 0.15;
          if (cfg.foundation === 'pilotes') {
            addPoyoSupport(px, pz, baseElev);
          }
          if (st >= 3 && (i === 0 || i === tCols - 1 || i === Math.floor(tCols / 2))) {
            const post = new THREE.Mesh(
              new THREE.BoxGeometry(0.13, H + 0.15, 0.13),
              timberMat
            );
            post.position.set(px, baseElev + (H + 0.15) / 2, pz);
            post.castShadow = !isSoftwareGl;
            houseGroup.add(post);
          }
        }
      }

      // Optional Quincho/Taller wing on +X
      if (cfg.hasQuincho) {
        const qW = 3.6;
        const qL = Math.min(L, 4.8);
        const qDeck = new THREE.Mesh(
          new THREE.BoxGeometry(qW, 0.12, qL),
          treatedWoodMat
        );
        qDeck.position.set(W / 2 + qW / 2, baseElev + 0.05, -L / 2 + qL / 2);
        qDeck.receiveShadow = true;
        houseGroup.add(qDeck);
      }

      if (st === 1) return;

      // ── STAGE 2: STRUCTURAL FRAMING (MADERA / SIP / METALCON) ──
      const floor1Y = baseElev + 0.14;
      const frameMat =
        cfg.system === 'metalcon'
          ? metalconMat
          : cfg.system === 'sip'
          ? sipMat
          : timberMat;

      const buildPerimeterFrame = (yStart: number, boxW: number, boxL: number, boxH: number) => {
        const studSpacing = cfg.system === 'sip' ? 1.22 : 0.6;
        const studThick = cfg.system === 'sip' ? 0.114 : 0.09;

        // Top & bottom plates
        const plateF = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.08, studThick), frameMat);
        plateF.position.set(0, yStart + boxH - 0.04, boxL / 2 - studThick / 2);
        const plateB = plateF.clone();
        plateB.position.z = -boxL / 2 + studThick / 2;
        const plateL = new THREE.Mesh(new THREE.BoxGeometry(studThick, 0.08, boxL), frameMat);
        plateL.position.set(-boxW / 2 + studThick / 2, yStart + boxH - 0.04, 0);
        const plateR = plateL.clone();
        plateR.position.x = boxW / 2 - studThick / 2;
        houseGroup.add(plateF, plateB, plateL, plateR);

        if (cfg.system === 'sip' && st === 2) {
          // Draw modular 1.22m SIP panels with subtle dark spline joints
          const panelCountX = Math.max(2, Math.round(boxW / 1.22));
          const pW = boxW / panelCountX;
          for (let i = 0; i < panelCountX; i++) {
            const px = -boxW / 2 + pW / 2 + i * pW;
            const pFront = new THREE.Mesh(
              new THREE.BoxGeometry(pW - 0.03, boxH - 0.08, 0.114),
              sipMat
            );
            pFront.position.set(px, yStart + boxH / 2, boxL / 2 - 0.06);
            pFront.castShadow = !isSoftwareGl;
            const pBack = pFront.clone();
            pBack.position.z = -boxL / 2 + 0.06;
            houseGroup.add(pFront, pBack);
          }
          const panelCountZ = Math.max(2, Math.round(boxL / 1.22));
          const pZ = boxL / panelCountZ;
          for (let i = 0; i < panelCountZ; i++) {
            const pz = -boxL / 2 + pZ / 2 + i * pZ;
            const pLeft = new THREE.Mesh(
              new THREE.BoxGeometry(0.114, boxH - 0.08, pZ - 0.03),
              sipMat
            );
            pLeft.position.set(-boxW / 2 + 0.06, yStart + boxH / 2, pz);
            pLeft.castShadow = !isSoftwareGl;
            const pRight = pLeft.clone();
            pRight.position.x = boxW / 2 - 0.06;
            houseGroup.add(pLeft, pRight);
          }
        } else {
          // Studs around perimeter
          const studGeo = new THREE.BoxGeometry(0.06, boxH - 0.08, 0.09);
          const countX = Math.max(4, Math.floor(boxW / studSpacing) + 1);
          for (let i = 0; i < countX; i++) {
            const px = -boxW / 2 + 0.05 + (i / (countX - 1)) * (boxW - 0.1);
            const s1 = new THREE.Mesh(studGeo, frameMat);
            s1.position.set(px, yStart + boxH / 2, boxL / 2 - 0.06);
            s1.castShadow = !isSoftwareGl;
            const s2 = s1.clone();
            s2.position.z = -boxL / 2 + 0.06;
            houseGroup.add(s1, s2);
          }
          const countZ = Math.max(4, Math.floor(boxL / studSpacing) + 1);
          for (let i = 1; i < countZ - 1; i++) {
            const pz = -boxL / 2 + (i / (countZ - 1)) * boxL;
            const s3 = new THREE.Mesh(
              new THREE.BoxGeometry(0.09, boxH - 0.08, 0.06),
              frameMat
            );
            s3.position.set(-boxW / 2 + 0.06, yStart + boxH / 2, pz);
            s3.castShadow = !isSoftwareGl;
            const s4 = s3.clone();
            s4.position.x = boxW / 2 - 0.06;
            houseGroup.add(s3, s4);
          }
        }
      };

      if (st === 2) {
        buildPerimeterFrame(floor1Y, W, L, H);
        if (cfg.floors === 2) {
          buildPerimeterFrame(floor1Y + H + 0.14, W * 0.72, L, H);
        }
        return;
      }

      // ── STAGE 3+: CLADDED WALLS, INTERIOR PARTITIONS, WINDOWS & DOORS ──
      const buildCladdedFloor = (
        yStart: number,
        boxW: number,
        boxL: number,
        boxH: number,
        xOffset = 0,
        isUpper = false
      ) => {
        const wallT = 0.14;

        // Back wall (-Z)
        const backWall = new THREE.Mesh(
          new THREE.BoxGeometry(boxW, boxH, wallT),
          exteriorWallMat
        );
        backWall.position.set(xOffset, yStart + boxH / 2, -boxL / 2 + wallT / 2);
        backWall.castShadow = !isSoftwareGl;
        backWall.receiveShadow = true;
        houseGroup.add(backWall);

        // Left wall (-X)
        const leftWall = new THREE.Mesh(
          new THREE.BoxGeometry(wallT, boxH, boxL),
          exteriorWallMat
        );
        leftWall.position.set(xOffset - boxW / 2 + wallT / 2, yStart + boxH / 2, 0);
        leftWall.castShadow = !isSoftwareGl;
        leftWall.receiveShadow = true;
        houseGroup.add(leftWall);

        // Right wall (+X)
        const rightWall = new THREE.Mesh(
          new THREE.BoxGeometry(wallT, boxH, boxL),
          exteriorWallMat
        );
        rightWall.position.set(xOffset + boxW / 2 - wallT / 2, yStart + boxH / 2, 0);
        rightWall.castShadow = !isSoftwareGl;
        rightWall.receiveShadow = true;
        houseGroup.add(rightWall);

        // Front wall (+Z) composed with glazed ventanal + door bay
        const frontWall = new THREE.Mesh(
          new THREE.BoxGeometry(boxW, boxH, wallT),
          exteriorWallMat
        );
        frontWall.position.set(xOffset, yStart + boxH / 2, boxL / 2 - wallT / 2);
        frontWall.castShadow = !isSoftwareGl;
        frontWall.receiveShadow = true;
        houseGroup.add(frontWall);

        const winZ = boxL / 2 + 0.02;

        // Entrance Door on ground floor
        if (!isUpper) {
          const doorX = xOffset - boxW * 0.4;
          const doorFrame = new THREE.Mesh(
            new THREE.BoxGeometry(1.02, 2.16, 0.09),
            trimMat
          );
          doorFrame.position.set(doorX, yStart + 1.08, winZ);
          const doorLeaf = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 2.08, 0.105),
            timberMat
          );
          doorLeaf.position.set(doorX, yStart + 1.04, winZ + 0.008);
          houseGroup.add(doorFrame, doorLeaf);
        }
      };

      buildCladdedFloor(floor1Y, W, L, H, 0, false);

      // Render dynamic per-room windows across Floor 1, Floor 2 & Quincho
      const placedWindows = getAllPlacedWindows(rms, cfg);
      placedWindows.forEach((win) => {
        const floorY = win.floor === 2 ? floor1Y + H + 0.16 : floor1Y;
        const worldX = -W / 2 + win.cx;
        const worldZ = -L / 2 + win.cy;
        const winY = floorY + win.sillHeightM + win.heightM / 2;

        if (win.wall === 'sur' || win.wall === 'norte') {
          const nz = win.wall === 'sur' ? worldZ + 0.02 : worldZ - 0.02;
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(win.widthM + 0.1, win.heightM + 0.1, 0.08),
            trimMat
          );
          frame.position.set(worldX, winY, nz);
          const glass = new THREE.Mesh(
            new THREE.BoxGeometry(win.widthM, win.heightM, 0.095),
            glassMat
          );
          glass.position.set(worldX, winY, nz + (win.wall === 'sur' ? 0.005 : -0.005));
          houseGroup.add(frame, glass);

          if (win.widthM >= 1.55) {
            const mullion = new THREE.Mesh(
              new THREE.BoxGeometry(0.055, win.heightM, 0.11),
              trimMat
            );
            mullion.position.set(worldX, winY, nz + (win.wall === 'sur' ? 0.01 : -0.01));
            houseGroup.add(mullion);
          }
        } else {
          const nx = win.wall === 'este' ? worldX + 0.02 : worldX - 0.02;
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, win.heightM + 0.1, win.widthM + 0.1),
            trimMat
          );
          frame.position.set(nx, winY, worldZ);
          const glass = new THREE.Mesh(
            new THREE.BoxGeometry(0.095, win.heightM, win.widthM),
            glassMat
          );
          glass.position.set(nx + (win.wall === 'este' ? 0.005 : -0.005), winY, worldZ);
          houseGroup.add(frame, glass);

          if (win.widthM >= 1.55) {
            const mullion = new THREE.Mesh(
              new THREE.BoxGeometry(0.11, win.heightM, 0.055),
              trimMat
            );
            mullion.position.set(nx + (win.wall === 'este' ? 0.01 : -0.01), winY, worldZ);
            houseGroup.add(mullion);
          }
        }
      });

      // Interior room partitions visible at stage 3 (cutaway without roof)
      if (st === 3) {
        rms
          .filter((r) => r.floor === 1 && r.kind !== 'terraza' && r.kind !== 'quincho')
          .forEach((rm) => {
            const cx = -W / 2 + rm.x + rm.width / 2;
            const cz = -L / 2 + rm.y + rm.length / 2;
            if (rm.x > 0.1) {
              const part = new THREE.Mesh(
                new THREE.BoxGeometry(0.09, H - 0.1, rm.length),
                interiorWallMat
              );
              part.position.set(-W / 2 + rm.x, floor1Y + (H - 0.1) / 2, cz);
              houseGroup.add(part);
            }
            if (rm.y > 0.1) {
              const partZ = new THREE.Mesh(
                new THREE.BoxGeometry(rm.width, H - 0.1, 0.09),
                interiorWallMat
              );
              partZ.position.set(cx, floor1Y + (H - 0.1) / 2, -L / 2 + rm.y);
              houseGroup.add(partZ);
            }
          });
      }

      // Second floor volume
      let topWallY = floor1Y + H;
      let roofW = W;
      let roofXOffset = 0;

      if (cfg.floors === 2) {
        const f2W = Number((W * 0.72).toFixed(2));
        const f2X = -W / 2 + f2W / 2;
        const slab2 = new THREE.Mesh(new THREE.BoxGeometry(f2W, 0.16, L), timberMat);
        slab2.position.set(f2X, floor1Y + H + 0.08, 0);
        houseGroup.add(slab2);

        buildCladdedFloor(floor1Y + H + 0.16, f2W, L, H, f2X, true);

        // Lower roof over ground-floor wing on right
        if (st === 4) {
          const wingW = W - f2W + 0.4;
          const wingRoof = new THREE.Mesh(
            new THREE.BoxGeometry(wingW, 0.14, L + 0.9),
            roofMat
          );
          wingRoof.position.set(W / 2 - (W - f2W) / 2 + 0.15, floor1Y + H + 0.14, 0);
          wingRoof.rotation.z = -0.14;
          wingRoof.castShadow = !isSoftwareGl;
          houseGroup.add(wingRoof);
        }

        topWallY = floor1Y + H + 0.16 + H;
        roofW = f2W;
        roofXOffset = f2X;
      }

      // Optional Quincho structure on East
      if (cfg.hasQuincho) {
        const qW = 3.6;
        const qL = Math.min(L, 4.8);
        const qBack = new THREE.Mesh(
          new THREE.BoxGeometry(qW, H, 0.14),
          exteriorWallMat
        );
        qBack.position.set(W / 2 + qW / 2, floor1Y + H / 2, -L / 2 + 0.07);
        const qPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, H, 0.14), timberMat);
        qPost.position.set(W / 2 + qW - 0.12, floor1Y + H / 2, -L / 2 + qL - 0.12);
        houseGroup.add(qBack, qPost);

        if (st === 4) {
          const qRoof = new THREE.Mesh(
            new THREE.BoxGeometry(qW + 0.5, 0.12, qL + 0.6),
            roofMat
          );
          qRoof.position.set(W / 2 + qW / 2 + 0.15, floor1Y + H + 0.05, -L / 2 + qL / 2);
          qRoof.rotation.z = -0.1;
          qRoof.castShadow = !isSoftwareGl;
          houseGroup.add(qRoof);
        }
      }

      // Custom User-Defined Spaces (Modular Annexes, Carport, Offices, Bedrooms, etc.)
      rms
        .filter((rm) => rm.isCustom)
        .forEach((rm) => {
          const cx = -W / 2 + rm.x + rm.width / 2;
          const cz = -L / 2 + rm.y + rm.length / 2;
          const baseY = rm.floor === 2 ? floor1Y + H + 0.16 : floor1Y;
          const isCarport = rm.kind === 'estacionamiento_techado';
          const isOpenCovered = rm.kind === 'terraza' || rm.kind === 'quincho';

          if (isCarport) {
            const pad = new THREE.Mesh(
              new THREE.BoxGeometry(rm.width, 0.12, rm.length),
              concreteMat
            );
            pad.position.set(cx, 0.06, cz);
            pad.receiveShadow = true;
            houseGroup.add(pad);

            const corners = [
              [-rm.width / 2 + 0.12, -rm.length / 2 + 0.12],
              [rm.width / 2 - 0.12, -rm.length / 2 + 0.12],
              [-rm.width / 2 + 0.12, rm.length / 2 - 0.12],
              [rm.width / 2 - 0.12, rm.length / 2 - 0.12],
            ];
            corners.forEach(([ox, oz]) => {
              const post = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, baseElev + H, 0.14),
                timberMat
              );
              post.position.set(cx + ox, (baseElev + H) / 2, cz + oz);
              post.castShadow = !isSoftwareGl;
              houseGroup.add(post);
            });

            if (st === 4) {
              const cRoof = new THREE.Mesh(
                new THREE.BoxGeometry(rm.width + 0.45, 0.12, rm.length + 0.5),
                roofMat
              );
              cRoof.position.set(cx, baseElev + H + 0.05, cz);
              cRoof.rotation.z = 0.08;
              cRoof.castShadow = !isSoftwareGl;
              houseGroup.add(cRoof);
            }
          } else if (isOpenCovered) {
            const deck = new THREE.Mesh(
              new THREE.BoxGeometry(rm.width, 0.12, rm.length),
              treatedWoodMat
            );
            deck.position.set(cx, baseElev + 0.05, cz);
            deck.receiveShadow = true;
            houseGroup.add(deck);

            const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, H, 0.13), timberMat);
            p1.position.set(cx + rm.width / 2 - 0.12, floor1Y + H / 2, cz - rm.length / 2 + 0.12);
            const p2 = p1.clone();
            p2.position.z = cz + rm.length / 2 - 0.12;
            houseGroup.add(p1, p2);

            if (st === 4) {
              const oRoof = new THREE.Mesh(
                new THREE.BoxGeometry(rm.width + 0.45, 0.12, rm.length + 0.45),
                roofMat
              );
              oRoof.position.set(cx + 0.1, floor1Y + H + 0.05, cz);
              oRoof.rotation.z = -0.09;
              oRoof.castShadow = !isSoftwareGl;
              houseGroup.add(oRoof);
            }
          } else {
            // Enclosed interior custom space annex
            const subBase = new THREE.Mesh(
              new THREE.BoxGeometry(rm.width, 0.14, rm.length),
              timberMat
            );
            subBase.position.set(cx, baseY - 0.07, cz);
            subBase.receiveShadow = true;
            houseGroup.add(subBase);

            const annexVol = new THREE.Mesh(
              new THREE.BoxGeometry(rm.width, H, rm.length),
              exteriorWallMat
            );
            annexVol.position.set(cx, baseY + H / 2, cz);
            annexVol.castShadow = !isSoftwareGl;
            annexVol.receiveShadow = true;
            houseGroup.add(annexVol);

            if (st === 4) {
              const aRoof = new THREE.Mesh(
                new THREE.BoxGeometry(rm.width + 0.55, 0.14, rm.length + 0.55),
                roofMat
              );
              aRoof.position.set(cx, baseY + H + 0.08, cz);
              aRoof.rotation.x = -0.08;
              aRoof.castShadow = !isSoftwareGl;
              houseGroup.add(aRoof);
            }
          }
        });

      if (st === 3) return;

      // ── STAGE 4: ROOF, EAVES & EXPOSED RAFTERS / TRUSSES ──
      const slopeRad = Math.atan(cfg.roofSlopePct / 100);
      const eave = 0.55;
      const tDepthExtra = cfg.hasTerrace ? Math.max(1.8, Math.min(3.0, cfg.terraceM2 / W)) : 0;
      const totalRoofL = L + eave * 2 + (cfg.floors === 1 ? tDepthExtra : 0);
      const roofZCenter = cfg.floors === 1 ? tDepthExtra / 2 : 0;
      const totalRoofW = roofW + eave * 2;

      if (cfg.roofType === 'un_agua') {
        const rise = totalRoofL * Math.tan(slopeRad);
        const roofPanel = new THREE.Mesh(
          new THREE.BoxGeometry(totalRoofW, 0.16, totalRoofL / Math.cos(slopeRad)),
          roofMat
        );
        roofPanel.position.set(roofXOffset, topWallY + rise * 0.45 + 0.08, roofZCenter);
        roofPanel.rotation.x = slopeRad;
        roofPanel.castShadow = !isSoftwareGl;
        roofPanel.receiveShadow = true;
        houseGroup.add(roofPanel);

        // Exposed rafters under eaves if vigas_vista
        const rafterCount = Math.max(5, Math.floor(totalRoofW / 0.8));
        for (let i = 0; i < rafterCount; i++) {
          const rx = roofXOffset - totalRoofW / 2 + 0.25 + (i / (rafterCount - 1)) * (totalRoofW - 0.5);
          const rafter = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.18, totalRoofL / Math.cos(slopeRad) - 0.1),
            cfg.system === 'metalcon' && cfg.roofStructure === 'cerchas' ? metalconMat : timberMat
          );
          rafter.position.set(rx, topWallY + rise * 0.45 - 0.06, roofZCenter);
          rafter.rotation.x = slopeRad;
          houseGroup.add(rafter);
        }

        // Clerestory triangular side gable fill for un_agua
        const gableHeight = L * Math.tan(slopeRad);
        const shape = new THREE.Shape();
        shape.moveTo(-L / 2, 0);
        shape.lineTo(L / 2, 0);
        shape.lineTo(L / 2, gableHeight);
        shape.closePath();

        const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: roofW, bevelEnabled: false });
        gableGeo.rotateY(Math.PI / 2);
        const gableMesh = new THREE.Mesh(gableGeo, exteriorWallMat);
        gableMesh.position.set(roofXOffset - roofW / 2, topWallY, 0);
        gableMesh.castShadow = !isSoftwareGl;
        houseGroup.add(gableMesh);
      } else if (cfg.roofType === 'dos_aguas') {
        // Dos aguas (pitched gable roof along X)
        const halfSpan = totalRoofL / 2;
        const slopeLen = halfSpan / Math.cos(slopeRad);
        const rise = (L / 2) * Math.tan(slopeRad);

        const frontSlope = new THREE.Mesh(
          new THREE.BoxGeometry(totalRoofW, 0.14, slopeLen + 0.1),
          roofMat
        );
        frontSlope.position.set(
          roofXOffset,
          topWallY + rise / 2 + 0.08,
          roofZCenter + halfSpan / 2
        );
        frontSlope.rotation.x = slopeRad;
        frontSlope.castShadow = !isSoftwareGl;

        const backSlope = new THREE.Mesh(
          new THREE.BoxGeometry(totalRoofW, 0.14, slopeLen + 0.1),
          roofMat
        );
        backSlope.position.set(
          roofXOffset,
          topWallY + rise / 2 + 0.08,
          roofZCenter - halfSpan / 2
        );
        backSlope.rotation.x = -slopeRad;
        backSlope.castShadow = !isSoftwareGl;

        const ridgeCap = new THREE.Mesh(
          new THREE.BoxGeometry(totalRoofW + 0.04, 0.1, 0.24),
          trimMat
        );
        ridgeCap.position.set(roofXOffset, topWallY + rise + 0.16, roofZCenter);
        houseGroup.add(frontSlope, backSlope, ridgeCap);

        // Gable triangles on left & right walls
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-L / 2, 0);
        gableShape.lineTo(L / 2, 0);
        gableShape.lineTo(0, rise);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
          depth: roofW,
          bevelEnabled: false,
        });
        gableGeo.rotateY(Math.PI / 2);
        const gableFill = new THREE.Mesh(gableGeo, exteriorWallMat);
        gableFill.position.set(roofXOffset - roofW / 2, topWallY, 0);
        houseGroup.add(gableFill);
      } else {
        // Cuatro aguas (4-sided perimeter hip roof)
        const hw = totalRoofW / 2;
        const hl = totalRoofL / 2;
        const rise = Math.min(hw, hl) * Math.tan(slopeRad);
        const baseY = topWallY + 0.08;

        const fasciaPlate = new THREE.Mesh(
          new THREE.BoxGeometry(totalRoofW, 0.12, totalRoofL),
          trimMat
        );
        fasciaPlate.position.set(roofXOffset, topWallY + 0.02, roofZCenter);
        fasciaPlate.castShadow = !isSoftwareGl;
        fasciaPlate.receiveShadow = true;
        houseGroup.add(fasciaPlate);

        const BL = new THREE.Vector3(roofXOffset - hw, baseY, roofZCenter + hl);
        const BR = new THREE.Vector3(roofXOffset + hw, baseY, roofZCenter + hl);
        const TR = new THREE.Vector3(roofXOffset + hw, baseY, roofZCenter - hl);
        const TL = new THREE.Vector3(roofXOffset - hw, baseY, roofZCenter - hl);

        const positions: number[] = [];
        const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
          positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        };

        const ridgeEdges: Array<[THREE.Vector3, THREE.Vector3]> = [];
        if (hw >= hl) {
          const ridgeHalf = Math.max(0.05, hw - hl);
          const RL = new THREE.Vector3(roofXOffset - ridgeHalf, baseY + rise, roofZCenter);
          const RR = new THREE.Vector3(roofXOffset + ridgeHalf, baseY + rise, roofZCenter);
          pushTri(BL, BR, RR);
          pushTri(BL, RR, RL);
          pushTri(TR, TL, RL);
          pushTri(TR, RL, RR);
          pushTri(TL, BL, RL);
          pushTri(BR, TR, RR);
          ridgeEdges.push([BL, RL], [BR, RR], [TR, RR], [TL, RL], [RL, RR]);
        } else {
          const ridgeHalf = Math.max(0.05, hl - hw);
          const RF = new THREE.Vector3(roofXOffset, baseY + rise, roofZCenter + ridgeHalf);
          const RB = new THREE.Vector3(roofXOffset, baseY + rise, roofZCenter - ridgeHalf);
          pushTri(BL, BR, RF);
          pushTri(TR, TL, RB);
          pushTri(TL, BL, RF);
          pushTri(TL, RF, RB);
          pushTri(BR, TR, RB);
          pushTri(BR, RB, RF);
          ridgeEdges.push([BL, RF], [BR, RF], [TR, RB], [TL, RB], [RB, RF]);
        }

        const hipGeo = new THREE.BufferGeometry();
        hipGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        hipGeo.computeVertexNormals();
        const hipRoofMat = roofMat.clone();
        hipRoofMat.side = THREE.DoubleSide;
        const hipMesh = new THREE.Mesh(hipGeo, hipRoofMat);
        hipMesh.castShadow = !isSoftwareGl;
        hipMesh.receiveShadow = true;
        houseGroup.add(hipMesh);

        // Hip & ridge caps (limatesas y cumbrera)
        const upVec = new THREE.Vector3(0, 1, 0);
        ridgeEdges.forEach(([p1, p2]) => {
          const dist = p1.distanceTo(p2);
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, dist, 6),
            trimMat
          );
          cap.position.copy(p1).add(p2).multiplyScalar(0.5);
          cap.quaternion.setFromUnitVectors(upVec, p2.clone().sub(p1).normalize());
          houseGroup.add(cap);
        });
      }
    };

    const applyPreset = (p: CameraPreset, cfg: HouseConfig) => {
      const span = Math.max(cfg.widthM, cfg.lengthM);
      const yFocus = cfg.floors === 2 ? 2.6 : 1.7;
      if (p === 'iso') {
        _targetPos.set(span * 1.15, span * 0.78, span * 1.25);
        _targetLook.set(0, yFocus, 0.4);
      } else if (p === 'front') {
        _targetPos.set(0, yFocus + 0.7, span * 1.55);
        _targetLook.set(0, yFocus, 0);
      } else if (p === 'top') {
        _targetPos.set(0, span * 1.85, 0.01);
        _targetLook.set(0, 0.5, 0.4);
      } else {
        _targetPos.set(span * 0.95, 1.15, span * 0.95);
        _targetLook.set(0, 0.45, 0);
      }
      transitionActive = true;
      requestRender();
    };

    sceneApiRef.current = {
      rebuild: (cfg, st, rms) => {
        buildHouse(cfg, st, rms);
        requestRender();
      },
      goPreset: (p, cfg) => {
        applyPreset(p, cfg);
      },
    };

    buildHouse(config, stageRef.current, rooms);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setHudOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      resizeObs.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      disposeGroup(houseGroup);
      groundGeo.dispose();
      groundMat.dispose();
      groundTex.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      canopyGeo.dispose();
      canopyMat.dispose();
      envTex.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.dispose();
      sceneApiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneApiRef.current?.rebuild(config, stage, rooms);
  }, [config, stage, rooms]);

  const selectPreset = (p: CameraPreset) => {
    setPreset(p);
    sceneApiRef.current?.goPreset(p, config);
  };

  return (
    <div className="relative w-full h-[540px] lg:h-[620px] rounded-xl overflow-hidden border border-slate-700 bg-[#0D1524]">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0D1524]/95 text-slate-200 p-6 text-center">
          <div>
            <p className="font-display font-semibold text-base text-white">Vista 3D pausada temporalmente</p>
            <p className="text-sm text-slate-300 mt-1">
              El navegador liberó memoria gráfica. Haz clic para recargar el modelo.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Technical Spec Strip */}
      <div className="absolute top-3 left-3 pointer-events-none">
        <div className="bg-[#0D1524]/92 border border-slate-600 rounded-lg px-3 py-2 shadow-sm">
          <div className="text-xs font-medium text-white">{config.customName}</div>
          <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-0.5">
            {config.widthM.toFixed(1)} × {config.lengthM.toFixed(1)} m ·{' '}
            {config.floors === 1 ? '1 piso' : '2 pisos'} ·{' '}
            {config.system === 'sip' ? 'Panel SIP' : config.system === 'metalcon' ? 'Metalcon' : 'Madera IPV'}
          </div>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(96%,780px)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-100 text-slate-950 text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow"
        >
          {hudOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {hudOpen ? 'Ocultar controles (H)' : 'Mostrar controles 3D (H)'}
        </button>

        {hudOpen && (
          <div className="pointer-events-auto w-full bg-[#0D1524]/95 border border-slate-600 rounded-xl p-2.5 shadow-lg flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            {/* Construction Stages */}
            <div className="flex items-center gap-1 bg-[#131C2E] border border-slate-700 p-1 rounded-lg overflow-x-auto">
              <span className="px-2 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <Layers className="w-3.5 h-3.5" />
                Etapa
              </span>
              {([1, 2, 3, 4] as ConstructionStage[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStage(s)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stage === s
                      ? 'bg-sky-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {STAGE_LABELS[s]}
                </button>
              ))}
            </div>

            {/* Camera Views */}
            <div className="flex items-center gap-1 bg-[#131C2E] border border-slate-700 p-1 rounded-lg overflow-x-auto">
              <span className="px-1.5 text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <Camera className="w-3.5 h-3.5" />
              </span>
              {(
                [
                  ['iso', '3D Iso'],
                  ['front', 'Fachada'],
                  ['top', 'Planta'],
                  ['pilotes', 'Pilotes'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPreset(key)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preset === key
                      ? 'bg-slate-100 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => selectPreset('iso')}
                title="Restablecer vista"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

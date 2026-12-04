'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AiEmployeeId, AiEmployeeProfile, AiActivityEvent } from '@/types';
import {
  ShieldAlert,
  Scale,
  ScanEye,
  HeartHandshake,
  Megaphone,
  PhoneOff,
  MessageSquareHeart,
  Activity,
  WifiOff
} from 'lucide-react';

export interface RoomTelemetryClient {
  profile: AiEmployeeProfile;
  status: 'ACTION' | 'MONITORING' | 'OFFLINE';
  totalHandled: number;
  lastEvent: AiActivityEvent | null;
  recentLogs: AiActivityEvent[];
}

interface AiOffice3DSceneProps {
  rooms: RoomTelemetryClient[];
  selectedRoomId: AiEmployeeId | null;
  focusRoomId: AiEmployeeId | 'all';
  onSelectRoom: (id: AiEmployeeId) => void;
}

interface ProjectedOverlay {
  id: AiEmployeeId;
  x: number;
  y: number;
  visible: boolean;
}

interface RoomRig {
  id: AiEmployeeId;
  root: THREE.Group;
  center: THREE.Vector3;
  baseHex: THREE.Color;
  hitBox: THREE.Mesh;
  frameMat: THREE.MeshStandardMaterial;
  floorMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshStandardMaterial;
  deskLampLight: THREE.PointLight;
  pulseRing: THREE.Mesh;
  pulseRingMat: THREE.MeshBasicMaterial;
  // Articulated character pivots
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  // Task-specific prop group
  propGroup: THREE.Group;
  secondaryProp?: THREE.Object3D;
}

function getRoomGridPosition(index: number): THREE.Vector3 {
  // Top row: 4 rooms (0..3), Bottom row: 3 rooms (4..6) centered cleanly
  if (index < 4) {
    const x = (index - 1.5) * 7.4;
    return new THREE.Vector3(x, 0, -3.9);
  }
  const bottomIdx = index - 4;
  const x = (bottomIdx - 1) * 7.6;
  return new THREE.Vector3(x, 0, 3.9);
}

function buildHairMesh(style: AiEmployeeProfile['hairStyle'], hairMat: THREE.Material, accentMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();

  if (style === 'hijab') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.41, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.72), accentMat);
    hood.position.set(0, 0.03, -0.02);
    group.add(hood);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.42, 16), accentMat);
    drape.position.set(0, -0.25, -0.04);
    group.add(drape);
    return group;
  }

  // Base cap
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.39, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.position.set(0, 0.05, -0.02);
  group.add(cap);

  if (style === 'spiky') {
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), hairMat);
      spike.position.set(i * 0.11, 0.42, (i % 2) * 0.08);
      spike.rotation.z = -i * 0.18;
      group.add(spike);
    }
  } else if (style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), hairMat);
    bun.position.set(0, 0.34, -0.26);
    group.add(bun);
  } else if (style === 'bob') {
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.44, 14, 1, false, Math.PI * 0.6, Math.PI * 1.8), hairMat);
    back.position.set(0, -0.08, -0.03);
    group.add(back);
  } else if (style === 'fade') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.52), hairMat);
    top.position.set(0, 0.38, 0.02);
    group.add(top);
  } else {
    // 'short'
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.25), hairMat);
    bangs.position.set(0, 0.28, 0.22);
    group.add(bangs);
  }

  return group;
}

function buildEmployeeCharacter(profile: AiEmployeeProfile) {
  const character = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.shirtHex),
    roughness: 0.45,
    metalness: 0.15
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x161f2e, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
  const hijabMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.accentHex).multiplyScalar(0.75),
    roughness: 0.55
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.accentHex),
    emissive: new THREE.Color(profile.accentHex),
    emissiveIntensity: 0.9,
    roughness: 0.2
  });

  // Seated legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.56), pantsMat);
  leftLeg.position.set(-0.18, 0.54, 0.2);
  character.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.56), pantsMat);
  rightLeg.position.set(0.18, 0.54, 0.2);
  character.add(rightLeg);

  const leftShin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.2), pantsMat);
  leftShin.position.set(-0.18, 0.28, 0.42);
  character.add(leftShin);
  const rightShin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.2), pantsMat);
  rightShin.position.set(0.18, 0.28, 0.42);
  character.add(rightShin);

  // Torso pivot (for lean forward / breathe)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.66, 0);
  character.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.36), shirtMat);
  torso.position.set(0, 0.36, 0);
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Cyber ID badge on chest
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.04), visorMat);
  badge.position.set(0.16, 0.46, 0.19);
  torsoGroup.add(badge);

  // Head pivot
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0.02);
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes / cyber glasses
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.11, 0.16), visorMat);
  glasses.position.set(0, 0.04, 0.29);
  headGroup.add(glasses);

  // Headset mic
  const headset = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 18, Math.PI), hairMat);
  headset.position.set(0, 0.06, 0);
  headGroup.add(headset);

  const hair = buildHairMesh(profile.hairStyle, hairMat, hijabMat);
  headGroup.add(hair);

  // Left arm pivot
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 0.62, 0.02);
  torsoGroup.add(leftArm);

  const leftUpper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), shirtMat);
  leftUpper.position.set(0, -0.18, 0.14);
  leftUpper.rotation.x = -Math.PI * 0.28;
  leftArm.add(leftUpper);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), skinMat);
  leftHand.position.set(0.06, -0.34, 0.36);
  leftArm.add(leftHand);

  // Right arm pivot
  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 0.62, 0.02);
  torsoGroup.add(rightArm);

  const rightUpper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), shirtMat);
  rightUpper.position.set(0, -0.18, 0.14);
  rightUpper.rotation.x = -Math.PI * 0.28;
  rightArm.add(rightUpper);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), skinMat);
  rightHand.position.set(-0.06, -0.34, 0.36);
  rightArm.add(rightHand);

  return { character, torsoGroup, headGroup, leftArm, rightArm };
}

function buildSpecialtyProp(
  id: AiEmployeeId,
  accentColor: THREE.Color
): { propGroup: THREE.Group; secondaryProp?: THREE.Object3D } {
  const propGroup = new THREE.Group();
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.4
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    wireframe: true,
    transparent: true,
    opacity: 0.6
  });

  if (id === 'security') {
    // Rotating Shield + Holographic Violation Shredder Cubes
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), glowMat);
    shield.scale.set(1, 1.35, 0.35);
    propGroup.add(shield);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 10, 28), wireMat);
    propGroup.add(ring);

    const redCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff1e42, emissiveIntensity: 0.9 })
    );
    redCube.position.set(0.65, -0.2, 0);
    propGroup.add(redCube);
    return { propGroup, secondaryProp: redCube };
  }

  if (id === 'moderation') {
    // Balancing Golden Scales of Ethics
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 10), glowMat);
    propGroup.add(pillar);

    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 0.35, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.06), glowMat);
    beamGroup.add(beam);

    const panL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.08, 0.14, 12), glowMat);
    panL.position.set(-0.5, -0.28, 0);
    beamGroup.add(panL);

    const panR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.08, 0.14, 12), glowMat);
    panR.position.set(0.5, -0.28, 0);
    beamGroup.add(panR);

    propGroup.add(beamGroup);
    return { propGroup, secondaryProp: beamGroup };
  }

  if (id === 'scanner') {
    // Rotating Deep Radar Scanner + Scanning Cone
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.12, 0.28, 16, 1, true), glowMat);
    dish.rotation.x = Math.PI * 0.28;
    propGroup.add(dish);

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), wireMat);
    core.position.set(0, 0.28, 0.15);
    propGroup.add(core);

    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 28), wireMat);
    scanRing.rotation.x = Math.PI / 2;
    propGroup.add(scanRing);
    return { propGroup, secondaryProp: scanRing };
  }

  if (id === 'social_care') {
    // Glowing Beacon Heart / Care Prism
    const gem = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), glowMat);
    propGroup.add(gem);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.045, 10, 28), glowMat);
    halo.rotation.x = Math.PI / 3;
    propGroup.add(halo);
    return { propGroup, secondaryProp: halo };
  }

  if (id === 'announcements') {
    // Broadcast Megaphone + Sound Wave Rings
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.82, 16, 1, true), glowMat);
    horn.rotation.z = -Math.PI / 2;
    propGroup.add(horn);

    const wave = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 8, 24), wireMat);
    wave.position.set(0.55, 0, 0);
    wave.rotation.y = Math.PI / 2;
    propGroup.add(wave);
    return { propGroup, secondaryProp: wave };
  }

  if (id === 'chat_buddy') {
    // Holographic Chat Bubble + AI Sparkle Core
    const bubble = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.14), glowMat);
    propGroup.add(bubble);

    const sparkOrbit = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 10, 28), wireMat);
    sparkOrbit.rotation.x = Math.PI / 4;
    propGroup.add(sparkOrbit);
    return { propGroup, secondaryProp: sparkOrbit };
  }

  // 'privacy' — Orbiting Anti-Call Shield & Phone Block Core
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.08), glowMat);
  propGroup.add(phone);

  const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 10, 28), glowMat);
  propGroup.add(lockRing);
  return { propGroup, secondaryProp: lockRing };
}

function getIconComponent(id: AiEmployeeId) {
  switch (id) {
    case 'security':
      return ShieldAlert;
    case 'moderation':
      return Scale;
    case 'scanner':
      return ScanEye;
    case 'social_care':
      return HeartHandshake;
    case 'announcements':
      return Megaphone;
    case 'privacy':
      return PhoneOff;
    case 'chat_buddy':
      return MessageSquareHeart;
  }
}

export default function AiOffice3DScene({
  rooms,
  selectedRoomId,
  focusRoomId,
  onSelectRoom
}: AiOffice3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const roomsRef = useRef<RoomTelemetryClient[]>(rooms);
  const selectedRef = useRef<AiEmployeeId | null>(selectedRoomId);
  const focusRef = useRef<AiEmployeeId | 'all'>(focusRoomId);
  const onSelectRef = useRef(onSelectRoom);

  const [hoveredRoomId, setHoveredRoomId] = useState<AiEmployeeId | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<Record<string, ProjectedOverlay>>({});

  // Sync latest React props into mutable refs so WebGL loop sees live data without recreating scene
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    selectedRef.current = selectedRoomId;
  }, [selectedRoomId]);

  useEffect(() => {
    focusRef.current = focusRoomId;
  }, [focusRoomId]);

  useEffect(() => {
    onSelectRef.current = onSelectRoom;
  }, [onSelectRoom]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (err: any) {
      setWebglError(err?.message || 'Browser tidak mendukung WebGL 3D.');
      return;
    }

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 620;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05080f);
    scene.fog = new THREE.FogExp2(0x05080f, 0.017);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 140);
    camera.position.set(0, 16.5, 22.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 6.5;
    controls.maxDistance = 36;
    controls.target.set(0, 1.0, 0);

    // Global Ambient & Directional Lighting
    const hemiLight = new THREE.HemisphereLight(0x8bb8ff, 0x0c1320, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xeef6ff, 1.35);
    keyLight.position.set(12, 22, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x14b8a6, 0.55);
    rimLight.position.set(-14, 10, -14);
    scene.add(rimLight);

    // Master Office Platform + Cyber Grid Floor
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(31.5, 0.4, 17.5),
      new THREE.MeshStandardMaterial({ color: 0x090f19, roughness: 0.75, metalness: 0.25 })
    );
    platform.position.set(0, -0.22, 0);
    platform.receiveShadow = true;
    scene.add(platform);

    const grid = new THREE.GridHelper(38, 38, 0x1e3a5f, 0x0e192a);
    grid.position.y = -0.01;
    scene.add(grid);

    // Central Corridor Glowing Strip
    const corridorStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.22 })
    );
    corridorStrip.rotation.x = -Math.PI / 2;
    corridorStrip.position.set(0, 0.015, 0);
    scene.add(corridorStrip);

    // Build 6 3D Rooms based on initial rooms array
    const rigs: RoomRig[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    const initialRooms = roomsRef.current;
    initialRooms.forEach((room, idx) => {
      const pos = getRoomGridPosition(idx);
      const baseHex = new THREE.Color(room.profile.accentHex);

      const roomGroup = new THREE.Group();
      roomGroup.position.copy(pos);
      scene.add(roomGroup);

      // Room Floor Tile
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x0d1522,
        emissive: baseHex,
        emissiveIntensity: 0.08,
        roughness: 0.6,
        metalness: 0.2
      });
      const floorTile = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 6.0), floorMat);
      floorTile.position.set(0, 0.02, 0);
      floorTile.receiveShadow = true;
      roomGroup.add(floorTile);

      // Glowing Neon Perimeter Frame
      const frameMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: 0.85,
        roughness: 0.25
      });
      const borderF = new THREE.Mesh(new THREE.BoxGeometry(6.46, 0.06, 0.08), frameMat);
      borderF.position.set(0, 0.06, 3.0);
      roomGroup.add(borderF);
      const borderB = new THREE.Mesh(new THREE.BoxGeometry(6.46, 0.06, 0.08), frameMat);
      borderB.position.set(0, 0.06, -3.0);
      roomGroup.add(borderB);
      const borderL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 6.0), frameMat);
      borderL.position.set(-3.2, 0.06, 0);
      roomGroup.add(borderL);
      const borderR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 6.0), frameMat);
      borderR.position.set(3.2, 0.06, 0);
      roomGroup.add(borderR);

      // Back Wall & Glass Side Partitions
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 2.9, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.7, metalness: 0.25 })
      );
      backWall.position.set(0, 1.48, -2.92);
      backWall.receiveShadow = true;
      roomGroup.add(backWall);

      // Back wall horizontal glowing neon stripe
      const wallStripe = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.06, 0.05), frameMat);
      wallStripe.position.set(0, 2.55, -2.82);
      roomGroup.add(wallStripe);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.14,
        roughness: 0.1,
        metalness: 0.1,
        side: THREE.DoubleSide
      });
      const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.5, 4.6), glassMat);
      leftGlass.position.set(-3.18, 1.3, -0.6);
      roomGroup.add(leftGlass);
      const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.5, 4.6), glassMat);
      rightGlass.position.set(3.18, 1.3, -0.6);
      roomGroup.add(rightGlass);

      // Corner Pillars
      [
        [-3.18, -2.92],
        [3.18, -2.92],
        [-3.18, 1.7],
        [3.18, 1.7]
      ].forEach(([px, pz]) => {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 2.92, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 })
        );
        pillar.position.set(px, 1.48, pz);
        roomGroup.add(pillar);
      });

      // Server Rack in back-left corner
      const rack = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 2.1, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.4 })
      );
      rack.position.set(-2.35, 1.08, -2.2);
      rack.castShadow = true;
      roomGroup.add(rack);
      for (let l = 0; l < 4; l++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.04), frameMat);
        led.position.set(-2.35, 0.65 + l * 0.36, -1.81);
        roomGroup.add(led);
      }

      // Desk
      const deskMat = new THREE.MeshStandardMaterial({ color: 0x152033, roughness: 0.45, metalness: 0.35 });
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.14, 1.35), deskMat);
      deskTop.position.set(0.2, 0.96, 0.65);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      roomGroup.add(deskTop);

      [-1.3, 1.7].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.94, 1.15), deskMat);
        leg.position.set(lx, 0.48, 0.65);
        leg.castShadow = true;
        roomGroup.add(leg);
      });

      // Keyboard on desk
      const kb = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.04, 0.36),
        new THREE.MeshStandardMaterial({ color: 0x0a0f1a, emissive: baseHex, emissiveIntensity: 0.35 })
      );
      kb.position.set(0.15, 1.05, 0.35);
      roomGroup.add(kb);

      // Dual Holographic Monitors on Desk (facing employee at z = -0.3)
      const screenMat = new THREE.MeshStandardMaterial({
        color: baseHex,
        emissive: baseHex,
        emissiveIntensity: 0.75,
        roughness: 0.2
      });
      const monitorL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.06), screenMat);
      monitorL.position.set(-0.48, 1.45, 0.95);
      monitorL.rotation.y = -0.2;
      roomGroup.add(monitorL);

      const monitorR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.06), screenMat);
      monitorR.position.set(0.78, 1.45, 0.95);
      monitorR.rotation.y = 0.2;
      roomGroup.add(monitorR);

      // Chair
      const chairMat = new THREE.MeshStandardMaterial({ color: 0x1a2436, roughness: 0.6 });
      const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.78), chairMat);
      chairSeat.position.set(0.15, 0.56, -0.38);
      roomGroup.add(chairSeat);
      const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.12), chairMat);
      chairBack.position.set(0.15, 1.08, -0.76);
      roomGroup.add(chairBack);
      const chairPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.52, 10), chairMat);
      chairPedestal.position.set(0.15, 0.28, -0.38);
      roomGroup.add(chairPedestal);

      // Employee 3D Character seated on chair facing monitors (+Z)
      const { character, torsoGroup, headGroup, leftArm, rightArm } = buildEmployeeCharacter(room.profile);
      character.position.set(0.15, 0.06, -0.4);
      roomGroup.add(character);

      // Specialty Prop Floating Pedestal in back-right corner
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.66, 0.36, 16),
        new THREE.MeshStandardMaterial({ color: 0x111a2b, roughness: 0.4, metalness: 0.5 })
      );
      pedestal.position.set(2.05, 0.22, -1.75);
      roomGroup.add(pedestal);

      const { propGroup, secondaryProp } = buildSpecialtyProp(room.profile.id, baseHex);
      propGroup.position.set(2.05, 1.38, -1.75);
      roomGroup.add(propGroup);

      // Pulse Ring around Specialty Pedestal when ACTION
      const pulseRingMat = new THREE.MeshBasicMaterial({
        color: baseHex,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide
      });
      const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.76, 28), pulseRingMat);
      pulseRing.rotation.x = -Math.PI / 2;
      pulseRing.position.set(2.05, 0.44, -1.75);
      roomGroup.add(pulseRing);

      // Room Point Light
      const deskLampLight = new THREE.PointLight(baseHex, 1.6, 8.5, 1.6);
      deskLampLight.position.set(0, 2.8, 0);
      roomGroup.add(deskLampLight);

      // Invisible Raycast Hit Box for clicking/hovering room easily
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(6.3, 3.0, 5.9),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitBox.position.set(0, 1.5, 0);
      hitBox.userData = { roomId: room.profile.id };
      roomGroup.add(hitBox);
      hitMeshes.push(hitBox);

      rigs.push({
        id: room.profile.id,
        root: roomGroup,
        center: pos.clone(),
        baseHex,
        hitBox,
        frameMat,
        floorMat,
        screenMat,
        deskLampLight,
        pulseRing,
        pulseRingMat,
        torsoGroup,
        headGroup,
        leftArm,
        rightArm,
        propGroup,
        secondaryProp
      });
    });

    // Pointer Interaction (Raycaster click + hover)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const rId = intersects[0].object.userData.roomId as AiEmployeeId;
        setHoveredRoomId(rId);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredRoomId(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // user was dragging OrbitControls, not clicking
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const rId = intersects[0].object.userData.roomId as AiEmployeeId;
        onSelectRef.current(rId);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Camera Focus Smooth Transition State
    let lastFocusRequested: AiEmployeeId | 'all' = focusRef.current;
    let cameraLerpActive = false;
    const desiredCamPos = new THREE.Vector3(0, 14.5, 19.5);
    const desiredTarget = new THREE.Vector3(0, 1.0, 0);

    // Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, entry.contentRect.width);
        const h = Math.max(360, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let lastOverlayPush = 0;
    const tempVec = new THREE.Vector3();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Detect focus preset change from UI buttons
      if (focusRef.current !== lastFocusRequested) {
        lastFocusRequested = focusRef.current;
        if (lastFocusRequested === 'all') {
          desiredCamPos.set(0, 16.5, 22.5);
          desiredTarget.set(0, 1.0, 0);
        } else {
          const targetRig = rigs.find((r) => r.id === lastFocusRequested);
          if (targetRig) {
            desiredTarget.set(targetRig.center.x, 1.2, targetRig.center.z - 0.3);
            desiredCamPos.set(targetRig.center.x + 2.4, 5.2, targetRig.center.z + 7.2);
          }
        }
        cameraLerpActive = true;
      }

      if (cameraLerpActive) {
        camera.position.lerp(desiredCamPos, 0.08);
        controls.target.lerp(desiredTarget, 0.08);
        if (camera.position.distanceTo(desiredCamPos) < 0.08 && controls.target.distanceTo(desiredTarget) < 0.08) {
          cameraLerpActive = false;
        }
      }

      const currentRooms = roomsRef.current;
      const activeSelected = selectedRef.current;

      rigs.forEach((rig, idx) => {
        const telemetry = currentRooms.find((r) => r.profile.id === rig.id);
        const status = telemetry?.status || 'MONITORING';
        const isSelected = activeSelected === rig.id;
        const phase = idx * 1.3;

        if (status === 'ACTION') {
          // High-energy active animation!
          const fast = elapsed * 9 + phase;
          rig.torsoGroup.rotation.x = 0.16 + Math.sin(fast * 0.5) * 0.05;
          rig.headGroup.rotation.y = Math.sin(fast * 0.35) * 0.36;
          rig.headGroup.rotation.x = -0.05 + Math.sin(fast * 0.7) * 0.06;
          rig.leftArm.rotation.x = Math.sin(fast) * 0.32;
          rig.rightArm.rotation.x = Math.cos(fast) * 0.32;

          // Prop goes overdrive
          rig.propGroup.position.y = 1.48 + Math.sin(elapsed * 4.5 + phase) * 0.16;
          rig.propGroup.rotation.y += 0.055;
          if (rig.secondaryProp) {
            rig.secondaryProp.rotation.z = Math.sin(elapsed * 5 + phase) * 0.35;
          }

          // Pulsing floor ring
          const wave = (elapsed * 1.4 + idx * 0.2) % 1;
          rig.pulseRing.scale.setScalar(1 + wave * 1.6);
          rig.pulseRingMat.opacity = (1 - wave) * 0.75;

          rig.frameMat.emissiveIntensity = isSelected ? 2.2 : 1.55 + Math.sin(elapsed * 8) * 0.35;
          rig.screenMat.emissiveIntensity = 1.3 + Math.sin(elapsed * 12) * 0.25;
          rig.floorMat.emissiveIntensity = isSelected ? 0.25 : 0.18;
          rig.deskLampLight.intensity = 2.8 + Math.sin(elapsed * 8) * 0.45;
        } else if (status === 'MONITORING') {
          // Steady active typing & scanning patrol
          const typing = elapsed * 4.2 + phase;
          rig.torsoGroup.rotation.x = 0.06 + Math.sin(elapsed * 1.8 + phase) * 0.025;
          rig.headGroup.rotation.y = Math.sin(elapsed * 0.9 + phase) * 0.24;
          rig.headGroup.rotation.x = 0.03;
          rig.leftArm.rotation.x = Math.sin(typing) * 0.14;
          rig.rightArm.rotation.x = Math.sin(typing + Math.PI) * 0.14;

          rig.propGroup.position.y = 1.38 + Math.sin(elapsed * 1.8 + phase) * 0.08;
          rig.propGroup.rotation.y += 0.014;
          if (rig.secondaryProp && rig.id === 'moderation') {
            rig.secondaryProp.rotation.z = Math.sin(elapsed * 1.4 + phase) * 0.12;
          }

          rig.pulseRingMat.opacity = 0;
          rig.frameMat.emissiveIntensity = isSelected ? 1.8 : 0.85;
          rig.screenMat.emissiveIntensity = 0.8;
          rig.floorMat.emissiveIntensity = isSelected ? 0.18 : 0.08;
          rig.deskLampLight.intensity = isSelected ? 2.2 : 1.5;
        } else {
          // OFFLINE — resting dimmed room
          rig.torsoGroup.rotation.x = 0.22;
          rig.headGroup.rotation.x = 0.25;
          rig.headGroup.rotation.y = 0;
          rig.leftArm.rotation.x = 0;
          rig.rightArm.rotation.x = 0;
          rig.propGroup.position.y = 1.18;
          rig.pulseRingMat.opacity = 0;
          rig.frameMat.emissiveIntensity = isSelected ? 1.0 : 0.25;
          rig.screenMat.emissiveIntensity = 0.1;
          rig.floorMat.emissiveIntensity = 0.02;
          rig.deskLampLight.intensity = 0.45;
        }
      });

      controls.update();
      renderer.render(scene, camera);

      // Update projected 2D HTML badges ~20fps for crisp zero-flicker floating HUD
      if (elapsed - lastOverlayPush > 0.045) {
        lastOverlayPush = elapsed;
        const cw = container.clientWidth || width;
        const ch = container.clientHeight || height;
        const nextOverlays: Record<string, ProjectedOverlay> = {};
        for (const rig of rigs) {
          tempVec.set(rig.center.x, 3.35, rig.center.z - 0.6);
          tempVec.project(camera);
          const visible = tempVec.z < 1;
          const x = (tempVec.x * 0.5 + 0.5) * cw;
          const y = (-tempVec.y * 0.5 + 0.5) * ch;
          nextOverlays[rig.id] = { id: rig.id, x, y, visible };
        }
        setOverlays(nextOverlays);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []); // Run WebGL setup once cleanly; updates flow via refs!

  if (webglError) {
    return (
      <div className="w-full h-[540px] flex flex-col items-center justify-center rounded-2xl border border-charcoal-800 bg-charcoal-950/90 text-center p-6">
        <WifiOff className="w-10 h-10 text-red-400 mb-3" />
        <h3 className="text-base font-bold text-white mb-1">WebGL 3D Tidak Tersedia</h3>
        <p className="text-xs text-charcoal-400 max-w-md">{webglError}</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[580px] sm:h-[620px] rounded-2xl overflow-hidden border border-charcoal-800/90 bg-[#05080f] select-none">
      {/* Three.js WebGL Mount */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Crisp Projected 2D HTML Labels Over Each 3D Room */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {rooms.map((room) => {
          const pos = overlays[room.profile.id];
          if (!pos || !pos.visible) return null;

          const isSelected = selectedRoomId === room.profile.id;
          const isHovered = hoveredRoomId === room.profile.id;
          const Icon = getIconComponent(room.profile.id);

          return (
            <button
              key={room.profile.id}
              type="button"
              onClick={() => onSelectRoom(room.profile.id)}
              style={{
                left: `${pos.x}px`,
                top: `${pos.y}px`,
                transform: 'translate(-50%, -100%)'
              }}
              className="pointer-events-auto absolute flex flex-col items-center gap-1 transition-transform duration-150"
            >
              {/* Floating Speech Bubble when ACTION */}
              {room.status === 'ACTION' && room.lastEvent && (
                <div
                  className="max-w-[195px] px-2.5 py-1 rounded-lg text-[10px] font-semibold text-white shadow-lg border backdrop-blur-md animate-bounce truncate"
                  style={{
                    backgroundColor: 'rgba(9, 14, 24, 0.92)',
                    borderColor: room.profile.accentHex
                  }}
                >
                  ⚡ {room.lastEvent.actionTitle}
                </div>
              )}

              {/* Room Identity Badge */}
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border backdrop-blur-md transition-all shadow-lg ${
                  isSelected
                    ? 'scale-105 bg-charcoal-950/95 ring-2 ring-white/40'
                    : isHovered
                    ? 'scale-105 bg-charcoal-950/90'
                    : 'bg-charcoal-950/80'
                }`}
                style={{ borderColor: isSelected ? '#ffffff' : `${room.profile.accentHex}99` }}
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${room.profile.accentHex}26`, color: room.profile.accentHex }}
                >
                  <Icon className="w-3 h-3" />
                </span>
                <div className="text-left leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-white whitespace-nowrap">{room.profile.name}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                        room.status === 'ACTION'
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : room.status === 'MONITORING'
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-charcoal-800 text-charcoal-400'
                      }`}
                    >
                      {room.status === 'ACTION' && <Activity className="w-2.5 h-2.5 animate-pulse" />}
                      {room.status === 'ACTION' ? 'BERAKSI' : room.status === 'MONITORING' ? 'JAGA' : 'OFF'}
                    </span>
                  </div>
                  <div className="text-[9px] text-charcoal-400 font-medium whitespace-nowrap">
                    Kamar 0{room.profile.roomNumber} · {room.totalHandled} tugas
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Helper Pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="px-3 py-1.5 rounded-xl bg-charcoal-950/85 border border-charcoal-800 text-charcoal-300 backdrop-blur-md">
          🖱️ Drag untuk putar 3D · Scroll untuk zoom · Klik kamar / karyawan untuk detail &amp; ganti nama
        </div>
        <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-charcoal-950/85 border border-charcoal-800 backdrop-blur-md">
          <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            BERAKSI (3 menit terakhir)
          </span>
          <span className="flex items-center gap-1.5 text-cyan-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            SIAGA MEMANTAU
          </span>
        </div>
      </div>
    </div>
  );
}

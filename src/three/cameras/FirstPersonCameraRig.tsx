import React, { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import gsap from 'gsap';
import {
  CameraViewMode,
  PreviewCameraPreset,
  SeatData,
  TheaterConfiguration,
  WalkInputState,
} from '../../types/cinema';
import { getTheaterCameraPresetPose } from './cameraPresets';
import { cinemaAudioEngine } from '../../services/audio/cinemaAudioEngine';
import { computeAdaptiveCinemaFov, isMobileDevice } from '../../utils/formatters';
import { beachHeightAt } from '../models/beachTerrain';
import { FourDxLiveTelemetry } from '../models/fourDxTelemetry';
import {
  CorridorAnimationState,
  CorridorPhase,
  getCorridorThemeConfig,
} from '../models/corridorThemes';
import {
  buildTheaterColliders,
  findGazedSeat,
  getCurvedScreenSurfaceZ,
  getSideWallClearanceX,
  getWalkFloorHeight,
  resolveOrbitRayCollision,
  resolveWalkCollision,
} from './theaterColliders';
import {
  VIOLET_EXIT_DOOR_Z,
  VIOLET_FIRST_ROW_Z,
  VIOLET_PARAPET_X,
} from '../../config/seating/violetWaveLayout';

const _listenerFwd = new THREE.Vector3();
const _listenerUp = new THREE.Vector3();
const _walkForwardVec = new THREE.Vector3();
const _walkRightVec = new THREE.Vector3();
const _gazeDir = new THREE.Vector3();

const WALK_EYE_HEIGHT = 1.62;
const WALK_SPEED = 2.9;
const WALK_SPRINT_SPEED = 4.9;
const WALK_TURN_SPEED = 1.65;

export interface WalkDoorHudState {
  nearPortal: boolean;
  inCorridor: boolean;
  doorOpen: boolean;
}

interface FirstPersonCameraRigProps {
  config: TheaterConfiguration;
  seats: SeatData[];
  seat: SeatData;
  viewMode: CameraViewMode;
  entranceComplete: boolean;
  onEntranceComplete: () => void;
  resetViewSignal: number;
  skipWalkSignal: number;
  scanTicketSignal: number;
  corridorStateRef: React.MutableRefObject<CorridorAnimationState>;
  onCorridorPhaseChange?: (phase: CorridorPhase) => void;
  collidableMeshesRef?: React.MutableRefObject<THREE.Object3D[]>;
  onGazeSeatChange?: (seatId: string | null) => void;
  onWalkDoorStateChange?: (state: WalkDoorHudState) => void;
  onCorridorLitChange?: (lit: boolean) => void;
  isPlaying: boolean;
  isSoftwareGl?: boolean;
  fourDxCameraIntensity: number; // 0..1
  fourDxTelemetryRef?: React.MutableRefObject<FourDxLiveTelemetry>;
  walkInputRef?: React.MutableRefObject<WalkInputState>;
  hallPreset?: PreviewCameraPreset;
  hallPresetSignal?: number;
}

function clampInsideHall(
  pos: { x: number; y: number; z: number },
  config: TheaterConfiguration,
) {
  const isBeach = config.environmentProfile.architectureStyle === 'beach';
  if (isBeach) {
    const maxHalfX = 24;
    const minZ = config.screenPosition[2] + 1.5;
    const maxZ = 22;
    pos.x = THREE.MathUtils.clamp(pos.x, -maxHalfX, maxHalfX);
    pos.z = THREE.MathUtils.clamp(pos.z, minZ, maxZ);

    const variant =
      config.theaterId === 'beach_bioluminescent' ? 'bioluminescent' : 'sunset';
    const floorY = beachHeightAt(pos.x, pos.z, variant);
    const minY = floorY + 0.72;
    const maxY = 18;
    pos.y = THREE.MathUtils.clamp(pos.y, minY, maxY);
    return;
  }

  const sideClear = getSideWallClearanceX(config);
  const maxHalfX = Math.max(1.2, config.auditoriumWidth / 2 - sideClear);
  pos.x = THREE.MathUtils.clamp(pos.x, -maxHalfX, maxHalfX);

  const minZ = config.screenPosition[2] + getCurvedScreenSurfaceZ(pos.x, config) + 0.65;
  const maxZ = config.auditoriumLength / 2 - 0.72;
  pos.z = THREE.MathUtils.clamp(pos.z, minZ, maxZ);

  let floorY = 0;
  const onVioletGroundPromenade =
    config.sideLightStyle === 'violet_zigzag_waves' &&
    pos.y < 2.65 &&
    pos.x >= VIOLET_PARAPET_X - 0.12 &&
    pos.z <= VIOLET_EXIT_DOOR_Z + 11.4;
  if (!onVioletGroundPromenade && pos.z >= config.firstRowZ - config.rowSpacing * 0.5) {
    const r = THREE.MathUtils.clamp(
      Math.round((pos.z - config.firstRowZ) / Math.max(0.5, config.rowSpacing)),
      0,
      Math.max(0, config.seatingRows - 1),
    );
    floorY = r * config.rowElevationStep;
  }
  const minY = floorY + 0.85;
  const ceilingMargin = config.auditoriumHeight > 12 ? 1.05 : 0.75;
  const maxY = Math.max(minY + 0.5, config.auditoriumHeight - ceilingMargin);
  pos.y = THREE.MathUtils.clamp(pos.y, minY, maxY);
}

export const FirstPersonCameraRig: React.FC<FirstPersonCameraRigProps> = ({
  config,
  seats,
  seat,
  viewMode,
  entranceComplete,
  onEntranceComplete,
  resetViewSignal,
  skipWalkSignal,
  scanTicketSignal,
  corridorStateRef,
  onCorridorPhaseChange,
  collidableMeshesRef,
  onGazeSeatChange,
  onWalkDoorStateChange,
  onCorridorLitChange,
  isPlaying,
  isSoftwareGl = false,
  fourDxCameraIntensity,
  fourDxTelemetryRef,
  walkInputRef,
  hallPreset = 'overview',
  hallPresetSignal = 0,
}) => {
  const { camera, gl, size } = useThree();
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const walkTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const glideTweenRef = useRef<gsap.core.Tween | null>(null);
  const isGlidingRef = useRef(false);
  const [isGliding, setIsGliding] = useState(false);
  const orbitControlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const hallTargetPosRef = useRef(new THREE.Vector3());
  const hallTargetLookRef = useRef(new THREE.Vector3());
  const hallPresetRef = useRef<PreviewCameraPreset>(hallPreset);
  hallPresetRef.current = hallPreset;
  const isHallPresetTransitioningRef = useRef(false);

  const handleOrbitControlsRef = useCallback(
    (instance: ComponentRef<typeof OrbitControls> | null) => {
      orbitControlsRef.current = instance;
      if (instance) {
        instance.target.copy(hallTargetLookRef.current);
        instance.update();
      }
    },
    [],
  );

  // Unlimited 360-degree yaw + comfortable pitch offset while seated or walking, with smooth inertia momentum
  const lookOffsetRef = useRef({
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    yawVel: 0,
    pitchVel: 0,
  });
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const isFirstTouchMoveRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0, timeMs: 0 });

  // Free-Walk physical state & keyboard tracking
  const walkPoseRef = useRef({
    x: 0,
    z: 0,
    groundY: 0,
    velX: 0,
    velZ: 0,
    stridePhase: 0,
  });
  const walkBaseAnglesRef = useRef({ yaw: 0, pitch: 0 });
  const pressedKeysRef = useRef<Set<string>>(new Set());

  const baseQuatRef = useRef(new THREE.Quaternion());
  const baseAnglesRef = useRef({ yaw: 0, pitch: 0 });
  const screenFullQuatRef = useRef(new THREE.Quaternion());
  const startQuatRef = useRef(new THREE.Quaternion());
  const lookEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const offsetEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const offsetQuatRef = useRef(new THREE.Quaternion());
  const lookTargetVec = useRef(new THREE.Vector3());

  const prevSeatIdRef = useRef<string>(seat.id);
  const prevViewModeRef = useRef<CameraViewMode>(viewMode);
  const entranceStartedRef = useRef(false);
  const scanTriggeredRef = useRef(false);
  const onEntranceCompleteRef = useRef(onEntranceComplete);
  onEntranceCompleteRef.current = onEntranceComplete;
  const onCorridorPhaseChangeRef = useRef(onCorridorPhaseChange);
  onCorridorPhaseChangeRef.current = onCorridorPhaseChange;
  const onGazeSeatChangeRef = useRef(onGazeSeatChange);
  onGazeSeatChangeRef.current = onGazeSeatChange;
  const onWalkDoorStateChangeRef = useRef(onWalkDoorStateChange);
  onWalkDoorStateChangeRef.current = onWalkDoorStateChange;
  const onCorridorLitChangeRef = useRef(onCorridorLitChange);
  onCorridorLitChangeRef.current = onCorridorLitChange;

  const colliders = useMemo(() => buildTheaterColliders(config, seats), [config, seats]);
  const lastGazedSeatRef = useRef<string | null>(null);
  const lastDoorStateRef = useRef<WalkDoorHudState>({
    nearPortal: false,
    inCorridor: false,
    doorOpen: false,
  });
  const lastCorridorLitRef = useRef(false);

  // Compute exact base orientation pointing from seat.eyePosition to seat.lookAtTarget
  useEffect(() => {
    const dummyCam = new THREE.PerspectiveCamera();
    dummyCam.position.set(...seat.eyePosition);
    dummyCam.lookAt(...seat.lookAtTarget);
    baseQuatRef.current.copy(dummyCam.quaternion);

    const euler = new THREE.Euler().setFromQuaternion(dummyCam.quaternion, 'YXZ');
    baseAnglesRef.current = { yaw: euler.y, pitch: euler.x };

    const fullDummy = new THREE.PerspectiveCamera();
    const fov = computeAdaptiveCinemaFov(config.categoryId, size.width, size.height);
    const fovRad = THREE.MathUtils.degToRad(fov);
    const viewportAspect = size.width / Math.max(1, size.height);
    const halfH = config.screenHeight / 2;
    const halfW = config.screenWidth / 2;
    const distV = halfH / Math.tan(fovRad / 2);
    const hFovRad = 2 * Math.atan(Math.tan(fovRad / 2) * viewportAspect);
    const distH = halfW / Math.tan(hFovRad / 2);
    const idealDist = Math.max(distV, distH) * 1.02;
    const clampedZ = Math.min(
      config.auditoriumLength / 2 - 0.8,
      config.screenPosition[2] + idealDist,
    );

    fullDummy.position.set(config.screenPosition[0], config.screenPosition[1], clampedZ);
    fullDummy.lookAt(...config.screenPosition);
    screenFullQuatRef.current.copy(fullDummy.quaternion);
  }, [seat, config, size.width, size.height]);

  // Dynamically adapt FOV on viewport resize / mobile portrait-landscape orientation changes
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const nextFov = computeAdaptiveCinemaFov(config.categoryId, size.width, size.height);
    if (Math.abs(persp.fov - nextFov) > 0.05) {
      persp.fov = nextFov;
      persp.updateProjectionMatrix();
    }
  }, [camera, config.categoryId, size.width, size.height]);

  // Initial Checkpoint Pose: Position guest in front of the theater's 3D Optical QR Turnstile holding their VIP Pass
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    persp.fov = computeAdaptiveCinemaFov(config.categoryId, size.width, size.height);
    persp.updateProjectionMatrix();

    if (entranceComplete || entranceStartedRef.current) {
      return;
    }
    entranceStartedRef.current = true;
    scanTriggeredRef.current = false;

    const theme = getCorridorThemeConfig(config);
    const isBeach = theme.isBeach;
    const beachVariant =
      config.theaterId === 'beach_bioluminescent' ? 'bioluminescent' : 'sunset';
    const isVioletWave = config.sideLightStyle === 'violet_zigzag_waves';
    const backZ = config.auditoriumLength / 2;
    const topTierY = (config.seatingRows - 1) * config.rowElevationStep;
    const gateZ = isBeach ? 16.0 : isVioletWave ? VIOLET_EXIT_DOOR_Z + 6.4 : backZ + 6.4;
    const startZ = gateZ + 2.45;
    const gateFloorY = isBeach
      ? beachHeightAt(0, gateZ, beachVariant) + 0.04
      : isVioletWave
        ? 0
        : topTierY;
    const startFloorY = isBeach
      ? beachHeightAt(0, startZ, beachVariant) + 0.04
      : isVioletWave
        ? 0
        : topTierY;

    corridorStateRef.current.phase = 'ticket_check';
    corridorStateRef.current.ticketScanT = 0;
    corridorStateRef.current.laserSweep = 0;
    corridorStateRef.current.laserActive = 0;
    corridorStateRef.current.verified = 0;
    corridorStateRef.current.scanFlash = 0;
    corridorStateRef.current.gateOpen = 0;
    corridorStateRef.current.ticketVisible = 1;
    corridorStateRef.current.doorOpen = 0;
    onCorridorPhaseChangeRef.current?.('ticket_check');

    camera.position.set(theme.portalX, startFloorY + 1.56, startZ);
    camera.lookAt(theme.portalX + 0.16, gateFloorY + 1.16, gateZ - 0.35);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, camera]);

  // Continuous 3D Entrance Sequence triggered by clicking Scan Ticket / 3D Pass / Scanner Gate
  useEffect(() => {
    if (entranceComplete || scanTicketSignal === 0 || scanTriggeredRef.current) {
      return;
    }
    scanTriggeredRef.current = true;

    const theme = getCorridorThemeConfig(config);
    const isBeach = theme.isBeach;
    const beachVariant =
      config.theaterId === 'beach_bioluminescent' ? 'bioluminescent' : 'sunset';
    const isVioletWave = config.sideLightStyle === 'violet_zigzag_waves';
    const backZ = config.auditoriumLength / 2;
    const topTierY = (config.seatingRows - 1) * config.rowElevationStep;
    const portalZ = isBeach ? 12.2 : isVioletWave ? VIOLET_EXIT_DOOR_Z + 0.08 : backZ + 0.08;
    const gateZ = isBeach ? 16.0 : isVioletWave ? VIOLET_EXIT_DOOR_Z + 6.4 : backZ + 6.4;
    const gateFloorY = isBeach
      ? beachHeightAt(0, gateZ, beachVariant) + 0.04
      : isVioletWave
        ? 0
        : topTierY;
    const portalFloorY = isBeach
      ? beachHeightAt(0, portalZ, beachVariant) + 0.04
      : isVioletWave
        ? 0
        : topTierY;

    const st = corridorStateRef.current;

    st.phase = 'scanning';
    onCorridorPhaseChangeRef.current?.('scanning');

    const proxy = {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      lookX: theme.portalX + 0.16,
      lookY: gateFloorY + 1.16,
      lookZ: gateZ - 0.35,
    };

    const tl = gsap.timeline({
      onUpdate: () => {
        camera.position.set(proxy.x, proxy.y, proxy.z);
        lookTargetVec.current.set(proxy.lookX, proxy.lookY, proxy.lookZ);
        camera.lookAt(lookTargetVec.current);
      },
      onComplete: () => {
        st.phase = 'done';
        st.doorOpen = 0;
        st.gateOpen = 0;
        st.ticketVisible = 0;
        st.scanFlash = 0;
        onCorridorPhaseChangeRef.current?.('done');
        camera.position.set(...seat.eyePosition);
        camera.quaternion.copy(baseQuatRef.current);
        onEntranceCompleteRef.current();
      },
    });

    // 1. Hold pass QR stub under the cantilevered optical laser arch & lean naturally in
    tl.to(
      st,
      {
        ticketScanT: 1,
        duration: 0.44,
        ease: 'power2.inOut',
      },
      0,
    );
    tl.to(
      proxy,
      {
        x: theme.portalX + 0.12,
        y: gateFloorY + 1.44,
        z: gateZ + 1.42,
        lookX: theme.portalX + 0.44,
        lookY: gateFloorY + 1.07,
        lookZ: gateZ + 0.32,
        duration: 0.44,
        ease: 'power2.inOut',
      },
      0,
    );

    // 2. Overhead optical cyan laser curtain sweeps visibly across the front-facing QR squares
    tl.to(st, { laserActive: 1, duration: 0.05 }, 0.42);
    tl.to(
      st,
      {
        laserSweep: 1,
        duration: 0.45,
        ease: 'sine.inOut',
      },
      0.45,
    );

    // 3. Verified emerald optical confirmation flash + OLED "ACCESS GRANTED" + speed-gate retraction
    tl.to(
      st,
      {
        verified: 1,
        laserActive: 0,
        scanFlash: 1,
        duration: 0.08,
      },
      0.9,
    );
    tl.to(
      st,
      {
        scanFlash: 0,
        duration: 0.34,
        ease: 'power2.out',
      },
      1.0,
    );
    tl.to(
      st,
      {
        gateOpen: 1,
        duration: 0.38,
        ease: 'power2.out',
      },
      0.94,
    );
    tl.to(
      st,
      {
        ticketVisible: 0,
        duration: 0.28,
        ease: 'power2.in',
      },
      1.08,
    );
    tl.to(
      proxy,
      {
        x: theme.portalX,
        y: gateFloorY + 1.62,
        lookX: theme.portalX,
        lookY: portalFloorY + 1.4,
        lookZ: portalZ - 4.0,
        duration: 0.42,
        ease: 'power2.out',
      },
      1.04,
    );

    // 4. Transition to continuous walk down the theater-specific corridor while auditorium doors swing/slide open
    tl.call(
      () => {
        st.phase = 'walking';
        onCorridorPhaseChangeRef.current?.('walking');
      },
      undefined,
      1.26,
    );

    const doorPrepZ = portalZ + 1.45;
    tl.to(
      proxy,
      {
        x: theme.portalX,
        y: portalFloorY + (isVioletWave ? 1.46 : 1.64),
        z: doorPrepZ,
        lookX: isVioletWave ? theme.portalX : theme.portalX * 0.6,
        lookY: isVioletWave ? 1.48 : config.screenPosition[1] * 0.72,
        lookZ: config.screenPosition[2],
        duration: 1.45,
        ease: 'power1.inOut',
      },
      1.26,
    );

    // Doors swing/slide wide open BEFORE the camera crosses the portal threshold — revealing the real 3D auditorium
    tl.to(
      st,
      {
        doorOpen: 1,
        duration: 0.92,
        ease: 'power2.inOut',
      },
      1.68,
    );

    const aisleX = seat.nearestAisleX;
    const targetRowPassageZ = seat.worldPosition[2] + 0.45;
    const lastRowZ = config.firstRowZ + Math.max(0, config.seatingRows - 1) * config.rowSpacing;
    const rearWalkZ = isBeach
      ? 11.15
      : THREE.MathUtils.clamp(
          (lastRowZ + 0.48 + (backZ - 0.16)) * 0.5,
          backZ - 0.96,
          backZ - 0.28,
        );
    const hallEntryFloorY = isBeach
      ? beachHeightAt(theme.portalX, rearWalkZ, beachVariant)
      : isVioletWave
        ? 0
        : topTierY;

    if (isVioletWave) {
      // Walk smoothly through the front-right ENTRANCE doors onto the flat promenade, then down to the front apron and up the right aisle
      tl.to(proxy, {
        x: theme.portalX,
        y: 1.46,
        z: VIOLET_EXIT_DOOR_Z - 1.15,
        lookX: 2.2,
        lookY: 2.25,
        lookZ: VIOLET_FIRST_ROW_Z - 1.7,
        duration: 0.82,
        ease: 'power1.inOut',
      });
      tl.to(
        st,
        {
          doorOpen: 0,
          duration: 0.85,
          ease: 'power2.inOut',
        },
        '>-0.2',
      );
      tl.to(proxy, {
        x: theme.portalX,
        y: 1.58,
        z: VIOLET_FIRST_ROW_Z - 1.8,
        lookX: 0,
        lookY: config.screenPosition[1] - 0.3,
        lookZ: config.screenPosition[2],
        duration: 1.15,
        ease: 'power2.inOut',
      });
      tl.to(proxy, {
        x: aisleX,
        y: Math.max(1.62, seat.worldPosition[1] * 0.45),
        z: Math.min(VIOLET_FIRST_ROW_Z - 0.7, targetRowPassageZ),
        duration: 0.78,
        ease: 'power1.inOut',
      });
    } else {
      // 5. Walk smoothly right through the open auditorium doorway into rear hall aisle
      tl.to(proxy, {
        x: theme.portalX,
        y: hallEntryFloorY + 1.62,
        z: rearWalkZ,
        lookX: 0,
        lookY: config.screenPosition[1] - 0.4,
        lookZ: config.screenPosition[2],
        duration: 0.75,
        ease: 'power1.inOut',
      });

      if (isBeach) {
        // Curve smoothly around rear Beach Projector Booth housing at [0,0,8.6..9.0]
        const bypassX = seat.worldPosition[0] < 0 ? -1.42 : 1.42;
        tl.to(proxy, {
          x: bypassX,
          y: beachHeightAt(bypassX, 10.0, beachVariant) + 1.62,
          z: 10.0,
          duration: 0.55,
          ease: 'power1.inOut',
        });
        tl.to(proxy, {
          x: bypassX,
          y: beachHeightAt(bypassX, 7.2, beachVariant) + 1.62,
          z: 7.2,
          duration: 0.65,
          ease: 'none',
        });
      } else if (Math.abs(aisleX - theme.portalX) > 0.18) {
        tl.to(proxy, {
          x: aisleX,
          y: topTierY + 1.64,
          z: rearWalkZ,
          duration: 0.72,
          ease: 'power2.inOut',
        });
      }

      // Gently close auditorium entrance doors behind guest as they head down toward their row
      tl.to(
        st,
        {
          doorOpen: 0,
          duration: 0.85,
          ease: 'power2.inOut',
        },
        '>-0.25',
      );
    }

    const startWalkZ = isBeach ? 7.2 : isVioletWave ? VIOLET_FIRST_ROW_Z - 0.7 : rearWalkZ;
    const aisleDistance = Math.abs(startWalkZ - targetRowPassageZ);
    const walkDuration = Math.min(2.2, Math.max(0.95, aisleDistance * 0.14));
    tl.to(proxy, {
      x: aisleX,
      y: seat.worldPosition[1] + 1.62,
      z: targetRowPassageZ,
      lookX: seat.worldPosition[0] * 0.4,
      lookY: config.screenPosition[1],
      duration: walkDuration,
      ease: 'power1.inOut',
    });

    const rowDistance = Math.abs(aisleX - seat.worldPosition[0]);
    const rowDuration = Math.min(1.15, Math.max(0.5, rowDistance * 0.24));
    tl.to(proxy, {
      x: seat.eyePosition[0],
      y: seat.worldPosition[1] + 1.54,
      z: targetRowPassageZ,
      lookX: seat.lookAtTarget[0],
      lookY: seat.lookAtTarget[1],
      lookZ: seat.lookAtTarget[2],
      duration: rowDuration,
      ease: 'power2.inOut',
    });

    tl.to(proxy, {
      x: seat.eyePosition[0],
      y: seat.eyePosition[1],
      z: seat.eyePosition[2],
      lookX: seat.lookAtTarget[0],
      lookY: seat.lookAtTarget[1],
      lookZ: seat.lookAtTarget[2],
      duration: 0.72,
      ease: 'power3.out',
    });

    walkTimelineRef.current = tl;

    return () => {
      tl.kill();
      walkTimelineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanTicketSignal, entranceComplete, config, camera]);

  // Smooth GSAP camera glide when shifting seats mid-show or switching viewMode (Seat / Walk / Hall / Screen Full)
  useEffect(() => {
    if (!entranceComplete) return;

    const seatChanged = prevSeatIdRef.current !== seat.id;
    const modeChanged = prevViewModeRef.current !== viewMode;

    if (!seatChanged && !modeChanged) return;
    prevSeatIdRef.current = seat.id;
    prevViewModeRef.current = viewMode;

    // Selecting another seat while already exploring in Hall Orbit shouldn't yank the camera away
    if (viewMode === 'hall' && !modeChanged) return;

    glideTweenRef.current?.kill();
    isGlidingRef.current = true;
    setIsGliding(true);
    lookOffsetRef.current.targetYaw = 0;
    lookOffsetRef.current.targetPitch = 0;
    lookOffsetRef.current.yaw = 0;
    lookOffsetRef.current.pitch = 0;
    lookOffsetRef.current.yawVel = 0;
    lookOffsetRef.current.pitchVel = 0;

    let targetPos: [number, number, number];
    const targetQuat = new THREE.Quaternion();

    if (viewMode !== 'walk') {
      corridorStateRef.current.doorOpen = 0;
      corridorStateRef.current.gateOpen = 0;
      if (lastGazedSeatRef.current !== null) {
        lastGazedSeatRef.current = null;
        onGazeSeatChangeRef.current?.(null);
      }
      if (
        lastDoorStateRef.current.nearPortal ||
        lastDoorStateRef.current.inCorridor ||
        lastDoorStateRef.current.doorOpen
      ) {
        lastDoorStateRef.current = { nearPortal: false, inCorridor: false, doorOpen: false };
        onWalkDoorStateChangeRef.current?.(lastDoorStateRef.current);
      }
      if (lastCorridorLitRef.current) {
        lastCorridorLitRef.current = false;
        onCorridorLitChangeRef.current?.(false);
      }
    }

    if (viewMode === 'walk') {
      const spawn = {
        x: seat.nearestAisleX,
        z: seat.worldPosition[2] + 0.42,
      };
      resolveWalkCollision(spawn, 0, 0, config, colliders);
      const groundY = getWalkFloorHeight(spawn.x, spawn.z, config);
      targetPos = [spawn.x, groundY + WALK_EYE_HEIGHT, spawn.z];

      const dummy = new THREE.PerspectiveCamera();
      dummy.position.set(...targetPos);
      dummy.lookAt(
        0,
        Math.max(groundY + 1.4, config.screenPosition[1] * 0.68),
        config.screenPosition[2],
      );
      targetQuat.copy(dummy.quaternion);

      const walkEuler = new THREE.Euler().setFromQuaternion(dummy.quaternion, 'YXZ');
      walkBaseAnglesRef.current = {
        yaw: walkEuler.y,
        pitch: THREE.MathUtils.clamp(walkEuler.x, -0.35, 0.35),
      };
      walkPoseRef.current = {
        x: spawn.x,
        z: spawn.z,
        groundY,
        velX: 0,
        velZ: 0,
        stridePhase: 0,
      };
    } else if (viewMode === 'hall') {
      const pose = getTheaterCameraPresetPose(config, hallPresetRef.current);
      const clampedHall = { x: pose.position[0], y: pose.position[1], z: pose.position[2] };
      clampInsideHall(clampedHall, config);
      targetPos = [clampedHall.x, clampedHall.y, clampedHall.z];
      const dummy = new THREE.PerspectiveCamera();
      dummy.position.set(...targetPos);
      dummy.lookAt(...pose.target);
      targetQuat.copy(dummy.quaternion);
      hallTargetPosRef.current.set(...targetPos);
      hallTargetLookRef.current.set(...pose.target);
      isHallPresetTransitioningRef.current = false;
    } else if (viewMode === 'screen_full') {
      const curSize = sizeRef.current;
      const fov = computeAdaptiveCinemaFov(config.categoryId, curSize.width, curSize.height);
      const fovRad = THREE.MathUtils.degToRad(fov);
      const viewportAspect = curSize.width / Math.max(1, curSize.height);
      const halfH = config.screenHeight / 2;
      const halfW = config.screenWidth / 2;
      const distV = halfH / Math.tan(fovRad / 2);
      const hFovRad = 2 * Math.atan(Math.tan(fovRad / 2) * viewportAspect);
      const distH = halfW / Math.tan(hFovRad / 2);
      const idealDist = Math.max(distV, distH) * 1.02;
      const clampedZ = Math.min(
        config.auditoriumLength / 2 - 0.8,
        config.screenPosition[2] + idealDist,
      );

      targetPos = [
        config.screenPosition[0],
        config.screenPosition[1],
        clampedZ,
      ];
      targetQuat.copy(screenFullQuatRef.current);
    } else {
      targetPos = [...seat.eyePosition];
      targetQuat.copy(baseQuatRef.current);
    }

    const startPos = camera.position.clone();
    startQuatRef.current.copy(camera.quaternion);
    const proxy = { t: 0 };

    glideTweenRef.current = gsap.to(proxy, {
      t: 1,
      duration: 0.78,
      ease: 'power2.inOut',
      onUpdate: () => {
        camera.position.set(
          THREE.MathUtils.lerp(startPos.x, targetPos[0], proxy.t),
          THREE.MathUtils.lerp(startPos.y, targetPos[1], proxy.t),
          THREE.MathUtils.lerp(startPos.z, targetPos[2], proxy.t),
        );
        camera.quaternion.slerpQuaternions(startQuatRef.current, targetQuat, proxy.t);
      },
      onComplete: () => {
        camera.position.set(...targetPos);
        camera.quaternion.copy(targetQuat);
        glideTweenRef.current = null;
        isGlidingRef.current = false;
        setIsGliding(false);
      },
    });

    return () => {
      if (glideTweenRef.current) {
        glideTweenRef.current.kill();
        glideTweenRef.current = null;
        isGlidingRef.current = false;
        setIsGliding(false);
      }
    };
  }, [seat, viewMode, entranceComplete, camera, config, colliders, corridorStateRef]);

  // Smoothly animate OrbitControls camera & target when switching Hall camera presets
  useEffect(() => {
    if (!entranceComplete || viewMode !== 'hall' || hallPresetSignal === 0) return;
    const pose = getTheaterCameraPresetPose(config, hallPreset);
    const clampedPos = { x: pose.position[0], y: pose.position[1], z: pose.position[2] };
    clampInsideHall(clampedPos, config);
    hallTargetPosRef.current.set(clampedPos.x, clampedPos.y, clampedPos.z);
    hallTargetLookRef.current.set(pose.target[0], pose.target[1], pose.target[2]);
    isHallPresetTransitioningRef.current = true;
  }, [hallPreset, hallPresetSignal, entranceComplete, viewMode, config]);

  // Allow skipping entrance walk directly into exact seat
  useEffect(() => {
    if (skipWalkSignal > 0 && !entranceComplete) {
      if (walkTimelineRef.current) {
        walkTimelineRef.current.kill();
        walkTimelineRef.current = null;
      }
      corridorStateRef.current.phase = 'done';
      corridorStateRef.current.doorOpen = 0;
      corridorStateRef.current.gateOpen = 0;
      corridorStateRef.current.ticketVisible = 0;
      corridorStateRef.current.verified = 1;
      onCorridorPhaseChangeRef.current?.('done');
      camera.position.set(...seat.eyePosition);
      camera.quaternion.copy(baseQuatRef.current);
      onEntranceCompleteRef.current();
    }
  }, [skipWalkSignal, entranceComplete, camera, seat, corridorStateRef]);

  // Reset View back to screen center via shortest 360-degree turn
  useEffect(() => {
    if (resetViewSignal > 0) {
      const nearestTurn =
        Math.round(lookOffsetRef.current.yaw / (Math.PI * 2)) * (Math.PI * 2);
      lookOffsetRef.current.targetYaw = nearestTurn;
      lookOffsetRef.current.targetPitch = 0;
      lookOffsetRef.current.yawVel = 0;
      lookOffsetRef.current.pitchVel = 0;
    }
  }, [resetViewSignal]);

  // Keyboard WASD / ArrowUp-Down / Shift / Q-E locomotion listener in Free-Walk mode
  useEffect(() => {
    const keys = pressedKeysRef.current;
    if (!entranceComplete || viewMode !== 'walk') {
      keys.clear();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'KeyQ' ||
        e.code === 'KeyE' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight'
      ) {
        if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
          e.preventDefault();
        }
        keys.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onBlur = () => {
      keys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      keys.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [entranceComplete, viewMode]);

  // Full 360-degree horizontal drag look + smooth touch momentum inertia while seated or walking
  useEffect(() => {
    const dom = gl.domElement;
    dom.style.touchAction = 'none';
    const canDragLook = entranceComplete && (viewMode === 'seat' || viewMode === 'walk');

    const onPointerDown = (e: PointerEvent) => {
      if (!canDragLook) return;
      if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
        return;
      }
      activePointerIdRef.current = e.pointerId;
      isDraggingRef.current = true;
      isFirstTouchMoveRef.current = e.pointerType === 'touch';
      lastPointerRef.current = { x: e.clientX, y: e.clientY, timeMs: performance.now() };
      lookOffsetRef.current.yawVel = 0;
      lookOffsetRef.current.pitchVel = 0;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unsupported
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current || !canDragLook) return;
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }

      const nowMs = performance.now();
      const elapsedSec = Math.max(0.008, Math.min(0.05, (nowMs - lastPointerRef.current.timeMs) / 1000));
      const rawDx = e.clientX - lastPointerRef.current.x;
      const rawDy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY, timeMs: nowMs };

      // Ignore tiny sub-pixel jitter and absorb browser touch-slop initial jump cleanly
      const maxStep = isFirstTouchMoveRef.current ? 18 : 70;
      isFirstTouchMoveRef.current = false;
      const dx = THREE.MathUtils.clamp(rawDx, -maxStep, maxStep);
      const dy = THREE.MathUtils.clamp(rawDy, -maxStep, maxStep);

      const isTouch = e.pointerType === 'touch';
      const walkLookSign = viewMode === 'walk' ? -1 : 1;
      const yawStep = dx * (isTouch ? 0.0046 : 0.0042) * walkLookSign;
      const pitchStep = dy * (isTouch ? 0.0033 : 0.0031) * walkLookSign;

      const look = lookOffsetRef.current;
      look.targetYaw += yawStep;
      look.targetPitch = THREE.MathUtils.clamp(look.targetPitch + pitchStep, -1.22, 1.22);

      if (isTouch) {
        const instYawVel = THREE.MathUtils.clamp(yawStep / elapsedSec, -5.0, 5.0);
        const instPitchVel = THREE.MathUtils.clamp(pitchStep / elapsedSec, -2.8, 2.8);
        look.yawVel = THREE.MathUtils.lerp(look.yawVel, instYawVel, 0.35);
        look.pitchVel = THREE.MathUtils.lerp(look.pitchVel, instPitchVel, 0.35);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
        return;
      }
      if (activePointerIdRef.current !== null) {
        try {
          if (dom.hasPointerCapture(activePointerIdRef.current)) {
            dom.releasePointerCapture(activePointerIdRef.current);
          }
        } catch {
          // Ignore release failure
        }
      }
      isDraggingRef.current = false;
      activePointerIdRef.current = null;
      isFirstTouchMoveRef.current = false;
      // Only carry forward touch inertia if the last move was recent (< 75ms)
      if (performance.now() - lastPointerRef.current.timeMs > 75) {
        lookOffsetRef.current.yawVel = 0;
        lookOffsetRef.current.pitchVel = 0;
      }
    };

    const onBlur = () => {
      isDraggingRef.current = false;
      activePointerIdRef.current = null;
      isFirstTouchMoveRef.current = false;
      lookOffsetRef.current.yawVel = 0;
      lookOffsetRef.current.pitchVel = 0;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl, entranceComplete, viewMode]);

  const lastListenerPoseRef = useRef<number[] | null>(null);

  const syncAudioListener = () => {
    if (config.categoryId === 'beach') return;
    if (!cinemaAudioEngine.initialized) return;
    _listenerFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _listenerUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    const fx = _listenerFwd.x;
    const fy = _listenerFwd.y;
    const fz = _listenerFwd.z;
    const prev = lastListenerPoseRef.current;
    if (
      prev &&
      Math.abs(prev[0] - px) < 1e-4 &&
      Math.abs(prev[1] - py) < 1e-4 &&
      Math.abs(prev[2] - pz) < 1e-4 &&
      Math.abs(prev[3] - fx) < 1e-4 &&
      Math.abs(prev[4] - fy) < 1e-4 &&
      Math.abs(prev[5] - fz) < 1e-4
    ) {
      return;
    }
    if (prev) {
      prev[0] = px;
      prev[1] = py;
      prev[2] = pz;
      prev[3] = fx;
      prev[4] = fy;
      prev[5] = fz;
    } else {
      lastListenerPoseRef.current = [px, py, pz, fx, fy, fz];
    }
    cinemaAudioEngine.updateListenerPose(
      px,
      py,
      pz,
      fx,
      fy,
      fz,
      _listenerUp.x,
      _listenerUp.y,
      _listenerUp.z,
    );
  };

  useFrame((_, delta) => {
    if (!entranceComplete) {
      // Do NOT clamp camera inside the hall while standing in or walking through the external entrance corridor
      syncAudioListener();
      return;
    }

    if (viewMode === 'hall' || isGlidingRef.current) {
      if (viewMode === 'hall' && !isGlidingRef.current && orbitControlsRef.current) {
        if (isHallPresetTransitioningRef.current) {
          const dtHall = Math.min(delta, 0.05);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, hallTargetPosRef.current.x, 5.5, dtHall);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, hallTargetPosRef.current.y, 5.5, dtHall);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, hallTargetPosRef.current.z, 5.5, dtHall);
          orbitControlsRef.current.target.x = THREE.MathUtils.damp(orbitControlsRef.current.target.x, hallTargetLookRef.current.x, 5.5, dtHall);
          orbitControlsRef.current.target.y = THREE.MathUtils.damp(orbitControlsRef.current.target.y, hallTargetLookRef.current.y, 5.5, dtHall);
          orbitControlsRef.current.target.z = THREE.MathUtils.damp(orbitControlsRef.current.target.z, hallTargetLookRef.current.z, 5.5, dtHall);
          orbitControlsRef.current.update();
          if (
            camera.position.distanceTo(hallTargetPosRef.current) < 0.04 &&
            orbitControlsRef.current.target.distanceTo(hallTargetLookRef.current) < 0.04
          ) {
            isHallPresetTransitioningRef.current = false;
          }
        }
        if (!isHallPresetTransitioningRef.current && collidableMeshesRef?.current?.length) {
          resolveOrbitRayCollision(
            orbitControlsRef.current.target,
            camera.position,
            collidableMeshesRef.current,
          );
        }
      }
      clampInsideHall(camera.position, config);
      syncAudioListener();
      return;
    }

    const dt = Math.min(delta, 0.05);

    const look = lookOffsetRef.current;
    if (!isDraggingRef.current && (Math.abs(look.yawVel) > 0.002 || Math.abs(look.pitchVel) > 0.002)) {
      look.targetYaw += look.yawVel * dt;
      look.targetPitch = THREE.MathUtils.clamp(look.targetPitch + look.pitchVel * dt, -1.22, 1.22);
      const decay = Math.exp(-4.8 * dt);
      look.yawVel *= decay;
      look.pitchVel *= decay;
    } else if (!isDraggingRef.current) {
      look.yawVel = 0;
      look.pitchVel = 0;
    }

    if (viewMode === 'walk') {
      const keys = pressedKeysRef.current;
      const touchIn = walkInputRef?.current;

      if (keys.has('KeyQ')) look.targetYaw += WALK_TURN_SPEED * dt;
      if (keys.has('KeyE')) look.targetYaw -= WALK_TURN_SPEED * dt;

      const followLambda = isDraggingRef.current ? 16 : 12;
      look.yaw = THREE.MathUtils.damp(look.yaw, look.targetYaw, followLambda, dt);
      look.pitch = THREE.MathUtils.damp(look.pitch, look.targetPitch, followLambda, dt);

      const finalYaw = walkBaseAnglesRef.current.yaw + look.yaw;
      const finalPitch = THREE.MathUtils.clamp(
        walkBaseAnglesRef.current.pitch + look.pitch,
        -1.28,
        1.28,
      );

      let fwdInput =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
        (touchIn ? touchIn.forward : 0);
      let rightInput =
        (keys.has('KeyD') ? 1 : 0) -
        (keys.has('KeyA') ? 1 : 0) +
        (touchIn ? touchIn.right : 0);

      const inputLen = Math.hypot(fwdInput, rightInput);
      if (inputLen > 1) {
        fwdInput /= inputLen;
        rightInput /= inputLen;
      }

      const isSprinting =
        keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(touchIn?.sprint);
      const moveSpeed = isSprinting ? WALK_SPRINT_SPEED : WALK_SPEED;

      _walkForwardVec.set(-Math.sin(finalYaw), 0, -Math.cos(finalYaw));
      _walkRightVec.set(Math.cos(finalYaw), 0, -Math.sin(finalYaw));

      const targetVx =
        (_walkForwardVec.x * fwdInput + _walkRightVec.x * rightInput) * moveSpeed;
      const targetVz =
        (_walkForwardVec.z * fwdInput + _walkRightVec.z * rightInput) * moveSpeed;

      const wp = walkPoseRef.current;
      wp.velX = THREE.MathUtils.damp(wp.velX, targetVx, 12, dt);
      wp.velZ = THREE.MathUtils.damp(wp.velZ, targetVz, 12, dt);

      wp.x += wp.velX * dt;
      wp.z += wp.velZ * dt;

      const st = corridorStateRef.current;
      const doorProx = resolveWalkCollision(wp, st.doorOpen, st.gateOpen, config, colliders, wp.groundY);

      // Proximity-activated doors & entrance turnstile paddles in Walk Mode
      st.doorOpen = THREE.MathUtils.damp(st.doorOpen, doorProx.nearPortal ? 1 : 0, 6.0, dt);
      st.gateOpen = THREE.MathUtils.damp(st.gateOpen, doorProx.nearGate ? 1 : 0, 7.5, dt);
      if (doorProx.nearGate) {
        st.verified = 1;
      }

      const nextCorridorLit = st.doorOpen > 0.04 || doorProx.inCorridor;
      if (nextCorridorLit !== lastCorridorLitRef.current) {
        lastCorridorLitRef.current = nextCorridorLit;
        onCorridorLitChangeRef.current?.(nextCorridorLit);
      }

      const doorOpenBool = st.doorOpen > 0.45;
      if (
        doorProx.nearPortal !== lastDoorStateRef.current.nearPortal ||
        doorProx.inCorridor !== lastDoorStateRef.current.inCorridor ||
        doorOpenBool !== lastDoorStateRef.current.doorOpen
      ) {
        lastDoorStateRef.current = {
          nearPortal: doorProx.nearPortal,
          inCorridor: doorProx.inCorridor,
          doorOpen: doorOpenBool,
        };
        onWalkDoorStateChangeRef.current?.(lastDoorStateRef.current);
      }

      const targetGroundY = getWalkFloorHeight(wp.x, wp.z, config, wp.groundY);
      wp.groundY = THREE.MathUtils.damp(wp.groundY, targetGroundY, 16, dt);

      const horizontalSpeed = Math.hypot(wp.velX, wp.velZ);
      let headBobY = 0;
      if (horizontalSpeed > 0.12) {
        wp.stridePhase += dt * horizontalSpeed * 2.7;
        headBobY =
          Math.sin(wp.stridePhase) *
          0.022 *
          Math.min(1, horizontalSpeed / WALK_SPEED);
      }

      camera.position.set(wp.x, wp.groundY + WALK_EYE_HEIGHT + headBobY, wp.z);
      lookEulerRef.current.set(finalPitch, finalYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(lookEulerRef.current);

      // Gaze-to-Sit target detection across available seats (zero allocations)
      _gazeDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const gazedSeat = doorProx.inCorridor
        ? null
        : findGazedSeat(camera.position, _gazeDir, colliders, 4.8);
      if (gazedSeat !== lastGazedSeatRef.current) {
        lastGazedSeatRef.current = gazedSeat;
        onGazeSeatChangeRef.current?.(gazedSeat);
      }

      syncAudioListener();
      return;
    }

    const followLambda = isDraggingRef.current ? 16 : 11;
    look.yaw = THREE.MathUtils.damp(look.yaw, look.targetYaw, followLambda, dt);
    look.pitch = THREE.MathUtils.damp(look.pitch, look.targetPitch, followLambda, dt);

    // Synchronized 4DX camera heave, pitch & roll matching each seat's local hydraulic pedestal pivot
    let motionX = 0;
    let motionY = 0;
    let swayPitch = 0;
    let swayRoll = 0;
    if (isPlaying && fourDxCameraIntensity > 0.01 && fourDxTelemetryRef) {
      const tel = fourDxTelemetryRef.current;
      motionY = tel.seatHeaveY * fourDxCameraIntensity;
      motionX = -Math.sin(tel.seatRollZ) * 0.92 * fourDxCameraIntensity;
      swayPitch = tel.seatPitchX * fourDxCameraIntensity;
      swayRoll = tel.seatRollZ * fourDxCameraIntensity;
    }

    if (viewMode === 'screen_full') {
      const fov = computeAdaptiveCinemaFov(config.categoryId, size.width, size.height);
      const fovRad = THREE.MathUtils.degToRad(fov);
      const viewportAspect = size.width / Math.max(1, size.height);
      const halfH = config.screenHeight / 2;
      const halfW = config.screenWidth / 2;
      const distV = halfH / Math.tan(fovRad / 2);
      const hFovRad = 2 * Math.atan(Math.tan(fovRad / 2) * viewportAspect);
      const distH = halfW / Math.tan(hFovRad / 2);
      const idealDist = Math.max(distV, distH) * 1.02;
      const clampedZ = Math.min(
        config.auditoriumLength / 2 - 0.8,
        config.screenPosition[2] + idealDist,
      );

      camera.position.set(
        config.screenPosition[0] + motionX * 0.5,
        config.screenPosition[1] + motionY * 0.5,
        clampedZ,
      );
      clampInsideHall(camera.position, config);
      offsetEulerRef.current.set(swayPitch * 0.45, 0, swayRoll * 0.45, 'YXZ');
      offsetQuatRef.current.setFromEuler(offsetEulerRef.current);
      camera.quaternion.copy(screenFullQuatRef.current).multiply(offsetQuatRef.current);
      syncAudioListener();
      return;
    }

    camera.position.set(
      seat.eyePosition[0] + motionX,
      seat.eyePosition[1] + motionY,
      seat.eyePosition[2],
    );
    clampInsideHall(camera.position, config);

    // Apply world-up 360-degree yaw + local pitch so turning 180° keeps horizon completely level
    const finalPitch = THREE.MathUtils.clamp(
      baseAnglesRef.current.pitch + look.pitch + swayPitch,
      -1.35,
      1.35,
    );
    const finalYaw = baseAnglesRef.current.yaw + look.yaw;
    lookEulerRef.current.set(finalPitch, finalYaw, swayRoll, 'YXZ');
    camera.quaternion.setFromEuler(lookEulerRef.current);
    syncAudioListener();
  });

  if (entranceComplete && viewMode === 'hall' && !isGliding) {
    const isLongHall = config.theaterId === '4dx_kinetic_250';
    const hallMaxDistance =
      config.environmentProfile.architectureStyle === 'beach'
        ? 28
        : isLongHall
          ? 26
          : Math.max(
              12,
              Math.hypot(config.auditoriumWidth, config.auditoriumLength) * 0.65,
            );
    const mobile = isMobileDevice();
    return (
      <OrbitControls
        ref={handleOrbitControlsRef}
        enablePan={false}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.075}
        rotateSpeed={mobile ? 0.62 : 0.72}
        minDistance={1.35}
        maxDistance={hallMaxDistance}
        minAzimuthAngle={-Infinity}
        maxAzimuthAngle={Infinity}
        maxPolarAngle={Math.PI * 0.58}
        minPolarAngle={0.22}
        onStart={() => {
          isHallPresetTransitioningRef.current = false;
        }}
        onChange={() => {
          if (
            !isHallPresetTransitioningRef.current &&
            orbitControlsRef.current &&
            collidableMeshesRef?.current?.length
          ) {
            resolveOrbitRayCollision(
              orbitControlsRef.current.target,
              camera.position,
              collidableMeshesRef.current,
            );
          }
          clampInsideHall(camera.position, config);
        }}
      />
    );
  }

  return null;
};

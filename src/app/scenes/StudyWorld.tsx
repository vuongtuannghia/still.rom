"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ComponentRef } from "react";
import * as THREE from "three";
import { STUDY_SEATS, type MapId, type StudySeat, type WeatherId, type WorldPlayer } from "../world-types";

type SceneProps = {
  map: MapId;
  weather: WeatherId;
  players: WorldPlayer[];
  me: WorldPlayer;
  occupiedSeatIds: string[];
  onWalkTo: (x: number, z: number) => void;
  showLabels: boolean;
};

const palette = {
  sunset: { sky: "#d8a17e", fog: "#d8a17e", ambient: 1.15, sun: "#ffd6a2" },
  starlight: { sky: "#10192c", fog: "#10192c", ambient: 0.54, sun: "#b8c5ff" },
  rain: { sky: "#172331", fog: "#172331", ambient: 0.48, sun: "#a6bed2" },
};

function Ground({ map, onWalkTo }: { map: MapId; onWalkTo: (x: number, z: number) => void }) {
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.07, 0]}
        receiveShadow
        onPointerDown={(event) => {
          event.stopPropagation();
          onWalkTo(event.point.x, event.point.z);
        }}
      >
        <planeGeometry args={[26, 26, 18, 18]} />
        <meshStandardMaterial color={map === "rooftop" ? "#795944" : "#547556"} roughness={0.92} />
      </mesh>
      {map === "rooftop" && Array.from({ length: 36 }, (_, index) => (
        <mesh key={index} position={[0, -0.047, (index - 17.5) * 0.73]} receiveShadow>
          <boxGeometry args={[25.8, 0.025, 0.71]} />
          <meshStandardMaterial
            color={["#86634b", "#795842", "#906c50", "#805d46"][index % 4]}
            roughness={0.94}
          />
        </mesh>
      ))}
    </group>
  );
}

function StringLights({ night }: { night: boolean }) {
  const cable = useRef<THREE.Group>(null);
  const bulbs = [-9, -6.75, -4.5, -2.25, 0, 2.25, 4.5, 6.75, 9];
  useFrame((state) => {
    if (!cable.current) return;
    cable.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.45) * 0.006;
  });
  return (
    <group ref={cable}>
      <mesh position={[0, 7.5, 7]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 18, 5]} />
        <meshStandardMaterial color="#443629" />
      </mesh>
      {bulbs.map((x, index) => (
        <group key={x} position={[x, 7.42 + Math.sin(index * 0.7) * 0.34, 7]}>
          <mesh>
            <sphereGeometry args={[0.13, 8, 6]} />
            <meshBasicMaterial color={night ? "#ffc77e" : "#ffe7a4"} />
          </mesh>
          <pointLight color="#ffbd72" intensity={night ? 0.7 : 0.28} distance={3.5} />
        </group>
      ))}
    </group>
  );
}

function Campfire() {
  const flame = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const flicker = Math.sin(state.clock.elapsedTime * 8) * 0.08
      + Math.sin(state.clock.elapsedTime * 13.7) * 0.05;
    if (flame.current) flame.current.scale.y = 1 + flicker;
    if (light.current) light.current.intensity = 2.8 + flicker * 5;
  });

  return (
    <group position={[-5.8, 0, -3.2]}>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.72, 0.85, 0.52, 8]} />
        <meshStandardMaterial color="#58463d" />
      </mesh>
      <group ref={flame} position={[0, 0.66, 0]}>
        <mesh>
          <dodecahedronGeometry args={[0.38, 0]} />
          <meshBasicMaterial color="#ff9a54" />
        </mesh>
        {[-0.3, 0.25].map((x) => (
          <mesh key={x} position={[x, 0.44, 0]} scale={[0.3, 0.48, 0.3]}>
            <coneGeometry args={[0.55, 1.2, 5]} />
            <meshBasicMaterial color="#ffca78" transparent opacity={0.82} />
          </mesh>
        ))}
      </group>
      <pointLight ref={light} position={[0, 1, 0]} color="#ff9348" intensity={2.8} distance={8} />
    </group>
  );
}

function GlassRailings() {
  return (
    <group>
      {[-12.4, 12.4].map((x) => (
        <mesh key={x} position={[x, 1, 0]} castShadow>
          <boxGeometry args={[0.12, 1.9, 25]} />
          <meshPhysicalMaterial color="#c8e5e3" transparent opacity={0.2} roughness={0.16} metalness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 1, -12.4]} castShadow>
        <boxGeometry args={[25, 1.9, 0.12]} />
        <meshPhysicalMaterial color="#c8e5e3" transparent opacity={0.2} roughness={0.16} metalness={0.18} />
      </mesh>
      {[-12, 12].map((x) =>
        [-11, -7, -3, 1, 5, 9, 12].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 1, z]}>
            <boxGeometry args={[0.12, 2.1, 0.12]} />
            <meshStandardMaterial color="#697477" metalness={0.65} />
          </mesh>
        )),
      )}
    </group>
  );
}

function City({ night }: { night: boolean }) {
  const blocks = useMemo(
    () =>
      Array.from({ length: 22 }, (_, index) => ({
        x: (index - 10.5) * 3.2,
        z: -18 - (index % 4) * 2,
        w: 1.6 + (index % 3) * 0.45,
        h: 5 + ((index * 17) % 12),
        color: ["#37465c", "#4b5364", "#53506a", "#344d5c"][index % 4],
      })),
    [],
  );

  return (
    <group>
      {blocks.map((building, index) => (
        <group key={index} position={[building.x, building.h / 2 - 0.2, building.z]}>
          <mesh castShadow>
            <boxGeometry args={[building.w, building.h, 1.9]} />
            <meshStandardMaterial color={night ? building.color : "#74616c"} roughness={0.78} />
          </mesh>
          {Array.from({ length: Math.floor(building.h / 1.5) }, (_, row) => (
            <mesh key={row} position={[0, -building.h / 2 + 0.8 + row * 1.35, 0.98]}>
              <boxGeometry args={[building.w * 0.7, 0.11, 0.025]} />
              <meshBasicMaterial color={row % 3 === 0 || index % 4 === 0 ? "#ffd78b" : "#8da9b6"} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 8, -39]}>
        <planeGeometry args={[90, 38]} />
        <meshBasicMaterial color={night ? "#172138" : "#e7b08a"} />
      </mesh>
    </group>
  );
}

function Planter({ position, pine = false }: { position: [number, number, number]; pine?: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.72, 0.5, 7]} />
        <meshStandardMaterial color={pine ? "#51483e" : "#b57250"} roughness={0.9} />
      </mesh>
      {pine ? (
        <group position={[0, 0.5, 0]}>
          <mesh position={[0, 0.3, 0]} castShadow>
            <coneGeometry args={[0.55, 1.2, 5]} />
            <meshStandardMaterial color="#52765a" flatShading />
          </mesh>
          <mesh position={[0, 0.92, 0]} castShadow>
            <coneGeometry args={[0.4, 1.1, 5]} />
            <meshStandardMaterial color="#668365" flatShading />
          </mesh>
          <mesh position={[0, 1.45, 0]} castShadow>
            <coneGeometry args={[0.25, 0.9, 5]} />
            <meshStandardMaterial color="#789278" flatShading />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.12, 0.16, 0.8, 5]} />
            <meshStandardMaterial color="#604736" />
          </mesh>
        </group>
      ) : (
        <group position={[0, 0.58, 0]}>
          <mesh position={[-0.2, 0.34, 0]} rotation={[0, 0, 0.26]}>
            <capsuleGeometry args={[0.16, 0.75, 3, 6]} />
            <meshStandardMaterial color="#698d72" flatShading />
          </mesh>
          <mesh position={[0.25, 0.4, 0.08]} rotation={[0, 0, -0.3]}>
            <capsuleGeometry args={[0.14, 0.68, 3, 6]} />
            <meshStandardMaterial color="#81976f" flatShading />
          </mesh>
          <mesh position={[0, 0.95, 0]}>
            <sphereGeometry args={[0.23, 8, 6]} />
            <meshStandardMaterial color="#d5aa72" flatShading />
          </mesh>
        </group>
      )}
    </group>
  );
}

function PineForest() {
  return (
    <group>
      <mesh position={[0, -0.01, -5.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.6, 12]} />
        <meshStandardMaterial color="#568895" roughness={0.26} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.03, -5.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.55, 3.9, 16]} />
        <meshStandardMaterial color="#a5a477" roughness={0.8} />
      </mesh>
      {Array.from({ length: 46 }, (_, index) => {
        const angle = index * 2.399;
        const radius = 8.5 + (index % 4) * 1.2;
        return (
          <Planter
            key={index}
            pine
            position={[Math.cos(angle) * radius, 0, Math.sin(angle) * radius - 1]}
          />
        );
      })}
      <Campfire />
      {[
        [-9, 3, 6],
        [9, 2, 6],
        [-10, 2, -3],
        [10, 2, -8],
      ].map(([x, y, z]) => (
        <pointLight key={`${x}-${z}`} position={[x, y, z]} color="#e5d58b" intensity={0.35} distance={8} />
      ))}
    </group>
  );
}

function TableAndChair({ seat, occupied }: { seat: StudySeat; occupied: boolean }) {
  const tableX = seat.x;
  const tableZ = seat.z - 0.8;
  const bench = seat.kind === "bench";
  const picnic = seat.kind === "picnic";

  return (
    <group position={[tableX, 0, tableZ]} rotation={[0, seat.yaw, 0]}>
      {!bench && !picnic && (
        <group>
          <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.6, 0.16, 0.85]} />
            <meshStandardMaterial color="#82563d" roughness={0.82} />
          </mesh>
          {[[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]].map(([x, z]) => (
            <mesh key={`${x}-${z}`} position={[x, 0.48, z]} castShadow>
              <cylinderGeometry args={[0.055, 0.075, 0.92, 5]} />
              <meshStandardMaterial color="#604731" />
            </mesh>
          ))}
        </group>
      )}
      {bench && (
        <mesh position={[0, 0.38, 0.32]} castShadow>
          <boxGeometry args={[1.65, 0.18, 0.58]} />
          <meshStandardMaterial color="#9b7354" />
        </mesh>
      )}
      {picnic && (
        <mesh position={[0, 0.06, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.38, 8]} />
          <meshStandardMaterial color="#c2a878" roughness={1} />
        </mesh>
      )}
      {!bench && (
        <group position={[0, picnic ? 0.28 : 0.73, 0.58]}>
          <mesh position={[0, 0.24, 0]} rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.62, 0.42, 0.045]} />
            <meshStandardMaterial color="#383e4a" />
          </mesh>
          <mesh position={[0, 0.26, 0.027]}>
            <boxGeometry args={[0.52, 0.31, 0.012]} />
            <meshStandardMaterial color="#9db7a5" emissive="#536957" emissiveIntensity={0.25} />
          </mesh>
        </group>
      )}
      {!occupied && (
        <mesh position={[0, 1.28, 0]} scale={[0.08, 0.08, 0.08]}>
          <sphereGeometry args={[0.3, 8, 6]} />
          <meshBasicMaterial color="#f0c77e" />
        </mesh>
      )}
      {bench && (
        <mesh position={[0, 0.7, 0.58]} castShadow>
          <boxGeometry args={[1.55, 0.11, 0.1]} />
          <meshStandardMaterial color="#8b644a" />
        </mesh>
      )}
    </group>
  );
}

function SeatGroup({ map, occupiedSeatIds }: { map: MapId; occupiedSeatIds: string[] }) {
  return (
    <group>
      {STUDY_SEATS.filter((seat) => seat.map === map).map((seat) => (
        <TableAndChair key={seat.id} seat={seat} occupied={occupiedSeatIds.includes(seat.id)} />
      ))}
      {map === "rooftop" ? (
        <>
          {[-9.5, 9.5].map((x, index) => (
            <Planter key={x} position={[x, 0, index ? 1 : -4]} />
          ))}
          <Planter position={[-9, 0, 8]} />
          <Planter position={[9, 0, -8]} />
          <StringLights night />
        </>
      ) : (
        <PineForest />
      )}
    </group>
  );
}

function Avatar({ player, local = false, showLabel }: { player: WorldPlayer; local?: boolean; showLabel: boolean }) {
  const root = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const step = useRef(0);
  const goal = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    if (!root.current || !torso.current) return;
    goal.set(player.x, 0, player.z);
    root.current.position.lerp(goal, Math.min(1, delta * (local ? 18 : 6)));
    root.current.rotation.y = THREE.MathUtils.damp(
      root.current.rotation.y,
      player.rotation,
      7,
      delta,
    );
    if (player.pose === "walking") {
      step.current += delta * 9;
      torso.current.position.y = 0.72 + Math.abs(Math.sin(step.current)) * 0.1;
      torso.current.rotation.z = Math.sin(step.current) * 0.045;
    } else {
      torso.current.position.y = THREE.MathUtils.damp(
        torso.current.position.y,
        player.pose === "studying" ? 0.52 : 0.72,
        7,
        delta,
      );
      torso.current.rotation.z = THREE.MathUtils.damp(torso.current.rotation.z, 0, 7, delta);
    }
    if (player.pose === "studying") {
      torso.current.rotation.x = THREE.MathUtils.damp(torso.current.rotation.x, 0.12, 5, delta);
    } else {
      torso.current.rotation.x = THREE.MathUtils.damp(torso.current.rotation.x, 0, 5, delta);
    }
    void state;
  });

  return (
    <group ref={root} position={[player.x, 0, player.z]}>
      <mesh position={[0, 0.09, 0]} scale={[0.34, 0.08, 0.27]}>
        <sphereGeometry args={[1, 10, 7]} />
        <meshStandardMaterial color="#18222a" transparent opacity={0.18} />
      </mesh>
      {player.pose === "studying" && (
        <mesh position={[0, 0.26, 0.22]}>
          <cylinderGeometry args={[0.34, 0.38, 0.12, 7]} />
          <meshStandardMaterial color="#8f6e54" />
        </mesh>
      )}
      <group ref={torso} position={[0, 0.72, 0]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <capsuleGeometry args={[0.32, 0.44, 4, 7]} />
          <meshStandardMaterial color={player.shirt} roughness={0.68} flatShading />
        </mesh>
        <mesh position={[0, 0.84, 0]} castShadow>
          <sphereGeometry args={[0.36, 12, 10]} />
          <meshStandardMaterial color="#efc7a6" roughness={0.83} flatShading />
        </mesh>
        <mesh position={[0, 1.03, 0.015]} scale={[1.04, 0.52, 1.03]} castShadow>
          <sphereGeometry args={[0.35, 10, 7]} />
          <meshStandardMaterial color={player.hair} roughness={0.9} flatShading />
        </mesh>
        <mesh position={[0, 0.85, -0.31]}>
          <sphereGeometry args={[0.035, 7, 5]} />
          <meshBasicMaterial color="#343238" />
        </mesh>
        <mesh position={[-0.11, 0.92, -0.31]}>
          <sphereGeometry args={[0.035, 7, 5]} />
          <meshBasicMaterial color="#343238" />
        </mesh>
        <mesh position={[0.11, 0.92, -0.31]}>
          <sphereGeometry args={[0.035, 7, 5]} />
          <meshBasicMaterial color="#343238" />
        </mesh>
        {player.headphones && (
          <group>
            <mesh position={[0, 0.99, -0.04]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.37, 0.045, 6, 12, Math.PI]} />
              <meshStandardMaterial color="#333647" metalness={0.35} />
            </mesh>
            {[-0.32, 0.32].map((x) => (
              <mesh key={x} position={[x, 0.82, -0.02]}>
                <sphereGeometry args={[0.09, 8, 6]} />
                <meshStandardMaterial color="#4d5364" />
              </mesh>
            ))}
          </group>
        )}
        {player.pose !== "studying" && (
          <>
            <mesh position={[-0.13, -0.24, 0]} rotation={[0.08, 0, -0.06]} castShadow>
              <capsuleGeometry args={[0.105, 0.32, 3, 6]} />
              <meshStandardMaterial color="#f1c7a5" />
            </mesh>
            <mesh position={[0.13, -0.24, 0]} rotation={[-0.08, 0, 0.06]} castShadow>
              <capsuleGeometry args={[0.105, 0.32, 3, 6]} />
              <meshStandardMaterial color="#f1c7a5" />
            </mesh>
          </>
        )}
        {player.pose === "studying" && (
          <>
            {[-0.15, 0.15].map((x) => (
              <mesh key={x} position={[x, -0.32, -0.25]} rotation={[-1.06, 0, x < 0 ? -0.16 : 0.16]}>
                <capsuleGeometry args={[0.11, 0.33, 3, 6]} />
                <meshStandardMaterial color="#efc7a6" />
              </mesh>
            ))}
            <mesh position={[0, 0.06, -0.46]} rotation={[-0.2, 0, 0]}>
              <boxGeometry args={[0.32, 0.22, 0.025]} />
              <meshStandardMaterial color="#ece4cb" />
            </mesh>
          </>
        )}
        <mesh position={[0, 1.42, 0]}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <meshBasicMaterial color={player.pose === "studying" ? "#b9d4b8" : "#f2cd88"} />
        </mesh>
        {showLabel && (
          <Html position={[0, 1.85, 0]} center distanceFactor={13} style={{ pointerEvents: "none" }}>
            <div className={`avatar-label ${local ? "avatar-label--local" : ""}`}>
              {player.emoji && <span>{player.emoji}</span>}
              <strong>{player.name}</strong>
              {player.pose === "studying" && <small>{player.timerLabel || "đang học"}</small>}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

function FollowCamera({ target, cinematic }: { target: [number, number, number]; cinematic: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const smoothTarget = useRef(new THREE.Vector3(...target));
  const previousMode = useRef(cinematic);
  const transition = useRef(0);
  const initialized = useRef(false);

  useFrame((_, delta) => {
    if (!initialized.current) {
      camera.position.set(target[0] + 7, target[1] + 2.4, target[2] + 8.8);
      controls.current?.target.set(...target);
      initialized.current = true;
    }
    const previousPosition = smoothTarget.current.clone();
    smoothTarget.current.lerp(new THREE.Vector3(...target), Math.min(1, delta * 2.3));
    const targetDelta = smoothTarget.current.clone().sub(previousPosition);
    camera.position.add(targetDelta);
    if (controls.current) controls.current.target.add(targetDelta);
    if (cinematic !== previousMode.current) {
      previousMode.current = cinematic;
      transition.current = 1.15;
    }
    if (transition.current > 0) {
      const desired = new THREE.Vector3(target[0] + 0.5, target[1] + 1.5, target[2] + 9.3);
      const walkingPosition = new THREE.Vector3(target[0] + 7, target[1] + 2.4, target[2] + 8.8);
      camera.position.lerp(cinematic ? desired : walkingPosition, Math.min(1, delta * 1.6));
      transition.current = Math.max(0, transition.current - delta);
    }
    controls.current?.update();
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableZoom={false}
      enableDamping
      dampingFactor={0.08}
      minPolarAngle={Math.PI * 0.2}
      maxPolarAngle={Math.PI * 0.47}
      rotateSpeed={0.42}
    />
  );
}

function Rain() {
  const drops = useRef<THREE.InstancedMesh>(null);
  const count = 280;
  const matrix = useMemo(() => new THREE.Object3D(), []);
  const positions = useMemo(
    () =>
      Array.from({ length: count }, (_, index) => ({
        x: Math.sin(index * 31.7) * 12,
        y: (index * 13.17) % 12,
        z: Math.cos(index * 17.3) * 12,
      })),
    [],
  );

  useFrame((_, delta) => {
    if (!drops.current) return;
    positions.forEach((point, index) => {
      point.y -= delta * (9 + (index % 7));
      if (point.y < 0) point.y = 12;
      matrix.position.set(point.x, point.y, point.z);
      matrix.scale.set(0.018, 0.18, 0.018);
      matrix.updateMatrix();
      drops.current?.setMatrixAt(index, matrix.matrix);
    });
    drops.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={drops} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.016, 0.016, 1, 4]} />
      <meshBasicMaterial color="#b9cfde" transparent opacity={0.55} />
    </instancedMesh>
  );
}

function Fireflies({ count = 24 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    if (!ref.current) return;
    for (let index = 0; index < count; index += 1) {
      const angle = index * 2.399 + state.clock.elapsedTime * (0.12 + (index % 5) * 0.02);
      matrix.position.set(
        Math.sin(angle) * (4 + (index % 4) * 0.7),
        0.8 + Math.sin(angle * 2.4) * 0.55 + (index % 3) * 0.28,
        Math.cos(angle) * (3 + (index % 5) * 0.5),
      );
      const scale = 0.035 + (Math.sin(state.clock.elapsedTime * 2 + index) + 1) * 0.018;
      matrix.scale.setScalar(scale);
      matrix.updateMatrix();
      ref.current.setMatrixAt(index, matrix.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 5]} />
      <meshBasicMaterial color="#fff4a8" />
    </instancedMesh>
  );
}

function Stars() {
  const points = useMemo(
    () =>
      Array.from({ length: 150 }, (_, index) => [
        Math.sin(index * 48.21) * 32,
        7 + ((index * 7.37) % 18),
        -14 - ((index * 11.31) % 38),
      ] as [number, number, number]),
    [],
  );
  return (
    <group>
      {points.map((position, index) => (
        <mesh key={index} position={position}>
          <sphereGeometry args={[index % 13 === 0 ? 0.08 : 0.045, 5, 4]} />
          <meshBasicMaterial color="#fff0cb" />
        </mesh>
      ))}
    </group>
  );
}

function WorldContents({ map, weather, players, me, occupiedSeatIds, onWalkTo, showLabels }: SceneProps) {
  const tone = palette[weather];
  const cinematicTarget: [number, number, number] = [me.x, 4.2, me.z - 1.4];
  const localIsSeated = me.pose === "studying";
  return (
    <>
      <color attach="background" args={[tone.sky]} />
      <fog attach="fog" args={[tone.fog, 22, 68]} />
      <ambientLight intensity={tone.ambient} color={weather === "sunset" ? "#ffe4c5" : "#bfcee7"} />
      <directionalLight
        position={[-7, 14, 4]}
        intensity={weather === "sunset" ? 2.2 : 1}
        color={tone.sun}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <Ground map={map} onWalkTo={onWalkTo} />
      {map === "rooftop" ? (
        <>
          <City night={weather !== "sunset"} />
          {weather === "starlight" && <Stars />}
          <GlassRailings />
          <SeatGroup map={map} occupiedSeatIds={occupiedSeatIds} />
        </>
      ) : (
        <>
          <SeatGroup map={map} occupiedSeatIds={occupiedSeatIds} />
          {weather === "starlight" && <Stars />}
          {weather !== "sunset" && <Fireflies />}
        </>
      )}
      {weather === "rain" && <Rain />}
      {[...players, me].map((player) => (
        <Avatar key={player.id} player={player} local={player.id === me.id} showLabel={showLabels} />
      ))}
      <FollowCamera target={cinematicTarget} cinematic={localIsSeated} />
    </>
  );
}

export default function StudyWorld(props: SceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [7, 8, 9], fov: 43, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
    >
      <WorldContents {...props} />
    </Canvas>
  );
}

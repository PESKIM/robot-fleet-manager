import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Text, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { RobotData, ChargingStation, KPIData, ConveyorParcel } from "../types/robot";

const ZONE_CONFIG: Record<string, { color: string; pos: [number, number, number] }> = {
  "서울": { color: "#4A90D9", pos: [-5.5, -3.5, 0] },
  "경기": { color: "#27AE60", pos: [-3.5, -3.5, 0] },
  "인천": { color: "#2980B9", pos: [-1.5, -3.5, 0] },
  "부산": { color: "#E67E22", pos: [0.5, -3.5, 0] },
  "대구": { color: "#C0392B", pos: [2.5, -3.5, 0] },
  "광주": { color: "#16A085", pos: [4.5, -3.5, 0] },
  "대전": { color: "#8E44AD", pos: [-2.5, -5.0, 0] },
  "기타": { color: "#7F8C8D", pos: [1.5, -5.0, 0] },
};

const TASK_COLORS: Record<string, string> = {
  IDLE: "#5C8AFF",
  PICKING: "#FFD600",
  MOVING: "#4CAF50",
  DROPPING: "#FF5252",
  RETURNING: "#AB47BC",
  CHARGING: "#00BCD4",
  WAITING_CHARGE: "#795548",
};

const ROBOT_COLORS = ["#3A7BD5", "#E67E22", "#27AE60", "#C0392B", "#16A085", "#8E44AD"];
const CONVEYOR_Y = 3.5;

// ── 창고 바닥 ──
function WarehouseFloor() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[16, 12]} />
        <meshStandardMaterial color="#2a2d35" />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => i - 8).map((x) => (
        <mesh key={`v${x}`} position={[x, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.01, 12]} />
          <meshBasicMaterial color="#3a3d45" />
        </mesh>
      ))}
      {Array.from({ length: 13 }, (_, i) => i - 6).map((z) => (
        <mesh key={`h${z}`} position={[0, 0, z]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
          <planeGeometry args={[0.01, 16]} />
          <meshBasicMaterial color="#3a3d45" />
        </mesh>
      ))}
      {[
        { pos: [0, 0.3, -6] as [number,number,number], size: [16, 0.6, 0.05] as [number,number,number] },
        { pos: [0, 0.3, 6] as [number,number,number], size: [16, 0.6, 0.05] as [number,number,number] },
        { pos: [-8, 0.3, 0] as [number,number,number], size: [0.05, 0.6, 12] as [number,number,number] },
        { pos: [8, 0.3, 0] as [number,number,number], size: [0.05, 0.6, 12] as [number,number,number] },
      ].map((w, i) => (
        <mesh key={`wall${i}`} position={w.pos}>
          <boxGeometry args={w.size} />
          <meshStandardMaterial color="#444" transparent opacity={0.25} />
        </mesh>
      ))}
      {/* 이동 레인 표시 (y=0 라인) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <planeGeometry args={[14, 0.08]} />
        <meshBasicMaterial color="#FFD600" transparent opacity={0.15} />
      </mesh>
    </group>
  );
}

// ── 컨베이어 위 택배 박스 ──
const DEST_BOX_COLORS: Record<string, string> = {
  "서울": "#4A90D9", "경기": "#27AE60", "인천": "#2980B9", "부산": "#E67E22",
  "대구": "#C0392B", "광주": "#16A085", "대전": "#8E44AD", "기타": "#7F8C8D",
};

function ConveyorParcelBox({ parcel }: { parcel: ConveyorParcel }) {
  const scale = parcel.size_category === "소형" ? 0.7 : parcel.size_category === "대형" ? 1.3 : 1.0;
  const assigned = parcel.assigned_robot !== null;
  const destColor = DEST_BOX_COLORS[parcel.destination] || "#888";

  return (
    <group position={[parcel.position[0], parcel.position[2], 0]}>
      {/* 박스 본체 */}
      <mesh scale={[scale, scale, scale]}>
        <boxGeometry args={[0.3, 0.24, 0.26]} />
        <meshStandardMaterial
          color={assigned ? "#E8C840" : "#C8A245"}
          emissive={assigned ? "#FFD700" : "#000"}
          emissiveIntensity={assigned ? 0.3 : 0}
        />
      </mesh>
      {/* 테이프 */}
      <mesh scale={[scale, scale, scale]}>
        <boxGeometry args={[0.32, 0.03, 0.28]} />
        <meshStandardMaterial color="#8B6914" />
      </mesh>
      {/* 목적지 색상 띠 */}
      <mesh position={[0, 0.12 * scale, 0]} scale={[scale, 1, scale]}>
        <boxGeometry args={[0.3, 0.03, 0.26]} />
        <meshStandardMaterial color={destColor} />
      </mesh>
      {/* 목적지 라벨 */}
      <Text position={[0, 0.22, 0.14]} fontSize={0.06} color={destColor} anchorX="center" outlineWidth={0.003} outlineColor="#000">
        {parcel.destination}
      </Text>
      {/* 무게 라벨 */}
      <Text position={[0, 0.22, -0.14]} fontSize={0.04} color="#aaa" anchorX="center">
        {parcel.weight}kg
      </Text>
    </group>
  );
}

// ── 컨베이어 벨트 ──
function ConveyorBelt({ parcels = [] }: { parcels?: ConveyorParcel[] }) {
  return (
    <group position={[0, 0.2, CONVEYOR_Y]}>
      <mesh><boxGeometry args={[10, 0.15, 0.8]} /><meshStandardMaterial color="#555" metalness={0.6} roughness={0.4} /></mesh>
      {Array.from({ length: 20 }, (_, i) => (
        <mesh key={i} position={[-4.5 + i * 0.5, 0.08, 0]}><boxGeometry args={[0.08, 0.01, 0.78]} /><meshStandardMaterial color="#444" /></mesh>
      ))}
      {[-4, -2, 0, 2, 4].map((x, i) => (
        <mesh key={`l${i}`} position={[x, -0.15, 0]}><boxGeometry args={[0.1, 0.25, 0.1]} /><meshStandardMaterial color="#666" metalness={0.5} /></mesh>
      ))}
      {/* 스캔 아치 */}
      <group position={[0, 0, -0.5]}>
        <mesh position={[-0.4, 0.3, 0]}><boxGeometry args={[0.08, 0.6, 0.08]} /><meshStandardMaterial color="#333" /></mesh>
        <mesh position={[0.4, 0.3, 0]}><boxGeometry args={[0.08, 0.6, 0.08]} /><meshStandardMaterial color="#333" /></mesh>
        <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.88, 0.08, 0.08]} /><meshStandardMaterial color="#333" /></mesh>
        <mesh position={[0, 0.55, 0]}><sphereGeometry args={[0.03, 8, 8]} /><meshStandardMaterial color="#00BCD4" emissive="#00BCD4" emissiveIntensity={2} /></mesh>
      </group>
      {/* 컨베이어 위 택배 박스들 */}
      {parcels.map((p) => (
        <ConveyorParcelBox key={p.id} parcel={p} />
      ))}
      <Text position={[0, 0.45, 0]} fontSize={0.2} color="#FFD600" anchorX="center" outlineWidth={0.008} outlineColor="#000">입고 컨베이어</Text>
      <Text position={[2, 0.2, -0.6]} fontSize={0.1} color="#888" anchorX="center">바코드 스캔</Text>
      {parcels.length > 0 && (
        <Text position={[-4, 0.2, -0.6]} fontSize={0.08} color="#FFD600" anchorX="center">{parcels.length}건 대기</Text>
      )}
    </group>
  );
}

// ── 충전소 ──
function ChargingStationModel({ position, occupied, index }: { position: [number, number, number]; occupied: boolean; index: number }) {
  const color = occupied ? "#F44336" : "#4CAF50";
  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}><planeGeometry args={[1.2, 1.0]} /><meshStandardMaterial color={color} transparent opacity={0.15} /></mesh>
      <RoundedBox args={[0.6, 0.08, 0.6]} radius={0.02} position={[0, 0.04, 0]}><meshStandardMaterial color="#444" metalness={0.5} /></RoundedBox>
      {/* 충전 폴 */}
      <mesh position={[0, 0.35, -0.25]}><boxGeometry args={[0.08, 0.6, 0.08]} /><meshStandardMaterial color="#555" /></mesh>
      <mesh position={[0, 0.65, -0.25]}><boxGeometry args={[0.3, 0.2, 0.06]} /><meshStandardMaterial color="#333" /></mesh>
      {/* LED */}
      <mesh position={[0, 0.75, -0.25]}><sphereGeometry args={[0.04, 8, 8]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} /></mesh>
      <Text position={[0, 0.9, -0.25]} fontSize={0.1} color={color} anchorX="center" outlineWidth={0.005} outlineColor="#000">충전소 {index + 1}</Text>
      <Text position={[0, 0.1, 0.35]} fontSize={0.07} color="#666" anchorX="center">{occupied ? "사용 중" : "대기"}</Text>
    </group>
  );
}

// ── 분류 구역 ──
function SortingZone({ name, color, position, count }: { name: string; color: string; position: [number, number, number]; count: number }) {
  const boxes = useMemo(() => {
    const b = [];
    for (let i = 0; i < Math.min(count, 8); i++) {
      const row = i % 4, layer = Math.floor(i / 4);
      b.push(<mesh key={i} position={[(row - 1.5) * 0.25, 0.5 + layer * 0.22, 0]}><boxGeometry args={[0.2, 0.18, 0.2]} /><meshStandardMaterial color="#8B6914" /></mesh>);
    }
    return b;
  }, [count]);

  return (
    <group position={[position[0], 0, position[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}><planeGeometry args={[1.4, 1.0]} /><meshStandardMaterial color={color} transparent opacity={0.15} /></mesh>
      <RoundedBox args={[1.4, 0.45, 1.0]} radius={0.04} position={[0, 0.22, 0]}><meshStandardMaterial color={color} transparent opacity={0.12} wireframe /></RoundedBox>
      <Text position={[0, 0.85, 0]} fontSize={0.18} color={color} anchorX="center" fontWeight="bold" outlineWidth={0.007} outlineColor="#000">{name}</Text>
      <Text position={[0, 0.68, 0]} fontSize={0.1} color="#aaa" anchorX="center">{count}건</Text>
      {boxes}
    </group>
  );
}

// ── AGV 분류 로봇 ──
function SortingRobot({ robot, selected, onClick, colorIndex }: { robot: RobotData; selected: boolean; onClick: () => void; colorIndex: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Group>(null);
  const prevPos = useRef(new THREE.Vector3());
  const smoothAngle = useRef(0);

  const bodyColor = ROBOT_COLORS[colorIndex % ROBOT_COLORS.length];
  const taskState = robot.sensor_data.task_state || "IDLE";
  const ledColor = TASK_COLORS[taskState] || "#5C8AFF";
  const carrying = robot.sensor_data.carrying_parcel;
  const battery = robot.sensor_data.battery_level ?? 100;
  const isCharging = robot.sensor_data.battery_charging;
  const obstacle = robot.sensor_data.obstacle_detected;
  const sizeCat = robot.sensor_data.parcel_size_category || "중형";

  const boxScale = sizeCat === "소형" ? 0.7 : sizeCat === "대형" ? 1.3 : 1.0;

  useFrame(() => {
    if (!groupRef.current) return;
    const target = new THREE.Vector3(robot.position[0], 0, robot.position[1]);
    groupRef.current.position.lerp(target, 0.12);
    const diff = target.clone().sub(prevPos.current);
    if (diff.length() > 0.003) {
      const a = Math.atan2(diff.x, diff.z);
      smoothAngle.current += (a - smoothAngle.current) * 0.08;
      groupRef.current.rotation.y = smoothAngle.current;
    }
    prevPos.current.copy(groupRef.current.position);
    if (wheelRef.current && diff.length() > 0.002) {
      wheelRef.current.children.forEach((w) => { (w as THREE.Mesh).rotation.x += 0.12; });
    }
  });

  const batColor = battery > 50 ? "#4CAF50" : battery > 20 ? "#FFC107" : "#F44336";

  return (
    <group ref={groupRef} onClick={onClick}>
      {selected && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}><ringGeometry args={[0.4, 0.45, 32]} /><meshBasicMaterial color="#FFD700" transparent opacity={0.7} /></mesh>}
      {obstacle && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><ringGeometry args={[0.5, 0.55, 32]} /><meshBasicMaterial color="#FF5252" transparent opacity={0.4} /></mesh>}

      {/* 본체 */}
      <RoundedBox args={[0.5, 0.22, 0.4]} radius={0.04} position={[0, 0.22, 0]}><meshStandardMaterial color={bodyColor} metalness={0.5} roughness={0.3} /></RoundedBox>
      <mesh position={[0, 0.34, 0]}><boxGeometry args={[0.46, 0.02, 0.36]} /><meshStandardMaterial color="#555" metalness={0.4} /></mesh>

      {/* LED */}
      <mesh position={[0, 0.38, 0.15]}><sphereGeometry args={[0.03, 12, 12]} /><meshStandardMaterial color={ledColor} emissive={ledColor} emissiveIntensity={1.5} /></mesh>

      {/* 바퀴 */}
      <group ref={wheelRef}>
        {[[-0.22,0.06,0.18],[0.22,0.06,0.18],[-0.22,0.06,-0.18],[0.22,0.06,-0.18]].map((p,i) => (
          <mesh key={i} position={p as [number,number,number]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.06,0.06,0.04,12]} /><meshStandardMaterial color="#222" /></mesh>
        ))}
      </group>

      {/* 택배 */}
      {carrying && (
        <group position={[0, 0.5, 0]} scale={[boxScale, boxScale, boxScale]}>
          <mesh><boxGeometry args={[0.28, 0.22, 0.22]} /><meshStandardMaterial color="#C8A245" /></mesh>
          <mesh position={[0, 0, 0]}><boxGeometry args={[0.3, 0.03, 0.24]} /><meshStandardMaterial color="#8B6914" /></mesh>
          {robot.sensor_data.parcel_destination && <Text position={[0, 0.14, 0.12]} fontSize={0.05} color="#333" anchorX="center">{robot.sensor_data.parcel_destination}</Text>}
        </group>
      )}

      {/* 배터리 바 */}
      <group position={[0, 0.95, 0]}>
        <mesh position={[0, 0, 0]}><boxGeometry args={[0.3, 0.04, 0.01]} /><meshBasicMaterial color="#333" /></mesh>
        <mesh position={[(battery / 100 - 1) * 0.15, 0, 0.005]}><boxGeometry args={[0.3 * battery / 100, 0.035, 0.01]} /><meshBasicMaterial color={batColor} /></mesh>
        {isCharging && <Text position={[0.2, 0, 0]} fontSize={0.06} color="#00BCD4" anchorX="center">⚡</Text>}
      </group>

      {/* 이름 */}
      <Text position={[0, 1.1, 0]} fontSize={0.09} color="white" anchorX="center" outlineWidth={0.005} outlineColor="#000">{robot.name}</Text>
      <Text position={[0, 1.0, 0]} fontSize={0.06} color={ledColor} anchorX="center" outlineWidth={0.003} outlineColor="#000">
        {taskState === "IDLE" ? "대기" : taskState === "PICKING" ? "픽업" : taskState === "MOVING" ? "운반" : taskState === "DROPPING" ? "투하" : taskState === "RETURNING" ? "복귀" : taskState === "CHARGING" ? "충전" : taskState === "WAITING_CHARGE" ? "충전대기" : taskState}
      </Text>
    </group>
  );
}

// ── 씬 ──
function Scene({ robots, selectedId, onSelect, zoneCounts, chargingStations, conveyorParcels }: {
  robots: RobotData[]; selectedId: string | null; onSelect: (id: string) => void;
  zoneCounts: Record<string, number>; chargingStations: ChargingStation[]; conveyorParcels: ConveyorParcel[];
}) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[8, 14, 6]} intensity={1.0} castShadow />
      <pointLight position={[-6, 7, -4]} intensity={0.3} color="#6C63FF" />
      <pointLight position={[6, 7, 6]} intensity={0.3} color="#3DD6F5" />

      <WarehouseFloor />
      <ConveyorBelt parcels={conveyorParcels} />

      {chargingStations.map((st, i) => (
        <ChargingStationModel key={i} position={st.position} occupied={st.occupied_by !== null} index={i} />
      ))}

      {Object.entries(ZONE_CONFIG).map(([name, cfg]) => (
        <SortingZone key={name} name={name} color={cfg.color} position={cfg.pos} count={zoneCounts[name] || 0} />
      ))}

      {robots.map((robot, i) => (
        <SortingRobot key={robot.id} robot={robot} selected={robot.id === selectedId} onClick={() => onSelect(robot.id)} colorIndex={i} />
      ))}

      <OrbitControls enablePan enableZoom enableRotate target={[0, 0, 0]} maxPolarAngle={Math.PI / 2.1} minDistance={3} maxDistance={22} />
    </>
  );
}

// ── 컴포넌트 ──
interface Props {
  robots: RobotData[];
  selectedRobotId: string | null;
  onSelectRobot: (id: string) => void;
  zoneCounts?: Record<string, number>;
  chargingStations?: ChargingStation[];
  conveyorParcels?: ConveyorParcel[];
  kpis?: KPIData;
}

export default function RobotViewer3D({ robots, selectedRobotId, onSelectRobot, zoneCounts = {}, chargingStations = [], conveyorParcels = [], kpis }: Props) {
  const totalParcels = Object.values(zoneCounts).reduce((a, b) => a + b, 0);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span style={styles.title}>시뮬레이션</span>
        <div style={styles.headerRight}>
          <span style={styles.chip}>{robots.length}대</span>
          <span style={styles.chip}>{totalParcels}건</span>
          {kpis && <span style={styles.chip}>{kpis.throughput_per_hour.toFixed(0)} 건/시</span>}
        </div>
      </div>
      <div style={styles.canvas}>
        <Canvas camera={{ position: [8, 9, 10], fov: 45 }} style={{ background: "#0a0c14" }}>
          <Scene robots={robots} selectedId={selectedRobotId} onSelect={onSelectRobot} zoneCounts={zoneCounts} chargingStations={chargingStations} conveyorParcels={conveyorParcels} />
        </Canvas>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: "flex", flexDirection: "column", background: "rgba(12,14,24,0.85)", backdropFilter: "blur(16px)", borderRadius: 12, overflow: "hidden", height: "100%", border: "1px solid rgba(124,111,255,0.06)" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.04)" },
  headerLeft: { display: "flex", alignItems: "center", gap: 8 },
  headerIcon: { display: "flex", alignItems: "center" },
  title: { margin: 0, color: "#e0e0e0", fontSize: 13, fontWeight: 700 },
  headerRight: { display: "flex", alignItems: "center", gap: 6 },
  title: { fontSize: 13, fontWeight: 700, color: "#e0e5f0" },
  headerRight: { display: "flex", alignItems: "center", gap: 4 },
  chip: { padding: "2px 8px", background: "rgba(255,255,255,0.04)", borderRadius: 10, fontSize: 9, color: "#6a7590", fontWeight: 600, border: "1px solid rgba(255,255,255,0.04)" },
  canvas: { flex: 1, minHeight: 0 },
};

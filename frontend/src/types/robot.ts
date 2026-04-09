export type TaskState =
  | "IDLE"
  | "PICKING"
  | "MOVING"
  | "DROPPING"
  | "RETURNING"
  | "CHARGING"
  | "WAITING_CHARGE";

export interface SensorData {
  joint_angles: number[];
  joint_velocities: number[];
  forces: number[];
  torques: number[];
  // 택배 분류
  carrying_parcel: boolean;
  parcel_destination: string;
  parcel_id: string;
  task_state: TaskState;
  parcels_sorted: number;
  target_position: number[];
  // 배터리
  battery_level: number;
  battery_charging: boolean;
  charging_station_id: number;
  // 속도/운동
  current_speed: number;
  total_distance: number;
  // 택배 상세
  parcel_weight: number;
  parcel_size_category: string;
  // 통계
  errors_count: number;
  uptime_seconds: number;
  // 안전
  obstacle_detected: boolean;
}

export interface RobotData {
  id: string;
  name: string;
  model_path: string;
  protocol: string;
  status: "IDLE" | "RUNNING" | "CHARGING" | "ERROR" | "DISCONNECTED";
  position: [number, number, number];
  orientation: [number, number, number, number];
  sensor_data: SensorData;
  last_update: number;
}

export interface ConveyorParcel {
  id: string;
  destination: string;
  weight: number;
  size_category: string;
  position: [number, number, number];
  assigned_robot: string | null;
}

export interface ChargingStation {
  position: [number, number, number];
  occupied_by: string | null;
}

export interface KPIData {
  throughput_per_hour: number;
  accuracy_rate: number;
  fleet_battery_avg: number;
  uptime_percent: number;
  total_errors: number;
  total_distance: number;
}

export interface SimulationState {
  timestamp: number;
  step: number;
  sim_time: number;
  paused?: boolean;
  robots: RobotData[];
  zone_counts?: Record<string, number>;
  total_parcels?: number;
  kpis?: KPIData;
  charging_stations?: ChargingStation[];
  conveyor_parcels?: ConveyorParcel[];
}

export interface FleetStatus {
  total: number;
  running: number;
  idle: number;
  error: number;
  disconnected: number;
}

export interface LogEntry {
  timestamp: number;
  level: "INFO" | "WARN" | "ERROR";
  event_type: string;
  robot_id: string | null;
  message: string;
  data: Record<string, unknown>;
}

export interface CommandRequest {
  command_type: string;
  params: Record<string, unknown>;
}

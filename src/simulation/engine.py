from __future__ import annotations

import logging
import math
import random
import threading
import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np

try:
    import mujoco
except ImportError:
    mujoco = None  # type: ignore[assignment]

from src.config import SimulationConfig, WarehouseConfig
from src.fleet.robot import Robot, RobotCommand, RobotStatus, SensorData
from src.monitoring.logger import event_logger

logger = logging.getLogger(__name__)


@dataclass
class ConveyorParcel:
    id: str
    destination: str
    weight: float
    size_category: str
    position: list[float]  # [x, y, z] 컨베이어 위 위치
    assigned_robot: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "destination": self.destination,
            "weight": self.weight,
            "size_category": self.size_category,
            "position": self.position,
            "assigned_robot": self.assigned_robot,
        }


class SimulationEngine:
    def __init__(
        self,
        config: SimulationConfig | None = None,
        warehouse: WarehouseConfig | None = None,
    ):
        self.config = config or SimulationConfig()
        self.warehouse = warehouse or WarehouseConfig()
        self._model: Any | None = None
        self._data: Any | None = None
        self._robots: dict[str, Robot] = {}
        self._running = False
        self._sim_thread: threading.Thread | None = None
        self._step_count = 0
        self._callbacks: list[Any] = []
        self._lock = threading.Lock()
        # 택배 분류
        self._next_parcel_time = 3.0
        self._parcel_counter = 0
        self._paused = False  # 택배 할당 일시정지
        self._zone_counts: dict[str, int] = {z: 0 for z in self.warehouse.zones}
        self._robot_home: dict[str, np.ndarray] = {}
        # 충전소
        self._charging_stations: list[dict[str, Any]] = [
            {"position": np.array(pos, dtype=float), "occupied_by": None}
            for pos in self.warehouse.charging_stations.positions
        ]
        # 컨베이어 택배 큐
        self._conveyor_queue: list[ConveyorParcel] = []
        self._conveyor_slot = 0  # 다음 배치 슬롯
        # 웨이포인트
        self._waypoints: dict[str, list[np.ndarray]] = {}
        # KPI
        self._total_errors = 0
        self._kpi_start_time = 0.0
        self._throughput_history: list[tuple[float, int]] = []

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def step_count(self) -> int:
        return self._step_count

    def load_scene(self, xml_path: str | None = None) -> None:
        if mujoco is None:
            logger.warning("MuJoCo not installed, using mock simulation")
            return
        xml = xml_path or self.config.default_model
        self._model = mujoco.MjModel.from_xml_path(xml)
        self._model.opt.timestep = self.config.timestep
        self._data = mujoco.MjData(self._model)

    def load_scene_from_string(self, xml_string: str) -> None:
        if mujoco is None:
            return
        self._model = mujoco.MjModel.from_xml_string(xml_string)
        self._model.opt.timestep = self.config.timestep
        self._data = mujoco.MjData(self._model)

    def add_robot(self, robot: Robot, home_index: int = 0) -> None:
        self._robots[robot.id] = robot
        robot.status = RobotStatus.IDLE
        homes = self.warehouse.robot_home_positions
        home = homes[home_index % len(homes)]
        self._robot_home[robot.id] = np.array(home, dtype=float)
        robot.position = np.array(home, dtype=float)
        robot.sensor_data = SensorData(battery_level=100.0, task_state="IDLE")

    def remove_robot(self, robot_id: str) -> None:
        if robot_id in self._robots:
            del self._robots[robot_id]
            self._robot_home.pop(robot_id, None)
            self._waypoints.pop(robot_id, None)

    def step(self) -> dict[str, Any]:
        with self._lock:
            self._process_commands()
            if mujoco is not None and self._model is not None and self._data is not None:
                mujoco.mj_step(self._model, self._data)
            else:
                self._warehouse_step()
            self._step_count += 1
        state = self._get_state()
        for cb in self._callbacks:
            cb(state)
        return state

    def start(self, realtime: bool = True) -> None:
        if self._running:
            return
        self._running = True
        self._kpi_start_time = self._step_count * self.config.timestep
        self._sim_thread = threading.Thread(
            target=self._run_loop, args=(realtime,), daemon=True
        )
        self._sim_thread.start()
        for robot in self._robots.values():
            robot.status = RobotStatus.RUNNING

    def stop(self) -> None:
        self._running = False
        if self._sim_thread:
            self._sim_thread.join(timeout=2.0)
            self._sim_thread = None
        for robot in self._robots.values():
            robot.status = RobotStatus.IDLE

    def reset(self) -> None:
        with self._lock:
            self._step_count = 0
            self._parcel_counter = 0
            self._next_parcel_time = 3.0
            self._paused = False
            self._conveyor_queue.clear()
            self._conveyor_slot = 0
            self._zone_counts = {z: 0 for z in self.warehouse.zones}
            self._total_errors = 0
            self._throughput_history.clear()
            self._waypoints.clear()
            for st in self._charging_stations:
                st["occupied_by"] = None
            for robot in self._robots.values():
                home = self._robot_home.get(robot.id, np.zeros(3))
                robot.position = home.copy()
                robot.orientation = np.array([1.0, 0.0, 0.0, 0.0])
                robot.sensor_data = SensorData(battery_level=100.0, task_state="IDLE")
                robot.status = RobotStatus.IDLE

    def on_step(self, callback: Any) -> None:
        self._callbacks.append(callback)

    # ─── 내부 루프 ───

    def _run_loop(self, realtime: bool) -> None:
        dt = self.config.timestep
        while self._running:
            t0 = time.time()
            self.step()
            if realtime:
                elapsed = time.time() - t0
                if dt > elapsed:
                    time.sleep(dt - elapsed)

    def _process_commands(self) -> None:
        for robot in self._robots.values():
            cmd = robot.pop_command()
            while cmd is not None:
                self._execute_command(robot, cmd)
                cmd = robot.pop_command()

    def _execute_command(self, robot: Robot, cmd: RobotCommand) -> None:
        if cmd.command_type == "stop":
            robot.sensor_data.task_state = "IDLE"
            robot.sensor_data.carrying_parcel = False
            robot.sensor_data.parcel_destination = ""
            robot.sensor_data.parcel_id = ""
            robot.sensor_data.parcel_weight = 0.0
            robot.sensor_data.parcel_size_category = ""
            self._waypoints.pop(robot.id, None)
            # 충전소 해제
            if robot.sensor_data.charging_station_id >= 0:
                sid = robot.sensor_data.charging_station_id
                if sid < len(self._charging_stations):
                    self._charging_stations[sid]["occupied_by"] = None
                robot.sensor_data.charging_station_id = -1
                robot.sensor_data.battery_charging = False
            self._paused = True  # 전체 정지 시 택배 할당 일시정지
        elif cmd.command_type == "reset":
            home = self._robot_home.get(robot.id, np.zeros(3))
            robot.position = home.copy()
            robot.sensor_data = SensorData(battery_level=100.0, task_state="IDLE")
            self._waypoints.pop(robot.id, None)
        elif cmd.command_type == "resume":
            self._paused = False  # 택배 할당 재개
        elif cmd.command_type == "charge":
            robot.sensor_data.task_state = "WAITING_CHARGE"
        elif cmd.command_type == "move":
            target = cmd.params.get("target", [0, 0, 0])
            robot.sensor_data.target_position = list(target)
            robot.sensor_data.task_state = "MOVING"

    # ─── 창고 시뮬레이션 ───

    def _warehouse_step(self) -> None:
        sim_time = self._step_count * self.config.timestep
        dt = self.config.timestep

        # 택배 생성 → 컨베이어 큐에 추가 (일시정지 아닐 때만)
        if not self._paused and sim_time >= self._next_parcel_time:
            self._assign_parcel(sim_time)

        # 미배정 택배를 대기 로봇에 배정
        if not self._paused:
            self._dispatch_parcels()

        # 충돌 회피 계산
        self._apply_collision_avoidance()

        # 각 로봇 상태 머신
        for robot in self._robots.values():
            if robot.status not in (RobotStatus.RUNNING, RobotStatus.CHARGING) and self._running:
                robot.status = RobotStatus.RUNNING

            state = robot.sensor_data.task_state
            sd = robot.sensor_data

            # 배터리 업데이트
            self._update_battery(robot, dt)

            # 가동 시간 업데이트
            if state != "CHARGING" and state != "WAITING_CHARGE":
                sd.uptime_seconds += dt

            # 배터리 부족 시 강제 충전 (현재 작업 중이 아닌 경우)
            if (
                sd.battery_level <= self.warehouse.battery.low_threshold
                and state in ("IDLE", "RETURNING")
            ):
                state = "WAITING_CHARGE"
                sd.task_state = "WAITING_CHARGE"
                event_logger.warn("battery_low", f"배터리 부족 ({sd.battery_level:.0f}%) — 충전 대기", robot_id=robot.id)

            if sd.battery_level <= self.warehouse.battery.critical_threshold and state not in (
                "CHARGING", "WAITING_CHARGE"
            ):
                sd.carrying_parcel = False
                sd.parcel_destination = ""
                sd.parcel_id = ""
                state = "WAITING_CHARGE"
                sd.task_state = "WAITING_CHARGE"
                self._waypoints.pop(robot.id, None)
                event_logger.error("battery_critical", f"배터리 위험 ({sd.battery_level:.0f}%) — 작업 중단, 긴급 충전", robot_id=robot.id)

            # 상태 머신
            if state == "IDLE":
                home = self._robot_home.get(robot.id, np.zeros(3))
                self._move_toward(robot, home, dt)

            elif state == "PICKING":
                # 배정된 택배 위치로 이동
                parcel_pos = np.array(sd.target_position) if sd.target_position else np.array([0, self.warehouse.conveyor_y, 0])
                pickup_target = np.array([parcel_pos[0], self.warehouse.conveyor_y, 0.0])
                if self._move_toward(robot, pickup_target, dt):
                    # 컨베이어 큐에서 택배 제거
                    self._conveyor_queue = [
                        p for p in self._conveyor_queue if p.id != sd.parcel_id
                    ]
                    sd.carrying_parcel = True
                    dest = sd.parcel_destination
                    zone_pos = self.warehouse.zones.get(dest, [0, 0, 0])
                    self._compute_waypoints(robot, zone_pos)
                    sd.task_state = "MOVING"
                    state = "MOVING"

            elif state == "MOVING":
                waypoints = self._waypoints.get(robot.id, [])
                if waypoints:
                    target = waypoints[0]
                    if self._move_toward(robot, target, dt, loaded=sd.carrying_parcel):
                        waypoints.pop(0)
                    if not waypoints:
                        sd.task_state = "DROPPING"
                        sd._drop_timer = 0.0  # type: ignore[attr-defined]
                else:
                    sd.task_state = "DROPPING"
                    sd._drop_timer = 0.0  # type: ignore[attr-defined]

            elif state == "DROPPING":
                timer = getattr(sd, "_drop_timer", 0.0)
                timer += dt
                sd._drop_timer = timer  # type: ignore[attr-defined]
                if timer >= 0.5:
                    dest = sd.parcel_destination
                    parcel_id = sd.parcel_id
                    weight = sd.parcel_weight
                    if dest:
                        self._zone_counts[dest] = self._zone_counts.get(dest, 0) + 1
                    sd.parcels_sorted += 1
                    # 오분류 시뮬
                    is_error = random.random() < self.warehouse.induction.error_rate
                    if is_error:
                        sd.errors_count += 1
                        self._total_errors += 1
                        event_logger.error("missort", f"{parcel_id} 오분류 발생 (목적지: {dest})", robot_id=robot.id)
                    else:
                        event_logger.info("delivered", f"{parcel_id} → {dest} 배달 완료 ({weight}kg)", robot_id=robot.id)
                    sd.carrying_parcel = False
                    sd.parcel_id = ""
                    sd.parcel_destination = ""
                    sd.parcel_weight = 0.0
                    sd.parcel_size_category = ""
                    sd.task_state = "RETURNING"

            elif state == "RETURNING":
                home = self._robot_home.get(robot.id, np.zeros(3))
                if self._move_toward(robot, home, dt):
                    sd.task_state = "IDLE"
                    sd.target_position = []

            elif state == "WAITING_CHARGE":
                station = self._find_free_station()
                if station is not None:
                    sid = self._charging_stations.index(station)
                    station["occupied_by"] = robot.id
                    sd.charging_station_id = sid
                    sd.target_position = station["position"].tolist()
                    sd.task_state = "CHARGING"
                    robot.status = RobotStatus.CHARGING
                    event_logger.info("charging_start", f"충전소 {sid+1}번으로 이동 (배터리 {sd.battery_level:.0f}%)", robot_id=robot.id)

            elif state == "CHARGING":
                sid = sd.charging_station_id
                if 0 <= sid < len(self._charging_stations):
                    station_pos = self._charging_stations[sid]["position"]
                    if self._move_toward(robot, station_pos, dt):
                        sd.battery_charging = True
                        if sd.battery_level >= self.warehouse.battery.full_threshold:
                            sd.battery_charging = False
                            sd.task_state = "IDLE"
                            sd.charging_station_id = -1
                            event_logger.info("charging_done", f"충전 완료 (배터리 {sd.battery_level:.0f}%)", robot_id=robot.id)
                            self._charging_stations[sid]["occupied_by"] = None
                            robot.status = RobotStatus.RUNNING

            self._update_orientation(robot)
            robot.last_update = time.time()

        # KPI 업데이트
        total = sum(self._zone_counts.values())
        if int(sim_time) % 10 == 0 and (
            not self._throughput_history
            or self._throughput_history[-1][0] < sim_time - 5
        ):
            self._throughput_history.append((sim_time, total))

    # ─── 이동 ───

    def _move_toward(
        self, robot: Robot, target: np.ndarray, dt: float, loaded: bool = False
    ) -> bool:
        diff = target - robot.position
        dist = float(np.linalg.norm(diff))
        if dist < 0.08:
            robot.position = target.copy()
            robot.sensor_data.current_speed = 0.0
            return True

        # 속도 결정
        wh = self.warehouse
        if robot.sensor_data.obstacle_detected:
            speed = wh.robot_speed_congested
        elif loaded:
            speed = wh.robot_speed_loaded
        else:
            speed = wh.robot_speed

        direction = diff / dist
        step_dist = speed * dt
        if step_dist >= dist:
            robot.position = target.copy()
            robot.sensor_data.current_speed = 0.0
            robot.sensor_data.total_distance += dist
            return True

        robot.position = robot.position + direction * step_dist
        robot.sensor_data.current_speed = speed
        robot.sensor_data.total_distance += step_dist
        return False

    def _update_orientation(self, robot: Robot) -> None:
        tp = robot.sensor_data.target_position
        if not tp:
            return
        target = np.array(tp)
        diff = target - robot.position
        if np.linalg.norm(diff[:2]) < 0.05:
            return
        angle = math.atan2(diff[0], diff[1])
        robot.orientation = np.array([
            math.cos(angle / 2), 0.0, math.sin(angle / 2), 0.0
        ])

    def _compute_waypoints(self, robot: Robot, zone_pos: list[float]) -> None:
        """L자 경로: 현재 → 레인(y=0) → 구역 x → 구역"""
        lane_y = 0.0
        wp1 = np.array([robot.position[0], lane_y, 0.0])
        wp2 = np.array([zone_pos[0], lane_y, 0.0])
        wp3 = np.array(zone_pos, dtype=float)
        self._waypoints[robot.id] = [wp1, wp2, wp3]
        robot.sensor_data.target_position = wp1.tolist()

    # ─── 배터리 ───

    def _update_battery(self, robot: Robot, dt: float) -> None:
        sd = robot.sensor_data
        bat = self.warehouse.battery
        state = sd.task_state
        dt_min = dt / 60.0  # 초→분

        if state == "CHARGING" and sd.battery_charging:
            sd.battery_level = min(100.0, sd.battery_level + bat.charge_rate * dt_min)
        elif state in ("IDLE", "WAITING_CHARGE"):
            sd.battery_level = max(0.0, sd.battery_level - bat.drain_rate_idle * dt_min)
        elif state == "MOVING" and sd.carrying_parcel:
            weight_factor = 1.0 + sd.parcel_weight / 50.0
            sd.battery_level = max(
                0.0, sd.battery_level - bat.drain_rate_loaded * weight_factor * dt_min
            )
        else:
            sd.battery_level = max(0.0, sd.battery_level - bat.drain_rate_moving * dt_min)

    # ─── 충돌 회피 ───

    def _apply_collision_avoidance(self) -> None:
        robots = list(self._robots.values())
        cr = self.warehouse.collision_radius

        for r in robots:
            r.sensor_data.obstacle_detected = False

        for i in range(len(robots)):
            for j in range(i + 1, len(robots)):
                ra, rb = robots[i], robots[j]
                diff = ra.position - rb.position
                dist = float(np.linalg.norm(diff))

                if dist < cr * 2 and dist > 0.01:
                    ra.sensor_data.obstacle_detected = True
                    rb.sensor_data.obstacle_detected = True

                    if dist < cr:
                        push = (diff / dist) * (cr - dist) * 0.3
                        ra.position = ra.position + push
                        rb.position = rb.position - push

    # ─── 충전소 ───

    def _find_free_station(self) -> dict[str, Any] | None:
        for station in self._charging_stations:
            if station["occupied_by"] is None:
                return station
        return None

    # ─── 택배 할당 ───

    def _assign_parcel(self, sim_time: float) -> None:
        """컨베이어 벨트에 택배를 추가한다 (최대 6개까지)."""
        wh = self.warehouse

        if len(self._conveyor_queue) >= 6:
            # 컨베이어가 꽉 찬 경우 다음에 다시 시도
            self._next_parcel_time = sim_time + 0.5
            return

        # 목적지
        destinations = list(wh.zone_weights.keys())
        weights = list(wh.zone_weights.values())
        dest = random.choices(destinations, weights=weights, k=1)[0]

        # 택배 무게/크기
        categories = list(wh.parcels.weight_categories.items())
        cat_names = [c[0] for c in categories]
        cat_probs = [c[1]["probability"] for c in categories]
        size_cat = random.choices(cat_names, weights=cat_probs, k=1)[0]
        cat_info = wh.parcels.weight_categories[size_cat]
        weight = random.uniform(cat_info["min_kg"], cat_info["max_kg"])

        self._parcel_counter += 1
        parcel_id = f"PKG-{self._parcel_counter:04d}"

        # 컨베이어 위 위치 (슬롯 기반 배치)
        slot_x = -3.0 + (self._conveyor_slot % 6) * 1.2
        self._conveyor_slot += 1
        position = [slot_x, wh.conveyor_y, 0.35]

        parcel = ConveyorParcel(
            id=parcel_id,
            destination=dest,
            weight=round(weight, 1),
            size_category=size_cat,
            position=position,
        )
        self._conveyor_queue.append(parcel)

        event_logger.info(
            "parcel_arrived",
            f"{parcel_id} 입고 → {dest}행 ({weight:.1f}kg, {size_cat})",
        )

        interval = random.uniform(wh.parcels.interval_min, wh.parcels.interval_max)
        self._next_parcel_time = sim_time + interval

    def _dispatch_parcels(self) -> None:
        """미배정 택배를 대기 로봇에 배정한다."""
        wh = self.warehouse
        unassigned = [p for p in self._conveyor_queue if p.assigned_robot is None]
        if not unassigned:
            return

        idle_robots = [
            r for r in self._robots.values()
            if r.sensor_data.task_state == "IDLE"
            and r.sensor_data.battery_level > wh.battery.low_threshold
        ]

        for parcel in unassigned:
            if not idle_robots:
                break
            robot = idle_robots.pop(0)
            parcel.assigned_robot = robot.id

            sd = robot.sensor_data
            sd.parcel_destination = parcel.destination
            sd.parcel_id = parcel.id
            sd.parcel_weight = parcel.weight
            sd.parcel_size_category = parcel.size_category
            sd.task_state = "PICKING"
            sd.target_position = list(parcel.position)
            # target y는 컨베이어 y, 하지만 x는 택배 위치의 x
            sd.target_position[2] = 0.0  # z=0 (바닥 레벨)

            event_logger.info(
                "parcel_assigned",
                f"{parcel.id} 배정 → {parcel.destination}행 ({parcel.weight}kg)",
                robot_id=robot.id,
            )

    # ─── KPI ───

    def _calc_kpis(self) -> dict[str, Any]:
        total_sorted = sum(self._zone_counts.values())
        sim_time = self._step_count * self.config.timestep

        # 처리량/시 (최근 60초 기준)
        throughput_per_hour = 0.0
        if len(self._throughput_history) >= 2:
            recent = [
                h for h in self._throughput_history if h[0] > sim_time - 60
            ]
            if len(recent) >= 2:
                dt = recent[-1][0] - recent[0][0]
                dp = recent[-1][1] - recent[0][1]
                if dt > 0:
                    throughput_per_hour = (dp / dt) * 3600

        # 정확도
        accuracy = 1.0 if total_sorted == 0 else 1.0 - self._total_errors / max(total_sorted, 1)

        # 평균 배터리
        batteries = [r.sensor_data.battery_level for r in self._robots.values()]
        avg_battery = sum(batteries) / max(len(batteries), 1)

        # 가동률 (비충전 시간 / 총 시간)
        uptimes = [r.sensor_data.uptime_seconds for r in self._robots.values()]
        total_uptime = sum(uptimes)
        total_possible = sim_time * len(self._robots) if sim_time > 0 else 1.0
        uptime_pct = min(100.0, (total_uptime / max(total_possible, 1.0)) * 100)

        return {
            "throughput_per_hour": round(throughput_per_hour, 0),
            "accuracy_rate": round(accuracy, 4),
            "fleet_battery_avg": round(avg_battery, 1),
            "uptime_percent": round(uptime_pct, 1),
            "total_errors": self._total_errors,
            "total_distance": round(
                sum(r.sensor_data.total_distance for r in self._robots.values()), 1
            ),
        }

    # ─── 상태 출력 ───

    def _get_state(self) -> dict[str, Any]:
        return {
            "timestamp": time.time(),
            "step": self._step_count,
            "sim_time": self._step_count * self.config.timestep,
            "paused": self._paused,
            "robots": [r.to_dict() for r in self._robots.values()],
            "zone_counts": dict(self._zone_counts),
            "total_parcels": sum(self._zone_counts.values()),
            "kpis": self._calc_kpis(),
            "charging_stations": [
                {
                    "position": st["position"].tolist(),
                    "occupied_by": st["occupied_by"],
                }
                for st in self._charging_stations
            ],
            "conveyor_parcels": [p.to_dict() for p in self._conveyor_queue],
        }

import type { RobotData } from "../types/robot";

const TASK_LABELS: Record<string, { label: string; color: string }> = {
  IDLE: { label: "대기 중", color: "#5C8AFF" },
  PICKING: { label: "픽업 중", color: "#FFD600" },
  MOVING: { label: "운반 중", color: "#4CAF50" },
  DROPPING: { label: "투하 중", color: "#FF5252" },
  RETURNING: { label: "복귀 중", color: "#AB47BC" },
  CHARGING: { label: "충전 중", color: "#00BCD4" },
  WAITING_CHARGE: { label: "충전 대기", color: "#795548" },
};

const DEST_COLORS: Record<string, string> = {
  "서울": "#4A90D9", "경기": "#27AE60", "인천": "#2980B9", "부산": "#E67E22",
  "대구": "#C0392B", "광주": "#16A085", "대전": "#8E44AD", "기타": "#7F8C8D",
};

interface RobotCardProps { robot: RobotData; selected: boolean; onClick: () => void; }

export default function RobotCard({ robot, selected, onClick }: RobotCardProps) {
  const sd = robot.sensor_data;
  const taskState = sd.task_state || "IDLE";
  const taskCfg = TASK_LABELS[taskState] || TASK_LABELS.IDLE;
  const battery = sd.battery_level ?? 100;
  const batColor = battery > 50 ? "#4CAF50" : battery > 20 ? "#FFC107" : "#F44336";

  return (
    <div onClick={onClick} style={{
      ...styles.card,
      borderColor: selected ? "rgba(108,99,255,0.5)" : "rgba(255,255,255,0.05)",
      background: selected ? "linear-gradient(135deg, rgba(108,99,255,0.08), rgba(61,214,245,0.05))" : "rgba(255,255,255,0.02)",
    }}>
      {/* 이름 + 상태 */}
      <div style={styles.top}>
        <div style={styles.nameArea}>
          <span style={styles.name}>{robot.name}</span>
          <span style={styles.id}>#{robot.id}</span>
        </div>
        <span style={{ ...styles.taskBadge, background: `${taskCfg.color}20`, color: taskCfg.color }}>
          <span style={{ ...styles.dot, background: taskCfg.color }} />
          {taskCfg.label}
        </span>
      </div>

      {/* 배터리 바 */}
      <div style={styles.batRow}>
        <span style={styles.batLabel}>🔋</span>
        <div style={styles.batBg}>
          <div style={{ ...styles.batFill, width: `${battery}%`, background: batColor }} />
        </div>
        <span style={{ ...styles.batPct, color: batColor }}>{battery.toFixed(0)}%</span>
        {sd.battery_charging && <span style={styles.chargingIcon}>⚡</span>}
      </div>

      {/* 택배 정보 */}
      {sd.carrying_parcel && sd.parcel_destination ? (
        <div style={{ ...styles.parcelInfo, borderLeftColor: DEST_COLORS[sd.parcel_destination] || "#888" }}>
          <div style={styles.parcelRow}>
            <span style={{ fontSize: 16 }}>📦</span>
            <div>
              <span style={styles.parcelId}>{sd.parcel_id}</span>
              <span style={{ ...styles.destBadge, background: DEST_COLORS[sd.parcel_destination] || "#888" }}>{sd.parcel_destination}행</span>
              {sd.parcel_weight > 0 && <span style={styles.weightText}>{sd.parcel_weight.toFixed(1)}kg ({sd.parcel_size_category})</span>}
            </div>
          </div>
          {taskState === "MOVING" && sd.target_position?.length >= 2 && (
            <div style={styles.progressWrap}>
              <div style={styles.progressBg}>
                <div style={{ ...styles.progressFill, width: `${Math.max(0, Math.min(100, 100 - (Math.sqrt(Math.pow(sd.target_position[0] - robot.position[0], 2) + Math.pow(sd.target_position[1] - robot.position[1], 2)) / 8) * 100))}%`, background: taskCfg.color }} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={styles.emptyInfo}>
          {taskState === "CHARGING" ? "배터리 충전 중..." : taskState === "WAITING_CHARGE" ? "충전소 대기 중..." : taskState === "IDLE" ? "택배 배정 대기..." : "이동 중..."}
        </div>
      )}

      {/* 통계 */}
      <div style={styles.statsRow}>
        <div style={styles.stat}><span style={styles.statL}>처리</span><span style={styles.statV}>{sd.parcels_sorted}건</span></div>
        <div style={styles.stat}><span style={styles.statL}>속도</span><span style={styles.statV}>{(sd.current_speed ?? 0).toFixed(1)}m/s</span></div>
        <div style={styles.stat}><span style={styles.statL}>거리</span><span style={styles.statV}>{(sd.total_distance ?? 0).toFixed(0)}m</span></div>
        {(sd.errors_count ?? 0) > 0 && <div style={styles.stat}><span style={styles.statL}>오류</span><span style={{ ...styles.statV, color: "#F44336" }}>{sd.errors_count}건</span></div>}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: { border: "1px solid rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, cursor: "pointer", transition: "all 0.2s", marginBottom: 6 },
  top: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  nameArea: { display: "flex", alignItems: "baseline", gap: 5 },
  name: { color: "#fff", fontWeight: 700, fontSize: 13 },
  id: { color: "#5a6a8a", fontSize: 10 },
  taskBadge: { display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 12, fontSize: 10, fontWeight: 600 },
  dot: { width: 5, height: 5, borderRadius: "50%", display: "inline-block" },
  batRow: { display: "flex", alignItems: "center", gap: 5, marginBottom: 6 },
  batLabel: { fontSize: 11 },
  batBg: { flex: 1, height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden" },
  batFill: { height: "100%", borderRadius: 3, transition: "width 0.3s" },
  batPct: { fontSize: 10, fontWeight: 700, minWidth: 28, textAlign: "right" as const },
  chargingIcon: { fontSize: 12, color: "#00BCD4" },
  parcelInfo: { padding: "6px 8px", background: "rgba(255,255,255,0.03)", borderRadius: 8, borderLeft: "3px solid", marginBottom: 6 },
  parcelRow: { display: "flex", alignItems: "center", gap: 6 },
  parcelId: { color: "#b0b8cc", fontSize: 11, fontFamily: "'Consolas', monospace", marginRight: 6 },
  destBadge: { color: "#fff", padding: "1px 6px", borderRadius: 8, fontSize: 9, fontWeight: 600 },
  weightText: { color: "#7a8aaa", fontSize: 10, marginLeft: 6 },
  progressWrap: { marginTop: 4 },
  progressBg: { height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 2, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 2, transition: "width 0.2s" },
  emptyInfo: { padding: "4px 0", color: "#4a5a7a", fontSize: 10, fontStyle: "italic", marginBottom: 4 },
  statsRow: { display: "flex", gap: 10 },
  stat: { display: "flex", flexDirection: "column" as const },
  statL: { color: "#4a5a7a", fontSize: 9 },
  statV: { color: "#b0b8cc", fontSize: 11, fontWeight: 600, fontFamily: "'Consolas', monospace" },
};

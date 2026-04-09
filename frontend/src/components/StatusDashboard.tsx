import type { RobotData, SimulationState, KPIData } from "../types/robot";
import RobotCard from "./RobotCard";

const ZC: Record<string, string> = {
  "서울": "#4A90D9", "경기": "#27AE60", "인천": "#2980B9", "부산": "#E67E22",
  "대구": "#C0392B", "광주": "#16A085", "대전": "#8E44AD", "기타": "#7F8C8D",
};

interface Props {
  robots: RobotData[]; simState: SimulationState | null;
  selectedRobotId: string | null; onSelectRobot: (id: string) => void;
  connected: boolean; zoneCounts?: Record<string, number>;
  totalParcels?: number; kpis?: KPIData;
}

export default function StatusDashboard({ robots, simState, selectedRobotId, onSelectRobot, connected, zoneCounts = {}, totalParcels = 0, kpis }: Props) {
  const working = robots.filter(r => ["PICKING","MOVING","DROPPING"].includes(r.sensor_data.task_state || "")).length;
  const idle = robots.filter(r => (r.sensor_data.task_state || "IDLE") === "IDLE").length;
  const charging = robots.filter(r => ["CHARGING","WAITING_CHARGE"].includes(r.sensor_data.task_state || "")).length;
  const maxZone = Math.max(1, ...Object.values(zoneCounts));

  return (
    <div style={s.container}>
      {/* 헤더 */}
      <div style={s.header}>
        <span style={s.title}>분류 현황</span>
        <span style={{ ...s.connBadge, color: connected ? "#4CAF50" : "#F44336" }}>
          {connected ? "● LIVE" : "● OFF"}
        </span>
      </div>

      {/* 통합 KPI 바 */}
      <div style={s.kpiBar}>
        {[
          { v: working, l: "분류중", c: "#4CAF50" },
          { v: idle, l: "대기", c: "#5C8AFF" },
          { v: charging, l: "충전", c: "#00BCD4" },
          { v: totalParcels, l: "총처리", c: "#E67E22" },
          { v: kpis ? `${kpis.throughput_per_hour.toFixed(0)}` : "0", l: "건/시", c: "#9B93FF" },
          { v: kpis ? `${(kpis.accuracy_rate * 100).toFixed(1)}%` : "100%", l: "정확도", c: "#FFD600" },
        ].map((k, i) => (
          <div key={i} style={s.kpiItem}>
            <span style={{ ...s.kpiVal, color: k.c }}>{k.v}</span>
            <span style={s.kpiLabel}>{k.l}</span>
          </div>
        ))}
      </div>

      {/* 배터리 미니 차트 (세로 바 한 줄) */}
      <div style={s.batSection}>
        <span style={s.secLabel}>배터리</span>
        <div style={s.batChart}>
          {robots.map(r => {
            const b = r.sensor_data.battery_level ?? 100;
            const c = b > 50 ? "#4CAF50" : b > 20 ? "#FFC107" : "#F44336";
            return (
              <div key={r.id} style={s.batCol}>
                <span style={{ ...s.batPct, color: c }}>{b.toFixed(0)}%</span>
                <div style={s.batTrack}>
                  <div style={{ ...s.batFill, height: `${b}%`, background: c }} />
                </div>
                <span style={s.batName}>{r.name.replace("분류봇-", "")}{r.sensor_data.battery_charging ? "⚡" : ""}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 구역별 현황 (컴팩트) */}
      {totalParcels > 0 && (
        <div style={s.zoneSection}>
          <span style={s.secLabel}>구역별</span>
          <div style={s.zoneGrid}>
            {Object.entries(zoneCounts).map(([z, c]) => (
              <div key={z} style={s.zoneItem}>
                <span style={{ color: ZC[z] || "#888", fontSize: 9, fontWeight: 700 }}>{z}</span>
                <div style={s.zoneBar}><div style={{ height: "100%", width: `${(c/maxZone)*100}%`, background: ZC[z], borderRadius: 2 }} /></div>
                <span style={s.zoneNum}>{c}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 로봇 목록 (최대 공간) */}
      <div style={s.robotHeader}>로봇 목록</div>
      <div style={s.robotList}>
        {robots.map(robot => (
          <RobotCard key={robot.id} robot={robot} selected={robot.id === selectedRobotId} onClick={() => onSelectRobot(robot.id)} />
        ))}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: { display: "flex", flexDirection: "column", height: "100%", background: "rgba(12,14,24,0.85)", backdropFilter: "blur(16px)", borderRadius: 12, border: "1px solid rgba(124,111,255,0.06)", overflow: "hidden" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.04)" },
  title: { fontSize: 13, fontWeight: 700, color: "#e0e5f0" },
  connBadge: { fontSize: 10, fontWeight: 600 },
  kpiBar: { display: "flex", gap: 2, padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.03)" },
  kpiItem: { flex: 1, display: "flex", flexDirection: "column" as const, alignItems: "center", padding: "3px 0", background: "rgba(255,255,255,0.02)", borderRadius: 6 },
  kpiVal: { fontSize: 15, fontWeight: 800, lineHeight: 1 },
  kpiLabel: { fontSize: 8, color: "#4a5570", fontWeight: 500, marginTop: 1 },
  batSection: { display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", borderBottom: "1px solid rgba(255,255,255,0.03)" },
  secLabel: { fontSize: 9, color: "#4a5570", fontWeight: 600, minWidth: 30, flexShrink: 0 },
  batChart: { flex: 1, display: "flex", gap: 6, alignItems: "flex-end" },
  batCol: { flex: 1, display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 2 },
  batTrack: { width: "100%", height: 24, background: "rgba(255,255,255,0.04)", borderRadius: 3, overflow: "hidden", display: "flex", flexDirection: "column" as const, justifyContent: "flex-end" },
  batFill: { width: "100%", borderRadius: 3, transition: "height 0.5s ease" },
  batPct: { fontSize: 8, fontWeight: 700, lineHeight: 1 },
  batName: { fontSize: 8, color: "#5a6580", fontWeight: 600 },
  zoneSection: { display: "flex", alignItems: "flex-start", gap: 8, padding: "5px 10px", borderBottom: "1px solid rgba(255,255,255,0.03)" },
  zoneGrid: { flex: 1, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "3px 6px" },
  zoneItem: { display: "flex", alignItems: "center", gap: 3 },
  zoneBar: { flex: 1, height: 3, background: "rgba(255,255,255,0.04)", borderRadius: 2, overflow: "hidden" },
  zoneNum: { fontSize: 8, color: "#5a6580", fontWeight: 600, minWidth: 14, textAlign: "right" as const },
  robotHeader: { padding: "5px 12px 2px", fontSize: 9, color: "#4a5570", fontWeight: 600 },
  robotList: { flex: 1, overflowY: "auto", padding: "0 6px 6px" },
};

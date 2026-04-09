import { useState } from "react";
import type { RobotData } from "../types/robot";

interface Props {
  robots: RobotData[];
  selectedRobotId: string | null;
  onSelectRobot: (id: string) => void;
  onSendCommand: (robotId: string, commandType: string, params?: Record<string, unknown>) => void;
  onBroadcast: (commandType: string, params?: Record<string, unknown>) => void;
  onSimControl?: (action: "start" | "stop" | "reset" | "reset-stats") => void;
  paused?: boolean;
}

function Tip({ text, children }: { text: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative", flex: 1, display: "flex" }} onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && <div style={{ position: "absolute", bottom: "calc(100% + 4px)", left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.92)", color: "#ccc", padding: "4px 8px", borderRadius: 5, fontSize: 9, whiteSpace: "nowrap", zIndex: 100, border: "1px solid rgba(255,255,255,0.08)", pointerEvents: "none" }}>{text}</div>}
    </div>
  );
}

export default function CommandPanel({ robots, selectedRobotId, onSelectRobot, onSendCommand, onBroadcast, onSimControl, paused }: Props) {
  const sel = robots.find(r => r.id === selectedRobotId);

  return (
    <div style={s.container}>
      <div style={s.header}>
        <span style={s.title}>제어</span>
      </div>

      <div style={s.content}>
        {/* 로봇 선택 */}
        <select value={selectedRobotId || ""} onChange={e => onSelectRobot(e.target.value)} style={s.select}>
          <option value="">로봇 선택</option>
          {robots.map(r => (
            <option key={r.id} value={r.id}>{r.name} 🔋{(r.sensor_data.battery_level??100).toFixed(0)}%</option>
          ))}
        </select>

        {/* 개별 명령 (2x2 그리드) */}
        <div style={s.label}>개별 명령</div>
        <div style={s.grid2x2}>
          <Tip text="현재 작업 즉시 중단">
            <button style={{ ...s.btn, background: sel ? "#E65100" : "#1a1c28", opacity: sel ? 1 : 0.3 }} onClick={() => selectedRobotId && onSendCommand(selectedRobotId, "stop")} disabled={!sel}>⏹ 정지</button>
          </Tip>
          <Tip text="충전소로 보내기">
            <button style={{ ...s.btn, background: sel ? "#00838F" : "#1a1c28", opacity: sel ? 1 : 0.3 }} onClick={() => selectedRobotId && onSendCommand(selectedRobotId, "charge")} disabled={!sel}>⚡ 충전</button>
          </Tip>
          <Tip text="홈 위치로 초기화">
            <button style={{ ...s.btn, background: sel ? "#1565C0" : "#1a1c28", opacity: sel ? 1 : 0.3 }} onClick={() => selectedRobotId && onSendCommand(selectedRobotId, "reset")} disabled={!sel}>🏠 리셋</button>
          </Tip>
        </div>

        {/* 전체 명령 */}
        <div style={s.label}>전체 · 시뮬레이션</div>
        <div style={s.grid2x2}>
          {paused ? (
            <Tip text="정지된 시뮬레이션 재개">
              <button style={{ ...s.btn, background: "#2E7D32" }} onClick={() => onBroadcast("resume")}>▶ 재개</button>
            </Tip>
          ) : (
            <Tip text="모든 로봇 긴급 정지">
              <button style={{ ...s.btn, background: "#B71C1C" }} onClick={() => onBroadcast("stop")}>🚨 긴급정지</button>
            </Tip>
          )}
          <Tip text="전체 로봇 홈 초기화">
            <button style={{ ...s.btn, background: "#283593" }} onClick={() => onBroadcast("reset")}>🔄 전체리셋</button>
          </Tip>
          <Tip text="처리 건수·통계만 초기화">
            <button style={{ ...s.btn, background: "#4A148C" }} onClick={() => onSimControl?.("reset-stats")}>📊 통계리셋</button>
          </Tip>
        </div>

        {paused && (
          <div style={s.pauseAlert}>⚠ 긴급 정지 — "재개" 버튼을 눌러주세요</div>
        )}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: { display: "flex", flexDirection: "column", height: "100%", background: "rgba(12,14,24,0.85)", backdropFilter: "blur(16px)", borderRadius: 12, border: "1px solid rgba(124,111,255,0.06)", overflow: "hidden" },
  header: { padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.04)" },
  title: { fontSize: 13, fontWeight: 700, color: "#e0e5f0" },
  content: { flex: 1, overflowY: "auto", padding: "8px 10px" },
  select: { width: "100%", padding: "6px 8px", background: "rgba(255,255,255,0.04)", color: "#d0d5e0", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 6, fontSize: 11, outline: "none", cursor: "pointer", marginBottom: 8 },
  label: { fontSize: 9, color: "#4a5570", fontWeight: 600, marginBottom: 4 },
  grid2x2: { display: "flex", gap: 4, flexWrap: "wrap" as const, marginBottom: 8 },
  btn: { flex: 1, minWidth: 60, display: "flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "7px 4px", color: "#fff", border: "none", borderRadius: 6, fontSize: 10, cursor: "pointer", fontWeight: 600, transition: "all 0.15s" },
  pauseAlert: { padding: "4px 8px", background: "rgba(183,28,28,0.15)", borderRadius: 5, borderLeft: "2px solid #E91E63", color: "#E91E63", fontSize: 9, fontWeight: 600, marginTop: 4 },
};

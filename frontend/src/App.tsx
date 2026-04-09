import RobotViewer3D from "./components/RobotViewer3D";
import StatusDashboard from "./components/StatusDashboard";
import CommandPanel from "./components/CommandPanel";
import LogViewer from "./components/LogViewer";
import { useRobotData } from "./hooks/useRobotData";

export default function App() {
  const {
    robots,
    selectedRobotId,
    setSelectedRobotId,
    connected,
    simState,
    logs,
    sendCommand,
    broadcastCommand,
    simulationControl,
  } = useRobotData();

  const kpis = simState?.kpis;

  return (
    <div style={styles.app}>
      {/* 헤더 */}
      <header style={styles.topbar}>
        <div style={styles.logoArea}>
          <div style={styles.logoIcon}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="url(#g)" strokeWidth="2">
              <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#7C6FFF" /><stop offset="100%" stopColor="#3DD6F5" /></linearGradient></defs>
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/><circle cx="12" cy="12" r="4"/>
            </svg>
          </div>
          <h1 style={styles.logo}>택배 분류 로봇 관리</h1>
        </div>

        <div style={styles.topStats}>
          {[
            { val: robots.length, label: "로봇", color: "#7C6FFF" },
            { val: simState?.total_parcels ?? 0, label: "처리", color: "#3DD6F5" },
            { val: `${kpis?.throughput_per_hour?.toFixed(0) ?? 0}`, label: "건/시", color: "#4CAF50" },
            { val: `${kpis?.accuracy_rate ? (kpis.accuracy_rate * 100).toFixed(1) : 100}%`, label: "정확도", color: "#FFD600" },
          ].map((s, i) => (
            <div key={i} style={styles.statChip}>
              <span style={{ ...styles.statVal, color: s.color }}>{s.val}</span>
              <span style={styles.statLabel}>{s.label}</span>
            </div>
          ))}
          <div style={{
            ...styles.connDot,
            background: connected ? "#4CAF50" : "#F44336",
            boxShadow: connected ? "0 0 8px rgba(76,175,80,0.6)" : "0 0 8px rgba(244,67,54,0.6)",
          }} />
        </div>
      </header>

      {/* 메인: 비대칭 그리드 */}
      <div style={styles.main}>
        {/* 상단 행: 3D 뷰어 (65%) + 상태 대시보드 (35%) */}
        <div style={styles.topRow}>
          <div style={styles.viewer}>
            <RobotViewer3D
              robots={robots}
              selectedRobotId={selectedRobotId}
              onSelectRobot={setSelectedRobotId}
              zoneCounts={simState?.zone_counts ?? {}}
              chargingStations={simState?.charging_stations ?? []}
              conveyorParcels={simState?.conveyor_parcels ?? []}
              kpis={kpis}
            />
          </div>
          <div style={styles.status}>
            <StatusDashboard
              robots={robots}
              simState={simState}
              selectedRobotId={selectedRobotId}
              onSelectRobot={setSelectedRobotId}
              connected={connected}
              zoneCounts={simState?.zone_counts ?? {}}
              totalParcels={simState?.total_parcels ?? 0}
              kpis={kpis}
            />
          </div>
        </div>

        {/* 하단 행: 명령 패널 (28%) + 로그 뷰어 (72%) */}
        <div style={styles.bottomRow}>
          <div style={styles.cmd}>
            <CommandPanel
              robots={robots}
              selectedRobotId={selectedRobotId}
              onSelectRobot={setSelectedRobotId}
              onSendCommand={sendCommand}
              onBroadcast={broadcastCommand}
              onSimControl={simulationControl}
              paused={simState?.paused}
            />
          </div>
          <div style={styles.log}>
            <LogViewer logs={logs} />
          </div>
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.5;transform:scale(0.8)} }
        @keyframes glow { 0%,100%{box-shadow:0 0 5px rgba(124,111,255,0.2)} 50%{box-shadow:0 0 15px rgba(124,111,255,0.4)} }
        * { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.08) transparent; }
        *::-webkit-scrollbar { width: 4px; }
        *::-webkit-scrollbar-track { background: transparent; }
        *::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
      `}</style>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#08090f",
    color: "#d0d5e0",
    fontFamily: "'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    overflow: "hidden",
  },
  topbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 16px",
    background: "rgba(12,14,24,0.9)",
    borderBottom: "1px solid rgba(124,111,255,0.08)",
    backdropFilter: "blur(12px)",
    flexShrink: 0,
  },
  logoArea: { display: "flex", alignItems: "center", gap: 8 },
  logoIcon: {
    width: 32, height: 32, borderRadius: 8,
    background: "rgba(124,111,255,0.1)",
    display: "flex", alignItems: "center", justifyContent: "center",
    border: "1px solid rgba(124,111,255,0.15)",
  },
  logo: {
    margin: 0, fontSize: 15, fontWeight: 700, letterSpacing: "-0.3px",
    background: "linear-gradient(135deg, #9B93FF, #3DD6F5)",
    WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
  },
  topStats: { display: "flex", alignItems: "center", gap: 6 },
  statChip: {
    display: "flex", alignItems: "center", gap: 4,
    padding: "4px 10px", borderRadius: 6,
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.04)",
  },
  statVal: { fontSize: 14, fontWeight: 700 },
  statLabel: { fontSize: 9, color: "#4a5570", fontWeight: 500 },
  connDot: {
    width: 8, height: 8, borderRadius: "50%",
    animation: "pulse 2s infinite",
  },
  main: {
    flex: 1, display: "flex", flexDirection: "column",
    gap: 6, padding: "6px 6px 6px",
    minHeight: 0,
  },
  topRow: {
    flex: 3, display: "flex", gap: 6, minHeight: 0,
  },
  viewer: { flex: 65, minHeight: 0, minWidth: 0 },
  status: { flex: 35, minHeight: 0, minWidth: 0 },
  bottomRow: {
    flex: 2, display: "flex", gap: 6, minHeight: 0,
  },
  cmd: { flex: 28, minHeight: 0, minWidth: 0 },
  log: { flex: 72, minHeight: 0, minWidth: 0 },
};

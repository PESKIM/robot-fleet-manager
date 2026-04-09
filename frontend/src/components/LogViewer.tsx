import { useEffect, useRef, useState } from "react";
import type { LogEntry } from "../types/robot";

const LEVEL_COLORS: Record<string, string> = {
  INFO: "#4CAF50",
  WARN: "#FF9800",
  ERROR: "#FF5252",
};

const LEVEL_LABELS: Record<string, string> = {
  INFO: "정보",
  WARN: "경고",
  ERROR: "오류",
};

const EVENT_KO: Record<string, string> = {
  system: "시스템",
  simulation: "시뮬레이션",
  robot_registered: "로봇 등록",
  robot_removed: "로봇 제거",
  command_sent: "명령 전송",
  status_change: "상태 변경",
  parcel_assigned: "택배 배정",
  delivered: "배달 완료",
  missort: "오분류",
  charging_start: "충전 시작",
  charging_done: "충전 완료",
  battery_low: "배터리 부족",
  battery_critical: "배터리 위험",
};

interface LogViewerProps {
  logs: LogEntry[];
}

export default function LogViewer({ logs }: LogViewerProps) {
  const [filter, setFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = logs.filter((log) => {
    if (filter !== "ALL" && log.level !== filter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (
        !log.message.toLowerCase().includes(q) &&
        !log.event_type.toLowerCase().includes(q) &&
        !(log.robot_id || "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  useEffect(() => {
    if (autoScroll && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [filtered.length, autoScroll]);

  const formatTime = (ts: number) => {
    const d = new Date(ts * 1000);
    return d.toLocaleTimeString("ko-KR", { hour12: false });
  };

  return (
    <div style={styles.container}>
      {/* 헤더 */}
      <div style={styles.header}>
        <span style={styles.title}>이벤트 로그</span>
        <span style={styles.count}>{filtered.length}건</span>
      </div>

      {/* 필터 컨트롤 */}
      <div style={styles.controls}>
        <div style={styles.filters}>
          {[
            { key: "ALL", label: "전체" },
            { key: "INFO", label: "정보" },
            { key: "WARN", label: "경고" },
            { key: "ERROR", label: "오류" },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              style={{
                ...styles.filterBtn,
                background: filter === key
                  ? key === "ALL"
                    ? "rgba(255,255,255,0.1)"
                    : `${LEVEL_COLORS[key]}20`
                  : "transparent",
                color: key === "ALL" ? "#c0c8dd" : LEVEL_COLORS[key] || "#888",
                borderColor: filter === key
                  ? key === "ALL"
                    ? "rgba(255,255,255,0.15)"
                    : `${LEVEL_COLORS[key]}40`
                  : "rgba(255,255,255,0.06)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div style={styles.searchWrap}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#5a6a8a" strokeWidth="2" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            style={styles.search}
            placeholder="로그 검색..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          onClick={() => setAutoScroll(!autoScroll)}
          style={{
            ...styles.scrollBtn,
            background: autoScroll
              ? "linear-gradient(135deg, #4CAF50, #43A047)"
              : "rgba(255,255,255,0.06)",
            color: autoScroll ? "#fff" : "#5a6a8a",
          }}
          title={autoScroll ? "자동 스크롤 켜짐" : "자동 스크롤 꺼짐"}
        >
          {autoScroll ? "자동" : "수동"}
        </button>
      </div>

      {/* 로그 목록 */}
      <div ref={listRef} style={styles.list}>
        {filtered.length === 0 && (
          <div style={styles.empty}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3a4a6a" strokeWidth="1.5">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
              <path d="M14 2v6h6"/>
            </svg>
            <span>기록된 이벤트가 없습니다</span>
          </div>
        )}
        {filtered.map((log, i) => (
          <div
            key={i}
            style={{
              ...styles.entry,
              borderLeftColor: LEVEL_COLORS[log.level] || "#333",
            }}
          >
            <span style={styles.time}>{formatTime(log.timestamp)}</span>
            <span style={{
              ...styles.level,
              color: LEVEL_COLORS[log.level] || "#888",
              background: `${LEVEL_COLORS[log.level] || "#888"}15`,
            }}>
              {LEVEL_LABELS[log.level] || log.level}
            </span>
            <span style={styles.event}>
              {EVENT_KO[log.event_type] || log.event_type}
            </span>
            {log.robot_id && (
              <span style={styles.robotId}>{log.robot_id}</span>
            )}
            <span style={styles.message}>{log.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    background: "rgba(12,14,24,0.85)",
    backdropFilter: "blur(16px)",
    borderRadius: 12,
    overflow: "hidden",
    height: "100%",
    border: "1px solid rgba(124,111,255,0.06)",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 12px",
    borderBottom: "1px solid rgba(255,255,255,0.04)",
  },
  title: { fontSize: 13, fontWeight: 700, color: "#e0e5f0" },
  count: {
    background: "rgba(255,255,255,0.06)",
    padding: "2px 8px",
    borderRadius: 10,
    fontSize: 10,
    color: "#7a8aaa",
    fontWeight: 600,
  },
  controls: {
    display: "flex",
    gap: 6,
    padding: "8px 10px",
    alignItems: "center",
    borderBottom: "1px solid rgba(255,255,255,0.04)",
  },
  filters: { display: "flex", gap: 3 },
  filterBtn: {
    padding: "3px 10px",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 6,
    fontSize: 10,
    cursor: "pointer",
    fontWeight: 600,
    background: "transparent",
    transition: "all 0.15s",
  },
  searchWrap: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 8px",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 6,
  },
  search: {
    flex: 1,
    background: "transparent",
    color: "#e0e0e0",
    border: "none",
    fontSize: 11,
    outline: "none",
  },
  scrollBtn: {
    padding: "3px 10px",
    border: "none",
    borderRadius: 6,
    fontSize: 10,
    cursor: "pointer",
    fontWeight: 600,
    transition: "all 0.2s",
  },
  list: {
    flex: 1,
    overflowY: "auto",
    padding: "4px 8px",
    fontFamily: "'Consolas', 'Monaco', monospace",
  },
  empty: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    gap: 8,
    color: "#3a4a6a",
    textAlign: "center" as const,
    padding: 30,
    fontSize: 12,
  },
  entry: {
    display: "flex",
    gap: 8,
    padding: "5px 6px",
    fontSize: 11,
    borderBottom: "1px solid rgba(255,255,255,0.02)",
    borderLeft: "2px solid",
    marginBottom: 2,
    borderRadius: 3,
    alignItems: "center",
    background: "rgba(255,255,255,0.01)",
  },
  time: { color: "#4a5a7a", minWidth: 55, flexShrink: 0, fontSize: 10 },
  level: {
    minWidth: 32,
    fontWeight: 700,
    flexShrink: 0,
    padding: "1px 6px",
    borderRadius: 4,
    fontSize: 9,
    textAlign: "center" as const,
  },
  event: { color: "#7986CB", minWidth: 70, flexShrink: 0, fontWeight: 500 },
  robotId: {
    color: "#80CBC4",
    flexShrink: 0,
    background: "rgba(128,203,196,0.1)",
    padding: "0 5px",
    borderRadius: 3,
    fontSize: 10,
  },
  message: {
    color: "#b0b8cc",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
};

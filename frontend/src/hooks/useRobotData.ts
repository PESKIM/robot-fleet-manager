import { useState, useCallback, useRef, useEffect } from "react";
import type { RobotData, LogEntry } from "../types/robot";
import { useWebSocket } from "./useWebSocket";

const WS_URL = `ws://${window.location.hostname}:8000/ws`;
const API_BASE = `http://${window.location.hostname}:8000/api`;

export function useRobotData() {
  const { state, connected } = useWebSocket(WS_URL);
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const logTimer = useRef<ReturnType<typeof setInterval>>();

  const robots: RobotData[] = state?.robots ?? [];
  const selectedRobot = robots.find((r) => r.id === selectedRobotId) ?? null;

  const sendCommand = useCallback(
    async (robotId: string, commandType: string, params: Record<string, unknown> = {}) => {
      try {
        await fetch(`${API_BASE}/robots/${robotId}/command`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command_type: commandType, params }),
        });
      } catch (err) {
        console.error("Command failed:", err);
      }
    },
    []
  );

  const broadcastCommand = useCallback(
    async (commandType: string, params: Record<string, unknown> = {}) => {
      try {
        await fetch(`${API_BASE}/robots/broadcast`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command_type: commandType, params }),
        });
      } catch (err) {
        console.error("Broadcast failed:", err);
      }
    },
    []
  );

  const simulationControl = useCallback(
    async (action: "start" | "stop" | "reset" | "reset-stats") => {
      try {
        await fetch(`${API_BASE}/simulation/${action}`, { method: "POST" });
      } catch (err) {
        console.error("Simulation control failed:", err);
      }
    },
    []
  );

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/logs?limit=200`);
      const data: LogEntry[] = await res.json();
      setLogs(data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    logTimer.current = setInterval(fetchLogs, 3000);
    return () => clearInterval(logTimer.current);
  }, [fetchLogs]);

  return {
    robots,
    selectedRobot,
    selectedRobotId,
    setSelectedRobotId,
    connected,
    simState: state,
    logs,
    sendCommand,
    broadcastCommand,
    simulationControl,
  };
}

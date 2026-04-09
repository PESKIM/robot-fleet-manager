const API_BASE = `http://${window.location.hostname}:8000/api`;

export async function fetchRobots() {
  const res = await fetch(`${API_BASE}/robots`);
  return res.json();
}

export async function fetchFleetStatus() {
  const res = await fetch(`${API_BASE}/robots/status`);
  return res.json();
}

export async function sendRobotCommand(
  robotId: string,
  commandType: string,
  params: Record<string, unknown> = {}
) {
  const res = await fetch(`${API_BASE}/robots/${robotId}/command`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command_type: commandType, params }),
  });
  return res.json();
}

export async function broadcastCommand(
  commandType: string,
  params: Record<string, unknown> = {}
) {
  const res = await fetch(`${API_BASE}/robots/broadcast`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command_type: commandType, params }),
  });
  return res.json();
}

export async function fetchSimulationStatus() {
  const res = await fetch(`${API_BASE}/simulation/status`);
  return res.json();
}

export async function controlSimulation(action: "start" | "stop" | "reset") {
  const res = await fetch(`${API_BASE}/simulation/${action}`, { method: "POST" });
  return res.json();
}

export async function fetchLogs(limit = 100, level?: string) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (level) params.set("level", level);
  const res = await fetch(`${API_BASE}/logs?${params}`);
  return res.json();
}

import pytest
from fastapi.testclient import TestClient

from src.communication.rest_api import router, set_fleet_manager
from src.fleet.manager import FleetManager

from fastapi import FastAPI


@pytest.fixture
def client():
    fm = FleetManager(max_robots=5)
    fm.register_robot("Bot1", "models/test.xml", robot_id="bot1")
    fm.register_robot("Bot2", "models/test.xml", robot_id="bot2")
    set_fleet_manager(fm)

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


class TestRestAPI:
    def test_list_robots(self, client):
        res = client.get("/api/robots")
        assert res.status_code == 200
        data = res.json()
        assert len(data) == 2

    def test_get_robot(self, client):
        res = client.get("/api/robots/bot1")
        assert res.status_code == 200
        assert res.json()["name"] == "Bot1"

    def test_get_nonexistent_robot(self, client):
        res = client.get("/api/robots/nonexistent")
        assert res.status_code == 404

    def test_fleet_status(self, client):
        res = client.get("/api/robots/status")
        assert res.status_code == 200
        assert res.json()["total"] == 2

    def test_register_robot(self, client):
        res = client.post(
            "/api/robots",
            json={"name": "NewBot", "model_path": "models/test.xml"},
        )
        assert res.status_code == 200
        assert res.json()["name"] == "NewBot"

    def test_remove_robot(self, client):
        res = client.delete("/api/robots/bot1")
        assert res.status_code == 200
        assert res.json()["status"] == "removed"

    def test_send_command(self, client):
        res = client.post(
            "/api/robots/bot1/command",
            json={"command_type": "stop"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "sent"

    def test_broadcast_command(self, client):
        res = client.post(
            "/api/robots/broadcast",
            json={"command_type": "reset"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "broadcast"

    def test_get_logs(self, client):
        res = client.get("/api/robots/logs/all")
        assert res.status_code == 200
        assert isinstance(res.json(), list)

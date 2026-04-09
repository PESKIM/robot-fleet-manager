import pytest

from src.fleet.manager import FleetManager
from src.fleet.robot import CommProtocol, Robot, RobotCommand, RobotStatus


class TestRobot:
    def test_create_robot(self):
        robot = Robot(name="TestBot", model_path="models/test.xml")
        assert robot.name == "TestBot"
        assert robot.status == RobotStatus.IDLE
        assert len(robot.id) == 8

    def test_send_and_pop_command(self):
        robot = Robot(name="TestBot", model_path="models/test.xml")
        cmd = RobotCommand(command_type="move", params={"target": [1, 0, 0]})
        robot.send_command(cmd)
        popped = robot.pop_command()
        assert popped is not None
        assert popped.command_type == "move"
        assert robot.pop_command() is None

    def test_to_dict(self):
        robot = Robot(name="TestBot", model_path="models/test.xml", robot_id="test01")
        d = robot.to_dict()
        assert d["id"] == "test01"
        assert d["name"] == "TestBot"
        assert d["status"] == "IDLE"


class TestFleetManager:
    def test_register_robot(self):
        fm = FleetManager(max_robots=3)
        robot = fm.register_robot("Bot1", "models/test.xml")
        assert robot.name == "Bot1"
        assert len(fm.robots) == 1

    def test_max_robots_limit(self):
        fm = FleetManager(max_robots=2)
        fm.register_robot("Bot1", "models/test.xml")
        fm.register_robot("Bot2", "models/test.xml")
        with pytest.raises(ValueError, match="Maximum robot count"):
            fm.register_robot("Bot3", "models/test.xml")

    def test_remove_robot(self):
        fm = FleetManager()
        robot = fm.register_robot("Bot1", "models/test.xml")
        fm.remove_robot(robot.id)
        assert len(fm.robots) == 0

    def test_remove_nonexistent_robot(self):
        fm = FleetManager()
        with pytest.raises(KeyError):
            fm.remove_robot("nonexistent")

    def test_send_command(self):
        fm = FleetManager()
        robot = fm.register_robot("Bot1", "models/test.xml")
        cmd = RobotCommand(command_type="stop")
        fm.send_command(robot.id, cmd)
        assert len(robot.command_queue) == 1

    def test_broadcast_command(self):
        fm = FleetManager()
        fm.register_robot("Bot1", "models/test.xml")
        fm.register_robot("Bot2", "models/test.xml")
        cmd = RobotCommand(command_type="stop")
        fm.broadcast_command(cmd)
        for robot in fm.robots.values():
            assert len(robot.command_queue) == 1

    def test_fleet_status(self):
        fm = FleetManager()
        fm.register_robot("Bot1", "models/test.xml")
        fm.register_robot("Bot2", "models/test.xml")
        status = fm.get_fleet_status()
        assert status["total"] == 2
        assert status["idle"] == 2

    def test_list_robots(self):
        fm = FleetManager()
        fm.register_robot("Bot1", "models/test.xml")
        robots = fm.list_robots()
        assert len(robots) == 1
        assert robots[0]["name"] == "Bot1"

    def test_event_callbacks(self):
        fm = FleetManager()
        events = []
        fm.on_event(lambda et, rid, data: events.append(et))
        fm.register_robot("Bot1", "models/test.xml")
        assert "robot_registered" in events

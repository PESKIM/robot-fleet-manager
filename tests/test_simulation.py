from src.fleet.robot import Robot, RobotCommand, RobotStatus, SensorData
from src.simulation.engine import SimulationEngine


class TestSimulationEngine:
    def test_create_engine(self):
        engine = SimulationEngine()
        assert not engine.is_running
        assert engine.step_count == 0

    def test_add_robot(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        assert robot.id in engine._robots

    def test_remove_robot(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        engine.remove_robot(robot.id)
        assert robot.id not in engine._robots

    def test_mock_step(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml", robot_id="t1")
        engine.add_robot(robot)
        state = engine.step()
        assert engine.step_count == 1
        assert len(state["robots"]) == 1
        assert state["robots"][0]["id"] == "t1"

    def test_multiple_steps(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        for _ in range(10):
            engine.step()
        assert engine.step_count == 10

    def test_reset(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        engine.step()
        engine.step()
        engine.reset()
        assert engine.step_count == 0
        assert robot.status == RobotStatus.IDLE

    def test_process_stop_command(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        robot.status = RobotStatus.RUNNING
        robot.sensor_data.task_state = "MOVING"
        robot.send_command(RobotCommand(command_type="stop"))
        engine.step()
        assert robot.sensor_data.task_state == "IDLE"

    def test_process_set_joints(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        robot.send_command(
            RobotCommand(command_type="set_joints", params={"angles": [0.1, 0.2, 0.3]})
        )
        # After step, mock simulation overwrites sensor data,
        # so we verify the command was processed by checking it was dequeued
        engine.step()
        assert robot.pop_command() is None  # command was consumed

    def test_on_step_callback(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        states = []
        engine.on_step(lambda s: states.append(s))
        engine.step()
        assert len(states) == 1

    def test_start_stop(self):
        engine = SimulationEngine()
        robot = Robot(name="TestBot", model_path="models/test.xml")
        engine.add_robot(robot)
        engine.start(realtime=True)
        assert engine.is_running
        engine.stop()
        assert not engine.is_running

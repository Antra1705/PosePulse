import unittest

from detectors.biceps_curl import BicepsCurlDetector
from detectors.lunges import LungesDetector
from detectors.pushup import PushUpDetector
from detectors.shoulder_press import ShoulderPressDetector
from detectors.squat import SquatDetector
from tests.helpers import blank_pose, bend, run

LEFT_LEG = (23, 25, 27)
RIGHT_LEG = (24, 26, 28)
LEFT_ARM = (11, 13, 15)
RIGHT_ARM = (12, 14, 16)


def legs(angle, left_angle=None):
    """Both legs bent to ``angle`` (left leg optionally different)."""
    lm = blank_pose()
    bend(lm, *LEFT_LEG, angle if left_angle is None else left_angle, origin=(0.4, 0.7))
    bend(lm, *RIGHT_LEG, angle, origin=(0.6, 0.7))
    return lm


def arms(angle):
    lm = blank_pose()
    bend(lm, *LEFT_ARM, angle, origin=(0.4, 0.4))
    bend(lm, *RIGHT_ARM, angle, origin=(0.6, 0.4))
    return lm


class SquatTest(unittest.TestCase):
    def test_deep_rep_counts_and_stays_good_on_the_way_up(self):
        path = [170, 140, 110, 90, 110, 140, 170]
        results = run(SquatDetector(), [legs(a) for a in path])

        self.assertEqual(results[-1]["reps"], 1)
        statuses = [r["depth_status"] for r in results]
        self.assertEqual(statuses[3:6], ["GOOD DEPTH"] * 3)
        self.assertNotIn("TOO HIGH", statuses)
        self.assertEqual(statuses[-1], "STANDING")

    def test_shallow_rep_is_flagged_and_not_counted(self):
        path = [170, 140, 120, 140, 170]
        results = run(SquatDetector(), [legs(a) for a in path])

        self.assertEqual(results[-1]["reps"], 0)
        self.assertEqual(results[-1]["depth_status"], "TOO HIGH")
        self.assertNotIn("GOOD DEPTH", [r["depth_status"] for r in results])

    def test_shallow_verdict_clears_when_the_next_squat_starts(self):
        detector = SquatDetector()
        run(detector, [legs(a) for a in [170, 120, 170]])

        self.assertEqual(detector.process(legs(165))["depth_status"], "TOO HIGH")
        self.assertEqual(detector.process(legs(130))["depth_status"], "SQUATTING")
        self.assertEqual(detector.process(legs(90))["depth_status"], "GOOD DEPTH")

    def test_small_knee_bend_while_standing_is_not_a_rep_attempt(self):
        results = run(SquatDetector(), [legs(a) for a in [170, 150, 170]])

        self.assertEqual(results[-1]["reps"], 0)
        self.assertEqual(results[-1]["depth_status"], "STANDING")

    def test_uses_the_right_leg_when_the_left_knee_is_hidden(self):
        detector = SquatDetector()
        frames = []

        for angle in [170, 90, 170]:
            lm = legs(angle, left_angle=170)  # left leg straight...
            lm[25].visibility = 0.1  # ...and its knee barely visible
            frames.append(lm)

        results = run(detector, frames)
        self.assertEqual(results[1]["knee_angle"], 90)
        self.assertEqual(results[-1]["reps"], 1)

    def test_hidden_legs_do_not_count_reps(self):
        frames = []
        for angle in [170, 90, 170]:
            lm = legs(angle)
            for idx in (*LEFT_LEG, *RIGHT_LEG):
                lm[idx].visibility = 0.2
            frames.append(lm)

        self.assertEqual(run(SquatDetector(), frames)[-1]["reps"], 0)

    def test_reset_clears_reps_and_depth(self):
        detector = SquatDetector()
        run(detector, [legs(a) for a in [170, 90, 170, 120, 170]])
        detector.reset()

        self.assertEqual(detector.reps, 0)
        self.assertEqual(detector.process(legs(170))["depth_status"], "STANDING")


class PushUpTest(unittest.TestCase):
    def test_counts_down_then_up(self):
        results = run(PushUpDetector(), [arms(a) for a in [170, 120, 80, 120, 170, 80, 170]])
        self.assertEqual(results[-1]["reps"], 2)

    def test_partial_rep_does_not_count(self):
        results = run(PushUpDetector(), [arms(a) for a in [170, 100, 170]])
        self.assertEqual(results[-1]["reps"], 0)


class BicepsCurlTest(unittest.TestCase):
    def test_counts_curl_up_then_lower(self):
        results = run(BicepsCurlDetector(), [arms(a) for a in [170, 90, 40, 90, 170]])
        self.assertEqual(results[-1]["reps"], 1)

    def test_half_curl_does_not_count(self):
        results = run(BicepsCurlDetector(), [arms(a) for a in [170, 70, 170]])
        self.assertEqual(results[-1]["reps"], 0)


class ShoulderPressTest(unittest.TestCase):
    def test_counts_press_up_then_lower(self):
        results = run(ShoulderPressDetector(), [arms(a) for a in [80, 170, 120, 80, 170, 80]])
        self.assertEqual(results[-1]["reps"], 2)

    def test_extension_status_follows_elbow_angle(self):
        detector = ShoulderPressDetector()
        self.assertEqual(detector.process(arms(170))["extension_status"], "FULL EXTENSION")
        self.assertEqual(detector.process(arms(80))["extension_status"], "START POSITION")


class LungesTest(unittest.TestCase):
    def test_counts_front_knee_down_then_up(self):
        results = run(LungesDetector(), [legs(a) for a in [170, 120, 90, 120, 170]])
        self.assertEqual(results[-1]["reps"], 1)
        self.assertEqual(results[2]["front_knee_angle"], 90)

    def test_shallow_lunge_does_not_count(self):
        results = run(LungesDetector(), [legs(a) for a in [170, 110, 170]])
        self.assertEqual(results[-1]["reps"], 0)


if __name__ == "__main__":
    unittest.main()

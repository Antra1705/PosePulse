from core.base_exercise import BaseExercise


class SquatDetector(BaseExercise):
    """Counts squats and judges depth once per rep.

    A rep counts only when the knee bends below ``DOWN_THRESHOLD`` and then
    straightens past ``UP_THRESHOLD``. Depth is judged per rep, not per frame:

    * ``GOOD DEPTH`` from the moment depth is reached until the user stands up,
      so the way back up is never reported as "too high".
    * ``TOO HIGH`` after a rep that bent past ``SHALLOW_THRESHOLD`` but never
      reached depth. It stays until the next squat starts, so the coach can
      call it out.
    * ``SQUATTING`` on the way down, before depth is reached.
    * ``STANDING`` between good reps.
    """

    DOWN_THRESHOLD = 100
    UP_THRESHOLD = 160
    # Bending below this without reaching DOWN_THRESHOLD is a shallow rep;
    # anything above it is treated as just shifting weight while standing.
    SHALLOW_THRESHOLD = 140
    MIN_VISIBILITY = 0.7

    LEFT_HIP = 23
    LEFT_KNEE = 25
    LEFT_ANKLE = 27
    RIGHT_HIP = 24
    RIGHT_KNEE = 26
    RIGHT_ANKLE = 28
    LEFT_SHOULDER = 11
    RIGHT_SHOULDER = 12

    def __init__(self):
        super().__init__()
        self._rep_min_angle = None
        self._last_rep_shallow = False

    def reset(self):
        self.reps = 0
        self.stage = None
        self._rep_min_angle = None
        self._last_rep_shallow = False

    def process(self, landmarks):
        left_vis = landmarks[self.LEFT_KNEE].visibility
        right_vis = landmarks[self.RIGHT_KNEE].visibility

        if left_vis >= right_vis:
            hip_idx, knee_idx, ankle_idx, shoulder_idx = self.LEFT_HIP, self.LEFT_KNEE, self.LEFT_ANKLE, self.LEFT_SHOULDER
        else:
            hip_idx, knee_idx, ankle_idx, shoulder_idx = self.RIGHT_HIP, self.RIGHT_KNEE, self.RIGHT_ANKLE, self.RIGHT_SHOULDER

        knee_angle = self.calculate_angle(
            self.get_point(landmarks, hip_idx),
            self.get_point(landmarks, knee_idx),
            self.get_point(landmarks, ankle_idx),
        )

        back_angle = self.calculate_angle(
            self.get_point(landmarks, shoulder_idx),
            self.get_point(landmarks, hip_idx),
            self.get_point(landmarks, knee_idx),
        )

        key_landmarks_visible = (
            landmarks[hip_idx].visibility >= self.MIN_VISIBILITY
            and landmarks[knee_idx].visibility >= self.MIN_VISIBILITY
            and landmarks[ankle_idx].visibility >= self.MIN_VISIBILITY
        )

        if key_landmarks_visible:
            self._update_state(knee_angle)

        return {
            "reps": self.reps,
            "knee_angle": int(knee_angle),
            "back_angle": int(back_angle),
            "depth_status": self._depth_status(),
        }

    def _update_state(self, knee_angle):
        if knee_angle >= self.UP_THRESHOLD:
            if self.stage == "down":
                self.reps += 1
                self._last_rep_shallow = False
            elif self._rep_min_angle is not None and self._rep_min_angle < self.SHALLOW_THRESHOLD:
                self._last_rep_shallow = True

            self.stage = "up"
            self._rep_min_angle = None
            return

        if self._rep_min_angle is None or knee_angle < self._rep_min_angle:
            self._rep_min_angle = knee_angle

        if knee_angle < self.DOWN_THRESHOLD:
            self.stage = "down"

        # A new squat has clearly started: the previous verdict no longer applies.
        if knee_angle < self.SHALLOW_THRESHOLD:
            self._last_rep_shallow = False

    def _depth_status(self):
        if self.stage == "down":
            return "GOOD DEPTH"

        if self._last_rep_shallow:
            return "TOO HIGH"

        if self._rep_min_angle is not None and self._rep_min_angle < self.SHALLOW_THRESHOLD:
            return "SQUATTING"

        if self.stage == "up":
            return "STANDING"

        return "N/A"

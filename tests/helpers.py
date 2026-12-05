"""Synthetic MediaPipe-style landmarks for detector tests."""

import math


class Landmark:
    def __init__(self, x=0.5, y=0.5, visibility=0.99):
        self.x = x
        self.y = y
        self.visibility = visibility


def blank_pose(visibility=0.99):
    return [Landmark(visibility=visibility) for _ in range(33)]


def bend(landmarks, a, b, c, angle_deg, origin=(0.5, 0.6), length=0.2):
    """Place joints a-b-c so the angle at b is ``angle_deg``.

    ``a`` sits straight above ``b``; ``c`` is rotated ``angle_deg`` away from
    ``a`` around ``b`` (180° = a straight limb pointing down).
    """
    bx, by = origin
    t = math.radians(angle_deg)

    landmarks[a].x, landmarks[a].y = bx, by - length
    landmarks[b].x, landmarks[b].y = bx, by
    landmarks[c].x, landmarks[c].y = bx + length * math.sin(t), by - length * math.cos(t)
    return landmarks


def run(detector, frames):
    """Feed frames through a detector; return the metrics for each one."""
    return [detector.process(frame) for frame in frames]

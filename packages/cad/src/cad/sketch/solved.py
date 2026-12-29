"""Sketches solved before, kept so that a sketch no edit touched is not solved again.

A part's script makes every one of its sketches afresh each time it is built, and a size typed changes one of them. The
solver reads nothing but a sketch's points, curves, relations and what is dragged, so two sketches whose every name and
number agree solve alike: the second takes the first's answer. Only a sketch that solved is kept, so one that cannot be
says why every time."""

from __future__ import annotations

import threading
from collections import OrderedDict

from .sketch import Arc, Circle, Line, Point, Spline

KEPT = 256


class _Unknown(Exception):
    """Something the solver could read that this module cannot describe."""


def description(sketch, prefer=()) -> tuple | None:
    """All the solver reads of ``sketch``, as one comparable value; None when some of it cannot be described."""
    numbers: dict[int, int] = {}

    def said(value):
        if value is None or isinstance(value, (bool, str)):
            return value
        if isinstance(value, int):
            return ("int", int(value))
        if isinstance(value, float):  # NumPy's too; written out, for 0.0 and -0.0 are equal and solve apart
            return ("float", float(value).hex())
        if isinstance(value, (list, tuple)):
            return tuple(said(each) for each in value)
        if isinstance(value, dict):
            return tuple((said(key), said(each)) for key, each in value.items())
        if isinstance(value, (Point, Line, Circle, Arc, Spline)):
            if id(value) in numbers:
                return ("again", numbers[id(value)])
            numbers[id(value)] = len(numbers)
            if isinstance(value, Point):
                return ("Point", value.name, said(float(value.x)), said(float(value.y)), bool(value.fixed))
            if isinstance(value, Circle):
                return ("Circle", value.name, said(value.center), said(float(value.radius)))
            if isinstance(value, Spline):
                return ("Spline", value.name, said(value.points), bool(value.closed))
            ends = (value.center, value.start, value.end) if isinstance(value, Arc) else (value.start, value.end)
            return (type(value).__name__, value.name, said(ends))
        raise _Unknown

    try:
        return (said(sketch.points), said(sketch.curves),
                tuple((each.name, each.kind, said(each.refs), said(each.value), said(each.data), bool(each.driven))
                      for each in sketch.relations),
                tuple(sorted(str(getattr(point, "name", point)) for point in prefer)))
    except (_Unknown, TypeError, ValueError):
        return None


class Solved:
    """The last ``KEPT`` answers, by what was solved: the latest used stay."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._answers: OrderedDict[tuple, tuple] = OrderedDict()

    def get(self, key: tuple | None) -> tuple | None:
        if key is None:
            return None
        with self._lock:
            answer = self._answers.get(key)
            if answer is not None:
                self._answers.move_to_end(key)
            return answer

    def keep(self, key: tuple | None, answer: tuple) -> None:
        if key is None:
            return
        with self._lock:
            self._answers[key] = answer
            self._answers.move_to_end(key)
            while len(self._answers) > KEPT:
                self._answers.popitem(last=False)


SOLVED = Solved()

"""Where a sketch goes when it is drawn on a body: a plane that stays on the face under it.

A plane at a fixed height is right only until the body under it changes. ``plane_on`` finds the
face again each time the script runs, by the way it faces and a place on it, so a thicker plate
carries the sketch on its top up with it.
"""

from __future__ import annotations

from .sketch import SketchError

__all__ = ["faces_under", "plane_on"]

NEAR = 1e-5


def faces_under(body, at, normal) -> list:
    """The body's flat faces that look along ``normal`` where the line through ``at`` along it meets
    them, from the lowest up: ``(height above at, face)``."""
    import build123d as B

    along = B.Vector(*normal).normalized()
    place = B.Vector(*at)
    found = []
    for face in body.faces():
        if face.geom_type != B.GeomType.PLANE or (face.normal_at() - along).length > NEAR:
            continue
        height = (face.center() - place).dot(along)
        if face.distance_to(B.Vertex(place + along * height)) <= NEAR:
            found.append((height, face))
    return sorted(found, key=lambda each: each[0])


def plane_on(body, at, normal=(0, 0, 1), *, x_dir=(1, 0, 0), origin=None, level=None):
    """The plane of the face of ``body`` under ``at`` that looks along ``normal``, for a sketch to
    be drawn on::

        pocket = Sketch("Pocket", plane=plane_on(plate, at=(20, 10, 6)))

    ``at`` is a place on the face, and may be above or below it: the face is found along ``normal``.
    ``origin``: the sketch's own origin, brought onto the face (left out, the middle of the face).
    ``level``: which of several faces above one another, counted from the lowest (0).
    Raises SketchError where the face is gone or can't be told from others."""
    import build123d as B

    found = faces_under(body, at, normal)
    if not found:
        raise SketchError(f"The sketch's face is gone: no flat face looks along {tuple(normal)} at {tuple(at)}.")
    if level is None and len(found) > 1:
        raise SketchError(f"{len(found)} faces look along {tuple(normal)} at {tuple(at)}. Say which with level=, from 0 at the lowest.")
    if level is not None and not 0 <= level < len(found):
        raise SketchError(f"The sketch's face is gone: only {len(found)} faces look along {tuple(normal)} at {tuple(at)}.")
    face = found[level or 0][1]
    along = B.Vector(*normal).normalized()
    middle = face.center(B.CenterOf.MASS)
    place = middle if origin is None else B.Vector(*origin) + along * (middle - B.Vector(*origin)).dot(along)
    return B.Plane(origin=place, x_dir=x_dir, z_dir=along)

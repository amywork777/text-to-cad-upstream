"""``cad.gsl``: the GSL document type (``cad.registry``), an implicit (signed-distance) model in omega-core's
language.

A ``.gsl`` is a field: negative inside the part, with booleans, blends, lattices and offsets as arithmetic on
fields. No decorator: a model is authored as text, not made by a script. It is shown as it is, the page marching
the field itself, and it is asked about through the field while it is written (``cad run gsl eval``, ``cad run gsl
render``: omega's own ``gsl``, the omega integration's, ``cad.omega``).

Its operations are for the mesh, which is a translation of the field for something that needs triangles and is
made when one is wanted, not on every edit. ``gsl`` writes a mesh it got wrong as readily as a right one, so each
holds the mesh to the field, and all three hold the same mesh: gsl's ``eval`` mesher over the ``@scene`` box, at
the values and depth given, judged once and kept by what made it (``cad.omega._mesh``):

- ``validate`` (``cad gsl validate part.gsl``) meshes the model and judges the mesh, or judges the STL given.
- ``export`` (``cad gsl export part.gsl part.stl``) writes the mesh that passed as a GLB, an STL or a 3MF (the
  engine's mesh export converts the GLB), and nothing where it did not; or, to a ``.step``, as one solid any CAD
  program opens, held to the field (``cad.omega._step``).

``assemble(out, parts)`` writes part STEP files, faceted and exact alike, as one STEP assembly as they are, so a
lattice's faceted solid is not written again in a larger form (``cad._internal.step_assembly``). It is no command.
- ``snapshot`` (``cad gsl snapshot part.gsl part.png``) draws the mesh that passed as a GLB's still is drawn (the
  engine's snapshot): the checked mesh, not the field the viewer marches.

``validate`` and ``export`` are generated MIRRORS of their functions. Everything loads on first use: ``import
cad.gsl`` imports no omega_core. A function called where the integration's extra is missing says so by name
(``cad[omega]``).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from cad._internal.document_type import bind as _bind
from cad.results import CheckResult

__all__ = ["assemble", "export", "snapshot", "validate"]

SUFFIX = ".gsl"
#: What ``export`` writes, by the destination's suffix: the GLB gsl meshed, the engine's conversion of it, or a
#: STEP solid made of it (``cad.omega._step``).
EXPORTS = (".glb", ".stl", ".3mf", ".step")


def validate(path: Path, *, mesh: Path | None = None, define: tuple[str, ...] = (), depth: int | None = None,
             strict: bool = False, verbose: bool = False) -> CheckResult:
    """Mesh one GSL model with omega's ``gsl`` and check the mesh against the model's field.

    The mesh is the one ``export`` writes and ``snapshot`` draws, at the same values and depth: gsl's ``eval``
    mesher over the ``@scene`` box, a body for each of the model's returns. ``gsl`` exits 0 on a mesh it got
    wrong, so each is judged here: it compiles; it has triangles; every edge is shared by exactly two of them
    (no holes, nothing non-manifold); it encloses a positive volume (not inside-out); it stops short of the
    ``@scene`` box (not cut off: a model needs ``@scene``); and its volume lies within the bracket omega's
    evaluator proves for the field (nothing thinner than a cell lost). Zero-area triangles are a warning, and so
    is a bracket the evaluator could not narrow to 1% either side of its middle (``volume_unproven``: a
    lattice, a blend), which proves no lost wall absent. A gsl that stops before it answers (out of memory) is
    said as such (``mesher_stopped``), not as a fault of the model. Errors always block; under ``strict``
    warnings do too.
    A mesh that passed is kept, so ``export`` and ``snapshot`` of the same model and values mesh nothing again.

    path: the .gsl model to check.
    mesh: an STL of this model to judge instead of meshing it here (one written by `gsl compile -t stl`).
    define: a value for one of the model's top-level names, as name=number (r=6.5); repeat it for several.
    depth: the mesher's octree depth (gsl's own is 9); one more halves the cell and takes about four times as long.
    strict: treat warnings as blocking.
    verbose: narrate the target on stderr.
    """
    if mesh is not None:
        if define or depth is not None:
            from cad._internal.validation_door import failed, resolved_target

            return failed(resolved_target(path, label="omega"), "a mesh given is judged as it is: --define and "
                                                                 "--depth are for the mesh cad makes")
        from cad.omega._check import check as _check

        return _check(path, mesh=mesh, strict=strict, verbose=verbose)
    from cad.omega._mesh import mesh as made

    return made(path, None, define=define, depth=depth, strict=strict, verbose=verbose)


def export(path: Path, out: Path, *, define: tuple[str, ...] = (), depth: int | None = None,
           tolerance: float | None = None, strict: bool = False, verbose: bool = False) -> CheckResult:
    """Write one GSL model's mesh to OUT (.glb, .stl, .3mf or .step), with values for its names, once it has passed.

    The mesh is ``validate``'s: meshed by omega's ``gsl`` and judged against the field exactly as it judges one,
    and one that fails is not written, OUT left as it was. A GLB holds a node for each of the model's returns,
    named for it, with a normal at every vertex from the field's gradient; an STL or a 3MF is the engine's
    conversion of that GLB (``cad glb export``). The mesh is kept by the model's bytes, the files it imports, the
    values and the depth, so the same question is answered from what is kept (``measurements["cached"]``).
    What was written is ``measurements["written"]``.

    A ``.step`` is one solid any CAD program opens: the mesh as planar faces (a faceted B-rep), reduced to the
    fewest that stay within 0.2 mm of the field both ways, meshed one deeper where gsl's own depth is not, and read
    back by the kernel before it is written; build123d reads it with ``step.read`` and fuses it with exact parts.

    path: the .gsl model to mesh.
    out: the file to write: its suffix names the format (.glb, .stl, .3mf or .step).
    define: a value for one of the model's top-level names, as name=number (r=6.5); repeat it for several.
    depth: the mesher's octree depth (gsl's own is 9); one more halves the cell and takes about four times as long.
    tolerance: for a .step, the mm its surface may depart from the model's either way (0.2 without it).
    strict: treat warnings as blocking.
    verbose: narrate the target on stderr.
    """
    from cad._internal.validation_door import failed, resolved_target
    from cad.omega._mesh import mesh as made

    out = Path(out).expanduser().absolute()
    if out.suffix.lower() not in EXPORTS:
        return failed(resolved_target(path, label="omega"),
                      f"out is a {', '.join(EXPORTS)} file, not {out.name}: its suffix names what is written")
    if tolerance is not None and out.suffix.lower() != ".step":
        return failed(resolved_target(path, label="omega"), "tolerance is for a .step: a mesh is written as meshed")
    if out.suffix.lower() == ".step":
        from cad.omega._step import DEFAULT_TOLERANCE, step

        return _written_step(step(path, out, define=define, depth=depth, strict=strict, verbose=verbose,
                                  tolerance=DEFAULT_TOLERANCE if tolerance is None else tolerance), out)
    if out.suffix.lower() == ".glb":
        return made(path, out, define=define, depth=depth, strict=strict, verbose=verbose)
    return converted(made(path, None, define=define, depth=depth, strict=strict, verbose=verbose), out)


def _written_step(result: CheckResult, out: Path) -> CheckResult:
    if not result.ok:
        return result
    return CheckResult(ok=result.ok, path=result.path, findings=result.findings, summary=result.summary,
                       measurements=dict(result.measurements, written=[str(out)]))


def assemble(out: Path, parts: list, *, name: str = "assembly") -> Path:
    """Write part STEP files as one STEP assembly at ``out``, each part's file copied in as it is written: a
    faceted solid from ``export`` stays faceted and an exact part exact, so the assembly is the size of its parts
    (a kernel's writer writes a faceted lattice again at about six times the bytes). Returns ``out``.

    out: the assembly's STEP file.
    parts: ``(step_file, label, placement)`` for each part, the placement ``(x, y, z)`` mm or a build123d
        ``Location``; a file given twice is copied in once. Each file holds one part, not an assembly.
    name: the assembly's name.
    """
    from cad._internal.step_assembly import assemble as written

    return written(out, parts, name=name)


def converted(result: CheckResult, out: Path) -> CheckResult:
    """``result`` (a mesh that passed, at ``measurements["glb"]``) written to ``out`` by the engine's mesh export,
    and said so; a result that did not pass, as it is."""
    if not result.ok:
        return result
    from cad import glb

    glb.export(result.measurements["glb"], out, progress=False)
    return _written(result, Path(out))


def _written(result: CheckResult, out: Path) -> CheckResult:
    from cad._internal.validation_door import display_path

    head, colon, tail = result.summary.partition(": ")
    summary = f"{head.split(' -> ')[0]} -> {display_path(out)}{colon}{tail}" if colon else result.summary
    return CheckResult(ok=result.ok, path=result.path, findings=result.findings, summary=summary,
                       measurements=dict(result.measurements, written=[str(out)]))


def snapshot(path: Path, out: Path | None = None, *, define: tuple[str, ...] = (), depth: int | None = None,
             display: Any = None, camera: Any = None, grid: bool = False, preview: bool = False,
             width: int | None = None, height: int | None = None, size_profile: str | None = None) -> Any:
    """Draw one GSL model's checked mesh into ``out`` (a .png, or a folder to name one in) as the viewer draws a
    GLB: the mesh ``validate`` judges and ``export`` writes, at the values and depth given, drawn by the engine's
    snapshot with a GLB's options (``cad.glb.snapshot``). The field itself is what the viewer marches; a still is
    of the mesh, which is what a file of the model holds. A model whose mesh does not pass is drawn nowhere: a
    ``ValueError`` names what failed (``validate`` says it in full). Answers the engine's ``Drawn``."""
    import shutil
    import tempfile

    from cad.omega._mesh import mesh as made

    target = Path(path).expanduser().absolute()
    result = made(target, None, define=define, depth=depth)
    if not result.ok:
        raise ValueError(refusal(result))
    from cad import glb

    with tempfile.TemporaryDirectory(prefix="cad-gsl-") as folder:
        # The kept mesh under the model's own name, so a picture named for its source is named for the model.
        named = Path(folder) / f"{target.stem}.glb"
        shutil.copyfile(result.measurements["glb"], named)
        return glb.snapshot(named, out, display=display, camera=camera, grid=grid, preview=preview,
                            width=width, height=height, size_profile=size_profile, progress=False)


def refusal(result: CheckResult) -> str:
    """Why a model's mesh was not drawn: its blocking findings, in a line."""
    said = "; ".join(f"{finding.code}: {finding.message}" for finding in result.findings
                     if finding.severity == "error") or result.summary
    return f"{result.path}: its mesh did not pass, so nothing is drawn ({said}); cad gsl validate says why"


_bind(__name__)

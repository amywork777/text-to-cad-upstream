"""Keep a feature's traced parameter expression when its dimension changes."""

import ast
import math


def solver(literals, solve, formula, evaluate, literal_text, leaves, unit_names):
    planned = {}

    def preserve(written, was, value, body, edits, steps, line):
        from cad.edit.commands import CommandError

        def syntax(text):
            return ast.dump(ast.parse(text, mode="eval").body)

        try:
            wanted = syntax(written)
        except SyntaxError:
            return False
        matches = []
        for step in steps:
            if not any(frame["file"] == body.rel and frame["line"] == line for frame in step.get("frames", [])):
                continue
            for _, argument in step["args"]:
                expr = getattr(argument, "_e", None)
                if expr is not None and syntax(formula(expr)) == wanted and expr not in matches:
                    matches.append(expr)
        if len(matches) != 1:
            return False
        expr = matches[0]

        candidates = [leaf for leaf in leaves(expr)
                      if literals[leaf].get("name") and literals[leaf]["name"].upper() not in unit_names]
        if not candidates:
            return False
        if len(candidates) != 1:
            raise CommandError("This dimension uses several named sizes. Change the intended size in the design tree.")
        leaf = candidates[0]
        literal = literals[leaf]
        if literal["file"] != body.rel:
            raise CommandError(f"This dimension uses {literal['name']} from another file. Change that size in the design tree.")
        if not was:
            raise CommandError(f"Change {literal['name']} in the design tree to edit this zero-valued dimension.")
        try:
            # Held values may be diameters or inch dimensions; the trace uses radii and millimetres.
            target = value * evaluate(expr) / was
            result = solve(expr, leaf, target)
            if not math.isfinite(result):
                return False
        except (ArithmeticError, RuntimeError, ValueError):
            return False
        replacement = literal_text(round(result, 6), literal["text"])
        key = (literal["file"], literal["line"], literal["col"])
        if key in planned:
            if planned[key] != replacement:
                raise CommandError(f"These dimensions ask for different values of {literal['name']}. Change that size in the design tree.")
            return True
        planned[key] = replacement
        edits.put(literal["line"], literal["col"], replacement, until=literal["end"])
        return True

    return preserve

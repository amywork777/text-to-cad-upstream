// Writes the example parts: a 60 x 40 x 3 mm plate with a 6 mm hole (DXF),
// and the same plate as a solid without the hole (STL, millimetres).
import { mkdirSync, writeFileSync } from "node:fs";

const [X, Y, Z] = [60, 40, 3];

// Git holds no CAD files here, so the examples are written on demand.
mkdirSync(new URL("../examples/", import.meta.url), { recursive: true });

const corners = [[0, 0], [X, 0], [X, Y], [0, Y]];
const lines = corners.map(([x1, y1], i) => {
  const [x2, y2] = corners[(i + 1) % 4];
  return `0\nLINE\n8\n0\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}`;
});
const circle = `0\nCIRCLE\n8\n0\n10\n${X / 2}\n20\n${Y / 2}\n40\n3`;
const header = "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC";
writeFileSync(
  new URL("../examples/plate.dxf", import.meta.url),
  `${header}\n0\nSECTION\n2\nENTITIES\n${[...lines, circle].join("\n")}\n0\nENDSEC\n0\nEOF\n`,
);

const v = (i) => [i & 1 ? X : 0, i & 2 ? Y : 0, i & 4 ? Z : 0];
const faces = [
  [[0, 2, 3, 1], [0, 0, -1]], [[4, 5, 7, 6], [0, 0, 1]],
  [[0, 1, 5, 4], [0, -1, 0]], [[2, 6, 7, 3], [0, 1, 0]],
  [[0, 4, 6, 2], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]],
];
const facet = (n, pts) =>
  `  facet normal ${n.join(" ")}\n    outer loop\n${pts.map((p) => `      vertex ${v(p).join(" ")}`).join("\n")}\n    endloop\n  endfacet`;
const facets = faces.flatMap(([[a, b, c, d], n]) => [facet(n, [a, b, c]), facet(n, [a, c, d])]);
writeFileSync(new URL("../examples/plate.stl", import.meta.url), `solid plate\n${facets.join("\n")}\nendsolid plate\n`);

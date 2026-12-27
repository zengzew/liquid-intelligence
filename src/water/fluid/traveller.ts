import { BufferGeometry, Float32BufferAttribute } from "three";

type Ring = [
  height: number,
  x: number,
  z: number,
  width: number,
  depth: number,
];

// An original figure, one unit tall. Each set of contours is a closed piece
// of the same mesh. Only the unfastened hem moves freely in the wind.
export function makeTraveller() {
  const vertices: number[] = [];
  const material: number[] = [];
  const faces: number[] = [];
  const sides = 18;

  function shape(dye: number, rings: Ring[], coat = false) {
    rings.forEach(([y, x, z, w, d], row) => {
      const base = vertices.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * Math.PI) / sides;
        const flare = coat ? Math.pow(Math.max(0, 0.64 - y) / 0.33, 2) : 0;
        const pleat = coat
          ? (0.012 + 0.022 * flare) * Math.sin(6 * a + y * 5)
          : 0;
        vertices.push(
          x + (w + pleat) * Math.cos(a),
          y + flare * (0.046 * Math.sin(3 * a) - 0.076 * Math.cos(a)),
          z + (d + pleat) * Math.sin(a),
        );
        material.push(dye, flare);
        if (row === 0) continue;
        const k = base + i,
          j = base + ((i + 1) % sides);
        faces.push(k - sides, k, j, j, j - sides, k - sides);
      }
    });
  }
  for (const side of [-1, 1]) {
    const x = side * 0.081,
      z = side * 0.046;
    // Boots, knees and hips.
    shape(0, [
      [-0.016, x + 0.016, z, 0.052, 0.055],
      [0.037, x + 0.018, z, 0.05, 0.061],
      [0.054, x, z, 0.034, 0.037],
      [0.131, x, z, 0.035, 0.037],
      [0.175, x, z, 0.029, 0.03],
      [0.266, x * 0.81 + 0.022, z - 0.02, 0.041, 0.05],
      [0.314, x * 0.84, z, 0.042, 0.056],
      [0.521, x * 0.64, z * 0.55, 0.068, 0.072],
    ]);
    shape(0.06, [
      [0.443, side * 0.142, z - 0.02, 0.01, 0.015],
      [0.48, side * 0.144, z - 0.02, 0.023, 0.025],
      [0.536, side * 0.14, z, 0.022, 0.024],
    ]);
    // Sleeve with a bent elbow.
    shape(0.92, [
      [0.51, side * 0.14, z, 0.036, 0.036],
      [0.57, side * 0.15, z + 0.025, 0.037, 0.048],
      [0.634, side * 0.15 - 0.01, z + 0.053, 0.04, 0.042],
      [0.746, side * 0.117, z, 0.049, 0.059],
      [0.786, side * 0.102, z, 0.043, 0.061],
      [0.805, side * 0.086, z, 0.012, 0.03],
    ]);
  }
  shape(
    1,
    [
      [0.305, -0.117, 0.095, 0.225, 0.163],
      [0.355, -0.093, 0.067, 0.203, 0.149],
      [0.419, -0.052, 0.05, 0.179, 0.135],
      [0.493, -0.024, 0.035, 0.15, 0.119],
      [0.566, -0.012, 0.02, 0.119, 0.091],
      [0.615, 0.002, 0.015, 0.115, 0.085],
      [0.666, 0, 0.014, 0.12, 0.092],
      [0.75, 0.003, 0, 0.129, 0.089],
      [0.785, 0.013, 0.002, 0.129, 0.075],
      [0.819, 0.011, 0.008, 0.067, 0.069],
      [0.826, 0.01, 0.008, 0, 0],
    ],
    true,
  );
  // Raised collar, nape, head and hair.
  shape(0.11, [
    [0.794, 0.015, 0.004, 0.043, 0.043],
    [0.878, 0.012, 0, 0.041, 0.043],
    [0.901, 0.019, 0, 0.052, 0.058],
    [0.949, 0.017, 0, 0.055, 0.062],
    [0.975, 0.015, 0, 0.03, 0.035],
  ]);
  shape(0.015, [
    [0.855, -0.003, 0.012, 0.034, 0.04],
    [0.907, 0.005, 0.01, 0.067, 0.067],
    [0.96, 0.004, 0.007, 0.064, 0.071],
    [0.991, 0.01, 0.008, 0.043, 0.05],
    [1, 0.013, 0.008, 0, 0],
  ]);
  shape(0.86, [
    [0.776, 0.007, 0.028, 0.061, 0.052],
    [0.819, -0.004, 0.024, 0.085, 0.082],
    [0.856, -0.003, 0.029, 0.087, 0.069],
    [0.867, -0.008, 0.025, 0.069, 0.056],
  ]);

  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  mesh.setAttribute("fabric", new Float32BufferAttribute(material, 2));
  mesh.setIndex(faces);
  mesh.computeVertexNormals();
  return mesh;
}

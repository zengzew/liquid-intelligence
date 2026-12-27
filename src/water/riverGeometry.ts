import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Vector3,
} from "three";

export const RIVER_SEGMENTS = 640;

function smootherStep(value: number) {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10);
}

export function getRevealFrontier(progress: number) {
  const clamped = Math.min(1, Math.max(0, progress));
  // Leave enough river in the distance for the banks to disappear into mist.
  return 0.32 + 0.68 * smootherStep(clamped / 0.58);
}

export function getRiverHalfWidth(progress: number) {
  const t = Math.min(1, Math.max(0, progress));
  // The source opens rapidly. The estuary must flare faster than perspective
  // compresses it as the camera approaches water level.
  const spring = 0.54 * smootherStep((t - 0.015) / 0.11);
  const constriction =
    0.45 *
    smootherStep((t - 0.1) / 0.065) *
    (1 - smootherStep((t - 0.2) / 0.09));
  const floodplain = 2.5 * smootherStep((t - 0.345) / 0.19);
  return (
    0.08 +
    spring +
    4.4 * t +
    6.8 * t * t +
    29 * t ** 6 -
    constriction +
    floodplain
  );
}

// A cross section at constant Z keeps even the widest meanders from folding
// back over one another. The land and the water share the same two edges.
export function getBankOffset(progress: number, across: number) {
  const t = progress;
  const width = getRiverHalfWidth(t);
  const shore =
    Math.sin(t * 48 + across * 1.6) * 0.08 +
    Math.sin(t * 92 - across * 2.5) * 0.042 +
    Math.sin(t * 176 + across * 1.3) * 0.025 +
    Math.sin(t * 335 + across * 3.4) * 0.019 +
    Math.sin(t * 685 + across * 1.2) * 0.012 +
    Math.sin(t * 1276 - across * 4.1) * 0.012 +
    Math.sin(t * 1942 + across * 2.7) * 0.008;
  return across * width * (1 + shore);
}

export function tributaryMouth(side: number) {
  return side === 1 ? 0.64 : 0.57;
}

// Use one centreline for the carved channel, its water and its reflection.
// Small shoreline irregularities should not steer the whole tributary.
export function tributaryAt(t: number, side: number) {
  const reach = tributaryMouth(side) - t;
  const bend = Math.sin(53 * reach) * 1.25 + Math.sin(87 * reach) * 0.5;
  return {
    offset: side * (getRiverHalfWidth(t) + reach * 89 + bend),
    width: 0.62 + 1.68 * smootherStep(1 - reach / 0.24),
  };
}

export function createRiverGeometry(
  curve: CatmullRomCurve3,
  withTributaries = false,
  longitudinalSegments = RIVER_SEGMENTS,
  crossSegments = 24,
) {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const longitudinal: number[] = [];
  const acrossValues: number[] = [];
  const indices: number[] = [];

  const center = new Vector3();
  const vertex = new Vector3();

  for (let row = 0; row <= longitudinalSegments; row += 1) {
    const progress = row / longitudinalSegments;
    curve.getPointAt(progress, center);
    const downstream = smootherStep(progress);

    for (let column = 0; column <= crossSegments; column += 1) {
      const across = (column / crossSegments) * 2 - 1;
      const offset = getBankOffset(progress, across);
      const surfaceContour =
        -Math.pow(Math.abs(across), 2.1) * (0.004 + downstream * 0.035) +
        Math.sin(progress * 26 + across * 2.5) * 0.0035 * downstream;

      vertex.set(center.x - offset, center.y + surfaceContour, center.z);

      positions.push(vertex.x, vertex.y, vertex.z);
      longitudinal.push(progress);
      acrossValues.push(across);
      uvs.push(column / crossSegments, progress);
    }
  }

  if (withTributaries) {
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      const start = tributaryMouth(side) - 0.33;
      const steps = Math.round(longitudinalSegments * 0.35);
      const columns = 12;
      for (let row = 0; row <= steps; row++) {
        const t = start + (0.35 * row) / steps;
        const { offset, width } = tributaryAt(t, side);
        curve.getPointAt(t, center);
        for (let col = 0; col <= columns; col++) {
          const across = (2 * col) / columns - 1;
          const x = center.x - offset - across * width * 1.3;
          // Dip under the main surface at the join to avoid a hard end cap.
          positions.push(x, center.y - 0.09, center.z);
          longitudinal.push(t);
          acrossValues.push(across);
          uvs.push(col / columns, t);
          if (row === steps || col === columns) continue;
          const k = first + row * (columns + 1) + col;
          const next = k + columns + 1;
          indices.push(k, next, k + 1, next, next + 1, k + 1);
        }
      }
    }
  }

  // The translucent main channel draws last, hiding the ends of its inlets.
  const rowSize = crossSegments + 1;

  for (let row = 0; row < longitudinalSegments; row += 1) {
    for (let column = 0; column < crossSegments; column += 1) {
      const current = row * rowSize + column;
      const next = current + rowSize;

      indices.push(current, next, current + 1);
      indices.push(next, next + 1, current + 1);
    }
  }

  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute(
    "aLongitudinal",
    new BufferAttribute(new Float32Array(longitudinal), 1),
  );
  geometry.setAttribute(
    "aAcross",
    new BufferAttribute(new Float32Array(acrossValues), 1),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

export function createRiverSkirtGeometry(
  curve: CatmullRomCurve3,
  longitudinalSegments = RIVER_SEGMENTS,
) {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const longitudinal: number[] = [];
  const indices: number[] = [];

  const center = new Vector3();
  const top = new Vector3();
  const bottom = new Vector3();

  for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
    const side = sideIndex === 0 ? -1 : 1;
    const sideStart = sideIndex * (longitudinalSegments + 1) * 2;

    for (let row = 0; row <= longitudinalSegments; row += 1) {
      const progress = row / longitudinalSegments;
      curve.getPointAt(progress, center);
      const offset = getBankOffset(progress, side);
      const depth =
        0.045 +
        smootherStep((progress - 0.08) / 0.92) *
          Math.min(0.7, getRiverHalfWidth(progress) * 0.095);

      top.set(center.x - offset, center.y, center.z);
      top.y -= 0.004 + smootherStep(progress) * 0.035;
      bottom.copy(top);
      bottom.y -= depth;

      positions.push(top.x, top.y, top.z, bottom.x, bottom.y, bottom.z);
      uvs.push(0, progress, 1, progress);
      longitudinal.push(progress, progress);
    }

    for (let row = 0; row < longitudinalSegments; row += 1) {
      const current = sideStart + row * 2;
      const next = current + 2;

      if (side < 0) {
        indices.push(current, current + 1, next);
        indices.push(next, current + 1, next + 1);
      } else {
        indices.push(current, next, current + 1);
        indices.push(next, next + 1, current + 1);
      }
    }
  }

  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute(
    "aLongitudinal",
    new BufferAttribute(new Float32Array(longitudinal), 1),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

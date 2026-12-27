import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from "three";

// One tile shared by the clouds, the rock and the water. Bake the noise once,
// rather than evaluating seven octaves per pixel for every layer of mist.
export function createWeatherMap() {
  const size = 512;
  const field = new Float32Array(size * size);
  const ridges = new Float32Array(field.length);
  const data = new Uint8ClampedArray(field.length * 4);
  let seed = 141592;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (
    let scale = 8, amplitude = 0.55;
    scale <= size;
    scale *= 2, amplitude *= 0.55
  ) {
    const lattice = Float32Array.from(
      { length: scale * scale },
      () => random() - 0.5,
    );
    const step = scale / size;
    for (let y = 0; y < size; y++) {
      const ay = Math.floor(y * step);
      const row = ay * scale,
        nextRow = ((ay + 1) % scale) * scale;
      const v = y * step - ay;
      const sy = v * v * (3 - 2 * v);
      for (let x = 0; x < size; x++) {
        const ax = Math.floor(x * step),
          bx = (ax + 1) % scale;
        const u = x * step - ax;
        const sx = u * u * (3 - 2 * u);
        const a = lattice[row + ax] * (1 - sx) + lattice[row + bx] * sx;
        const b = lattice[nextRow + ax] * (1 - sx) + lattice[nextRow + bx] * sx;
        const n = a + sy * (b - a);
        const i = y * size + x;
        field[i] += n * amplitude;
        ridges[i] += (0.19 - Math.abs(n)) * amplitude;
        if (scale === 8) data[4 * i + 1] = (n + 0.5) * 255;
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    data[i * 4] = (0.5 + field[i] * 1.18) * 255;
    data[i * 4 + 2] = (0.5 + ridges[i] * 2) * 255;
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(new Uint8Array(data.buffer), size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

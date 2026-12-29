// Screen height of the estuary and the path of light through it. Terrain,
// the descending current and its reflection all use the same waterline.
export const passage = /* glsl */ `
  float seaLevel() {
    return mix(-.014,.512,smoothstep(.69,.921,uProgress));
  }

  float tideAxis(float aspect) {
    float small = 1.-smoothstep(.66,1.35,aspect);
    return mix(.67-.051*small,.659,smoothstep(.718,.874,uProgress));
  }

  float shoaling() {
    return smoothstep(.754,.802,uProgress);
  }
`;

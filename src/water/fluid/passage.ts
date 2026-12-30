// Screen height of the estuary and the path of light through it. Terrain,
// the descending current and its reflection all use the same waterline.
export const passage = /* glsl */ `
  float seaLevel() {
    return mix(-.014,.512,smoothstep(.69,.921,uProgress));
  }

  float tideAxis(float aspect) {
    float small = 1.-smoothstep(.66,1.35,aspect);
    return mix(.67-.051*small,.668-.076*small,smoothstep(.718,.89,uProgress));
  }

  // Continue the last bend of the stream over the shelf. Depth increases
  // towards the eye, so the wide, near turn ends on the diagonal beach.
  float tidePath(float aspect, float depth) {
    float bend = -.059*smoothstep(-.026,.097,depth)
                 +.116*smoothstep(.097,.225,depth)
                 -.203*smoothstep(.225,.427,depth);
    float span = min(1.43,1.65/aspect);
    return tideAxis(aspect)+span*bend*smoothstep(.767,.874,uProgress);
  }

  float shoaling() {
    return smoothstep(.754,.802,uProgress);
  }
`;

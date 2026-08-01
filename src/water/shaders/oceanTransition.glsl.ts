const oceanTransitionGlsl = /* glsl */ `
  float riverRevealCoverage(
    float revealFrontier,
    float journeyProgress,
    float longitudinal,
    float across
  ) {
    float oceanApproach = smoothstep(0.68, 0.84, journeyProgress);
    float frontierFeather = mix(0.13, 0.2, oceanApproach);
    float frontierWarp =
      sin(across * 4.7 + longitudinal * 29.0) * 0.028 +
      sin(across * 9.1 - longitudinal * 17.0) * 0.014;
    float warpedLongitudinal =
      longitudinal + frontierWarp * (1.0 - oceanApproach * 0.55);

    return
      (1.0 - smoothstep(
        revealFrontier - frontierFeather,
        revealFrontier,
        warpedLongitudinal
      )) *
      smoothstep(0.0, 0.004, longitudinal);
  }

  float riverToOceanBlend(
    float journeyProgress,
    float longitudinal,
    float themeMix
  ) {
    float transitionEnd = mix(0.84, 0.88, themeMix);
    float temporal = smoothstep(0.72, transitionEnd, journeyProgress);
    float downstream = smoothstep(0.42, 0.88, longitudinal);

    // The whole visible river softens as the camera lowers, while the
    // downstream tail leads the handoff into the sea.
    float wholeRiverHandoff = mix(0.94, 0.9, themeMix);
    return temporal * mix(wholeRiverHandoff, 1.0, downstream);
  }
`;

export default oceanTransitionGlsl;

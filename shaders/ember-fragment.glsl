// ============================================================
// EMBER PARTICLE — FRAGMENT SHADER
// Draws each point as a soft glowing disc. gl_PointCoord is the
// UV inside the point sprite: (0,0) top-left → (1,1) bottom-right.
// ============================================================

uniform vec3 uColor; // ember tint (gold by default)

varying float vAlpha;

void main() {
  // Distance from the centre of the sprite (0.0 centre → 0.707 corner)
  float d = distance(gl_PointCoord, vec2(0.5));

  // Soft radial falloff. pow() sharpens the hot core:
  //   d=0   → strength 1 (bright core)
  //   d=0.5 → strength 0 (transparent edge)
  float strength = pow(1.0 - smoothstep(0.0, 0.5, d), 2.0);

  // Push the core slightly past 1.0 so the Bloom pass picks embers up
  // and they visually "ignite".
  vec3 color = uColor * (0.6 + strength * 1.8);

  gl_FragColor = vec4(color, strength * vAlpha);

  // Standard three.js color-space handling (keeps output consistent
  // with the rest of the renderer's tone mapping).
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}

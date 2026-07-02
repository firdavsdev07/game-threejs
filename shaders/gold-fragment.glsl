// ============================================================
// MOLTEN GOLD — FRAGMENT SHADER
// Fakes "enchanted metal": a dark gold base, a fresnel rim that
// catches gold on one side and blue on the other, and slow
// fire-veins crawling across the surface.
//
// THEME TUNING — change these three uniforms from JS:
//   uColorBase — the metal's body color
//   uColorRim  — hot rim color (bloom feeds on this)
//   uColorCool — opposite rim tint (cool backlight)
// ============================================================

uniform float uTime;
uniform vec3 uColorBase;
uniform vec3 uColorRim;
uniform vec3 uColorCool;

varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vWorldPos;

void main() {
  vec3 normal = normalize(vNormal);
  vec3 viewDir = normalize(vViewDir);

  // --- Fresnel term --------------------------------------------------
  // dot(N, V) is 1 when the surface faces the camera and 0 at grazing
  // angles. (1 - dot) inverted gives a bright rim. pow() controls how
  // tight the rim hugs the silhouette (higher = thinner rim).
  float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.5);

  // --- Split the rim into warm/cool sides ----------------------------
  // Use the world-space x of the normal as a cheap "which side faces
  // the gold light vs the blue light" test, matching the two rim
  // lights placed in the JS scene.
  float side = smoothstep(-0.6, 0.6, normal.x);
  vec3 rimColor = mix(uColorCool, uColorRim, side);

  // --- Fire veins -----------------------------------------------------
  // Two moving sine fields multiplied together create bands that
  // intersect into vein-like hot spots. World position keeps the
  // pattern stable on the surface while uTime makes it crawl.
  float veins =
      sin(vWorldPos.x * 6.0 + uTime * 0.8) *
      sin(vWorldPos.y * 7.0 - uTime * 0.6) *
      sin(vWorldPos.z * 6.5 + uTime * 0.4);
  // Remap from [-1,1] to a sparse mask: only the strongest peaks glow.
  veins = smoothstep(0.55, 0.95, veins);

  // --- Composite -------------------------------------------------------
  // Base metal, then rim light, then veins pushed past 1.0 so the
  // Bloom pass makes them genuinely glow.
  vec3 color = uColorBase;
  color += rimColor * fresnel * 1.6;
  color += uColorRim * veins * 2.2;

  gl_FragColor = vec4(color, 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}

// ============================================================
// EMBER PARTICLE — VERTEX SHADER
// Each vertex is one floating ember/dust mote. We animate it
// entirely on the GPU: no per-frame JS updates to the buffer.
//
// Per-particle attributes (set once in JS):
//   aScale  — random size multiplier per ember
//   aSpeed  — random rise speed
//   aOffset — random phase so embers don't move in lockstep
// ============================================================

uniform float uTime;       // seconds since start (from JS clock)
uniform float uPixelRatio; // so point sizes match across DPI screens
uniform float uSize;       // global base size of embers

attribute float aScale;
attribute float aSpeed;
attribute float aOffset;

varying float vAlpha;

void main() {
  vec3 pos = position;

  // --- Rise: embers drift upward, wrapping with mod() ---------------
  // mod(t, range) - range/2 keeps y inside [-range/2, +range/2] forever.
  float range = 12.0;
  pos.y = mod(pos.y + uTime * aSpeed, range) - range * 0.5;

  // --- Sway: gentle sine-wave sideways drift, phase-offset ----------
  // Two different frequencies on x and z make the path feel organic
  // rather than a perfect circle.
  pos.x += sin(uTime * 0.4 + aOffset * 6.2831) * 0.35;
  pos.z += cos(uTime * 0.3 + aOffset * 6.2831) * 0.35;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // --- Perspective-correct point size --------------------------------
  // Dividing by -mvPosition.z shrinks distant embers (like real sprites).
  gl_PointSize = uSize * aScale * uPixelRatio * (1.0 / -mvPosition.z);

  // --- Fade near the top/bottom of the wrap range --------------------
  // smoothstep gives 1.0 in the middle of the column, 0.0 at the edges,
  // hiding the "teleport" when mod() wraps the ember back down.
  float edge = range * 0.5;
  vAlpha = smoothstep(edge, edge * 0.6, abs(pos.y));
}

// ============================================================
// MOLTEN GOLD — VERTEX SHADER
// Used by the procedural fallback model (and reusable for any
// mesh you want to look like enchanted metal). Passes the data
// the fragment shader needs for fresnel + flowing fire veins.
// ============================================================

uniform float uTime;

varying vec3 vNormal;    // world-space normal (for fresnel)
varying vec3 vViewDir;   // direction from surface point to camera
varying vec3 vWorldPos;  // world position (drives the vein pattern)

void main() {
  // Transform normal into world space (normalMatrix handles
  // rotation/scale of the model correctly).
  vNormal = normalize(normalMatrix * normal);

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;

  // cameraPosition is a built-in uniform three.js provides.
  vViewDir = normalize(cameraPosition - worldPos.xyz);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}

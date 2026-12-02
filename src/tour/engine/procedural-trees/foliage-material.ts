import * as THREE from "three";

// Dedicated materials for the volumetric crowns (clumps and instanced leaves). Colour is baked into vertex colours
// (and per-instance colours for leaves); the shader adds what vertices cannot carry:
//  - crown normals on both faces (no back-face flip), no specular (the low sun behind a crown would halo its rim);
//  - a cheap wrap / translucency term so the sunlit side glows a little and shaded sides do not go dead black;
//  - (clumps only) leaf-sized mottling from a 3D noise of the world position: a lumpy mass reads as leaves up close
//    without adding triangles or textures.
// If a newer three renames a chunk we patch, this module fails at load time (not silently).

const tint = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

function mustContain(text: string, part: string, where: string): void {
  if (!text.includes(part)) throw new Error(`volume foliage shader: "${part}" is not in ${where} (did three change?)`);
}

const FLIP = "normal *= faceDirection;";
const KEEP_NORMALS = (() => {
  mustContain(THREE.ShaderChunk.normal_fragment_begin, FLIP, "normal_fragment_begin");
  return THREE.ShaderChunk.normal_fragment_begin.replace(FLIP, "");
})();
for (const part of ["material.specularColor", "material.specularColorBlended", "material.specularF90"]) {
  mustContain(THREE.ShaderChunk.lights_physical_fragment, part, "lights_physical_fragment");
}
const NO_SPECULAR = "material.specularColor = vec3( 0.0 );\nmaterial.specularColorBlended = vec3( 0.0 );\nmaterial.specularF90 = 0.0;";

const wrapTerm = (strength: string) => `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  float wrap = clamp( dot( normal, directionalLights[ 0 ].direction ) * 0.5 + 0.5, 0.0, 1.0 );
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * ( wrap * wrap * ${strength} * RECIPROCAL_PI );
}
#endif`;

const NOISE_FN = `varying vec3 vVolPos;
float volHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float volNoise( vec3 x ) {
  vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( volHash( i ), volHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( volHash( i + vec3( 0, 1, 0 ) ), volHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( volHash( i + vec3( 0, 0, 1 ) ), volHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( volHash( i + vec3( 0, 1, 1 ) ), volHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;

/** Exported for tests: patches a three shader program source in place. */
export function volumeFoliageShader(shader: { vertexShader: string; fragmentShader: string }, mottle: boolean, bump = false): void {
  let f = shader.fragmentShader;
  // leaves (no mottle): instanced leaves face every which way, so lean their normals toward the sky: a leaf turned away
  // from the sun still takes sky light instead of going black, like the crown-lit normals baked into the clumps
  const leafSky = mottle ? "" : "\nnormal = normalize( normal + 0.8 * ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );";
  for (const part of ["#include <normal_fragment_begin>", "#include <lights_physical_fragment>", "#include <lights_fragment_end>", "#include <common>", "#include <color_fragment>"]) mustContain(f, part, "the fragment shader");
  f = f.replace("#include <normal_fragment_begin>", KEEP_NORMALS + leafSky)
    .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${NO_SPECULAR}`)
    .replace("#include <lights_fragment_end>", wrapTerm(mottle ? "0.3" : "0.6")); // leaves (thin, light) glow more than the lumpy masses
  if (mottle) {
    let v = shader.vertexShader;
    mustContain(v, "#include <begin_vertex>", "the vertex shader");
    mustContain(v, "#include <common>", "the vertex shader");
    v = v.replace("#include <common>", "#include <common>\nvarying vec3 vVolPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvVolPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    if (bump) mustContain(f, "#include <normal_fragment_maps>", "the fragment shader");
    f = f.replace("#include <common>", `#include <common>\n${NOISE_FN}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float m = 0.55 * volNoise( vVolPos * 33.0 ) + 0.45 * volNoise( vVolPos * 71.0 + 7.3 );
  diffuseColor.rgb *= 0.6 + 0.8 * m;
}`);
    if (bump) {
      // leaf-scale relief: tilt the normal by the world-space gradient of a 3D noise (central differences), so lit
      // surfaces break into small facets instead of one smooth lobe
      f = f.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{
  const float e = 0.012;
  vec3 q = vVolPos * 42.0;
  float h0 = volNoise( q );
  vec3 g = vec3( volNoise( q + vec3( e * 42.0, 0.0, 0.0 ) ) - h0, volNoise( q + vec3( 0.0, e * 42.0, 0.0 ) ) - h0, volNoise( q + vec3( 0.0, 0.0, e * 42.0 ) ) - h0 ) / ( e * 42.0 );
  vec3 gv = ( viewMatrix * vec4( g, 0.0 ) ).xyz;
  normal = normalize( normal - 0.07 * ( gv - dot( gv, normal ) * normal ) );
}`);
    }
    shader.vertexShader = v;
  }
  shader.fragmentShader = f;
}

export type VolumeMaterials = { clumps: THREE.MeshStandardMaterial; leaves: THREE.MeshStandardMaterial };

export function createVolumeMaterials(bump = true): VolumeMaterials {
  // tint (blue > 1): compensates the warm sunset light, like the other vegetation and plaster materials
  const base = { vertexColors: true, color: tint(0.8, 1, 1.5), roughness: 0.92 } as const;
  const clumps = new THREE.MeshStandardMaterial({ ...base });
  clumps.onBeforeCompile = (s) => volumeFoliageShader(s, true, bump);
  clumps.customProgramCacheKey = () => (bump ? "volume-clumps-bump" : "volume-clumps");
  const leaves = new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide });
  leaves.onBeforeCompile = (s) => volumeFoliageShader(s, false);
  leaves.customProgramCacheKey = () => "volume-leaves";
  return { clumps, leaves };
}

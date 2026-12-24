// Shell fur: one instanced draw renders the skin plus N progressively sparser layers.
// Strands bend with inertia (uSway), catch a rim light and are lighter at the tips.
import * as THREE from 'three';

export const furQuality = { layers: 16, creatures: 16 };

export function paint(geo, colorFn, furFn) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const colors = new Float32Array(p.count * 3), fur = new Float32Array(p.count), seed = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    nn.fromBufferAttribute(n, i);
    colorFn(c, v, nn);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    fur[i] = furFn ? furFn(v, nn) : 1;
    seed[i * 3] = v.x; seed[i * 3 + 1] = v.y; seed[i * 3 + 2] = v.z;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aFur', new THREE.BufferAttribute(fur, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  return geo;
}

export function furMesh(geo, { length = 0.07, density = 34, rim = 0xffc27a, rimPower = 0.55, layers = furQuality.layers } = {}) {
  const g = new THREE.BufferGeometry();
  g.index = geo.index;
  for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
  const layer = new Float32Array(layers + 1);
  for (let i = 0; i <= layers; i++) layer[i] = i / layers;
  g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(layer, 1));

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  const uniforms = {
    uFurLen: { value: length }, uDensity: { value: density }, uSway: { value: new THREE.Vector3() },
    uRim: { value: new THREE.Color(rim) }, uRimPower: { value: rimPower }, uTint: { value: new THREE.Color(0, 0, 0) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute float aLayer, aFur; attribute vec3 aSeed; uniform float uFurLen; uniform vec3 uSway;
      varying float vLayer; varying vec3 vSeed;\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLayer = aLayer; vSeed = aSeed;
      transformed += normalize(objectNormal) * uFurLen * aFur * aLayer;
      transformed += uSway * aLayer * aLayer * aFur;`);
    shader.fragmentShader = `uniform float uDensity, uRimPower; uniform vec3 uRim, uTint; varying float vLayer; varying vec3 vSeed;
      float furHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n`
      + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vLayer > 0.001) {
            vec3 cp = mat3(0.00, -0.80, -0.60, 0.80, 0.36, -0.48, 0.60, -0.48, 0.64) * vSeed * uDensity * 1.18;
            vec3 cell = floor(cp);
            float h = furHash(cell);
            vec3 jit = vec3(furHash(cell + 7.1), furHash(cell + 13.7), furHash(cell + 29.3)) - 0.5;
            float d = length(fract(cp) - 0.5 - jit * 0.45);
            if (d > (1.0 - vLayer * 0.6) * 0.86 || h < vLayer * 0.5) discard;
            diffuseColor.rgb *= 0.9 + 0.2 * h;
          }
          diffuseColor.rgb *= 0.78 + 0.36 * vLayer;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
          totalEmissiveRadiance += uRim * rimF * rimF * rimF * uRimPower * (0.35 + 0.65 * vLayer);
          totalEmissiveRadiance += diffuseColor.rgb * 0.13 + uTint;`);
  };
  mat.customProgramCacheKey = () => 'shell-fur';

  const mesh = new THREE.InstancedMesh(g, mat, layers + 1);
  const m = new THREE.Matrix4();
  for (let i = 0; i <= layers; i++) mesh.setMatrixAt(i, m);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  // Shadows across dozens of fur shells cost a lot, so only the high setting pays for them.
  mesh.receiveShadow = furQuality.layers > 8;
  // The shadow only needs the skin layer; skip the shells in that pass.
  mesh.onBeforeShadow = () => { mesh.count = 1; };
  mesh.onAfterShadow = () => { mesh.count = layers + 1; };
  mesh.userData.fur = uniforms;
  return mesh;
}

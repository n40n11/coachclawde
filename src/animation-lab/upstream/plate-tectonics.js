import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 6, 18);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const R = 6.0;
        const golden = 1.6180339887;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            const theta = 2.0 * Math.PI * i / golden;
            const phi = Math.acos(1.0 - 2.0 * (i + 0.5) / PARTICLE_COUNT);
            data[idx] = R * Math.sin(phi) * Math.cos(theta);
            data[idx + 1] = R * Math.cos(phi);
            data[idx + 2] = R * Math.sin(phi) * Math.sin(theta);
            data[idx + 3] = 0;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uDt;
      uniform float uSpeed;
      uniform float uFrame;
      uniform float uTime;

      #define PI 3.14159265359

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);
        vec3 p = pos.xyz;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;
        float golden = 1.6180339887;

        float t = uTime;
        float dt = uDt * uSpeed;

        float R = 6.0;

        // Fixed position on sphere
        float theta = 2.0 * PI * idx / golden;
        float phi = acos(1.0 - 2.0 * (idx + 0.5) / total);

        float x = R * sin(phi) * cos(theta);
        float y = R * cos(phi);
        float z = R * sin(phi) * sin(theta);

        // Assign to one of 8 plates based on position
        // Use Voronoi-like assignment: 8 plate centers
        float minDist = 1e10;
        float plateIdx = 0.0;
        vec3 plateVel = vec3(0.0);

        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          // Plate centers (fixed on sphere)
          float pTheta = fi * 0.785 + 0.3;
          float pPhi = 0.5 + sin(fi * 1.3) * 0.8;
          vec3 center = R * vec3(sin(pPhi)*cos(pTheta), cos(pPhi), sin(pPhi)*sin(pTheta));

          float d = length(vec3(x,y,z) - center);
          if (d < minDist) {
            minDist = d;
            plateIdx = fi;

            // Each plate has a drift velocity (tangent to sphere)
            float vAngle = fi * 0.9 + t * 0.02;
            float vSpeed = 0.3 + sin(fi * 2.1) * 0.15;
            vec3 radial = normalize(vec3(x,y,z));
            vec3 north = vec3(0.0, 1.0, 0.0);
            vec3 east = normalize(cross(north, radial));
            vec3 northTangent = cross(radial, east);
            plateVel = (east * cos(vAngle) + northTangent * sin(vAngle)) * vSpeed;
          }
        }

        // Apply plate drift
        x += plateVel.x * 0.016;
        y += plateVel.y * 0.016;
        z += plateVel.z * 0.016;

        // Re-project to sphere surface
        float r = length(vec3(x, y, z));
        x *= R / r;
        y *= R / r;
        z *= R / r;

        // Boundary effects: particles near plate boundaries get displaced
        // (subduction = pushed inward, ridges = pushed outward)
        float boundaryDist = minDist;
        float boundaryEffect = smoothstep(2.0, 0.5, boundaryDist);
        float radialDisp = boundaryEffect * sin(t * 0.5 + plateIdx * 1.5) * 0.3;
        float rNew = R + radialDisp;
        vec3 norm = normalize(vec3(x, y, z));
        x = norm.x * rNew;
        y = norm.y * rNew;
        z = norm.z * rNew;

        vec3 finalPos = vec3(x, y, z);

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - finalPos;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          finalPos += toMouse * mouseForce * dt;
        }

        // Noise perturbation
        vec2 seed = uv * 1000.0 + uFrame;
        finalPos.x += (hash(seed) - 0.5) * 0.015;
        finalPos.y += (hash(seed + 100.0) - 0.5) * 0.015;
        finalPos.z += (hash(seed + 200.0) - 0.5) * 0.015;

        gl_FragColor = vec4(finalPos, plateIdx / 8.0);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.03 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uMouse = { value: new THREE.Vector3(0, 0, -1000) };
    posVar.material.uniforms.uMouseActive = { value: 0.0 };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null)
        throw new Error(err);
    const vertexShader = `
      uniform sampler2D uPositionTexture;
      uniform float uHueShift;
      uniform float uPointSize;
      uniform float uScale;
      attribute vec2 aTexCoord;
      varying vec3 vColor;

      vec3 hsl2rgb(float h, float s, float l) {
        float c = (1.0 - abs(2.0 * l - 1.0)) * s;
        float h6 = h * 6.0;
        float x = c * (1.0 - abs(mod(h6, 2.0) - 1.0));
        float m = l - c * 0.5;
        vec3 rgb;
        if (h6 < 1.0) rgb = vec3(c, x, 0.0);
        else if (h6 < 2.0) rgb = vec3(x, c, 0.0);
        else if (h6 < 3.0) rgb = vec3(0.0, c, x);
        else if (h6 < 4.0) rgb = vec3(0.0, x, c);
        else if (h6 < 5.0) rgb = vec3(x, 0.0, c);
        else rgb = vec3(c, 0.0, x);
        return rgb + m;
      }

      void main() {
        vec4 posData = texture2D(uPositionTexture, aTexCoord);
        vec3 pos = posData.xyz * uScale;
        float plateIdx = posData.w * 8.0;

        // Compute boundary brightness from distance to sphere surface
        float r = length(posData.xyz);
        float boundaryEffect = abs(r - 6.0) / 0.3;
        boundaryEffect = clamp(boundaryEffect, 0.0, 1.0);

        // Color: plate index — 8 distinct earth-tone colors
        float hue = fract(plateIdx * 0.125 * 0.6 + 0.05 + uHueShift);
        float saturation = 0.5;
        float lightness = 0.12 + boundaryEffect * 0.2;

        vColor = hsl2rgb(hue, saturation, lightness);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (55.0 / -mvPosition.z);
        gl_PointSize = max(gl_PointSize, 0.3);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;
    const fragmentShader = `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        // Soft gaussian falloff with bright core
        float glow = exp(-d * d * 3.0);
        float core = exp(-d * d * 12.0);
        float alpha = (glow * 0.15 + core * 0.3);
        // Slight color boost at core (hotter center)
        vec3 col = vColor + core * 0.15;
        gl_FragColor = vec4(col, alpha);
      }
    `;
    const geometry = new THREE.BufferGeometry();
    const texCoords = new Float32Array(PARTICLE_COUNT * 2);
    for (let j = 0; j < WIDTH; j++) {
        for (let i = 0; i < WIDTH; i++) {
            const idx = (j * WIDTH + i) * 2;
            texCoords[idx] = (i + 0.5) / WIDTH;
            texCoords[idx + 1] = (j + 0.5) / WIDTH;
        }
    }
    const dummyPositions = new Float32Array(PARTICLE_COUNT * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(dummyPositions, 3));
    geometry.setAttribute('aTexCoord', new THREE.BufferAttribute(texCoords, 2));
    const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
            uPositionTexture: { value: null },
            uHueShift: { value: 0.0 },
            uPointSize: { value: 1.0 },
            uScale: { value: 1.2 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    const pivot = new THREE.Group();
    pivot.add(points);
    scene.add(pivot);
    const { speedSlider, sizeSlider, hueSlider } = scope;
    const mouse = new THREE.Vector2();
    const mouse3D = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    let mouseActive = false;
    scope.listen('mousemove', (e) => {
        mouse.x = (e.offsetX / scope.width) * 2 - 1;
        mouse.y = -(e.offsetY / scope.height) * 2 + 1;
        mouseActive = true;
        raycaster.setFromCamera(mouse, camera);
        mouse3D.copy(raycaster.ray.direction).multiplyScalar(15).add(camera.position);
    });
    scope.listen('mouseleave', () => { mouseActive = false; });
    function advance(now, delta) {
        posVar.material.uniforms.uSpeed.value = parseFloat(speedSlider.value);
        posVar.material.uniforms.uFrame.value += 1.0;
        posVar.material.uniforms.uTime.value += 0.016 * parseFloat(speedSlider.value);
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        if (mouseActive) {
            posVar.material.uniforms.uMouse.value.copy(mouse3D);
            posVar.material.uniforms.uMouseActive.value = 1.0;
        }
        else {
            posVar.material.uniforms.uMouseActive.value *= 0.95;
        }
        gpuCompute.compute();
        material.uniforms.uPositionTexture.value =
            gpuCompute.getCurrentRenderTarget(posVar).texture;
        pivot.rotation.x += 0.0008;
        orbitControls.update();
    }
    return { scene, camera, points, orbitControls, advance };
}

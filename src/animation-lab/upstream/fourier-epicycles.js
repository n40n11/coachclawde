import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 18);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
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

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;
        float golden = 1.6180339887;

        float t = uTime * uSpeed;

        // Split: 70% trace particles (the drawn curve), 30% epicycle circles
        float traceFrac = 0.7;
        bool isTrace = idx < total * traceFrac;

        if (isTrace) {
          // Trace particle: follows the tip of the last epicycle
          float traceIdx = idx;
          float traceTotal = total * traceFrac;

          // Each trace particle shows a different moment in time (trail)
          float trailT = t - (traceIdx / traceTotal) * 4.0; // 4 seconds of trail

          // Number of epicycles (increases over time, cycles 3-15)
          float numEpicycles = 3.0 + mod(t * 0.3, 12.0);

          // Sum of rotating circles
          float x = 0.0, y = 0.0;
          for (int n = 1; n <= 15; n++) {
            if (float(n) > numEpicycles) break;
            float fn = float(n);
            // Fourier coefficients for an interesting shape
            float radius = 3.0 / fn; // amplitude decreases with frequency
            float freq = fn; // frequency
            float phase = fn * 0.5; // phase offset

            // Alternate between sin and cos terms for complex shapes
            if (n % 2 == 1) {
              x += radius * cos(freq * trailT + phase);
              y += radius * sin(freq * trailT + phase);
            } else {
              x += radius * 0.7 * sin(freq * trailT * 1.3 + phase);
              y += radius * 0.7 * cos(freq * trailT * 0.8 + phase);
            }
          }

          // Slight z from trail position (older = further back)
          float trailAge = (traceIdx / traceTotal);
          float z = trailAge * 2.0 - 1.0;

          gl_FragColor = vec4(x, y, z, trailAge);
        } else {
          // Epicycle circle particles: show the rotating circles
          float circIdx = idx - total * traceFrac;
          float circTotal = total * (1.0 - traceFrac);

          float numEpicycles = 3.0 + mod(t * 0.3, 12.0);
          float perCircle = circTotal / min(numEpicycles, 15.0);
          float whichCircle = floor(circIdx / perCircle);
          float alongCircle = mod(circIdx, perCircle) / perCircle;

          if (whichCircle >= numEpicycles) {
            gl_FragColor = vec4(0.0, -100.0, 0.0, 0.0);
            return;
          }

          // Compute center of this epicycle (sum of all previous ones)
          float cx = 0.0, cy = 0.0;
          for (int n = 1; n <= 15; n++) {
            if (float(n) > whichCircle) break;
            float fn = float(n);
            float radius = 3.0 / fn;
            float freq = fn;
            float phase = fn * 0.5;
            if (n % 2 == 1) {
              cx += radius * cos(freq * t + phase);
              cy += radius * sin(freq * t + phase);
            } else {
              cx += radius * 0.7 * sin(freq * t * 1.3 + phase);
              cy += radius * 0.7 * cos(freq * t * 0.8 + phase);
            }
          }

          // Draw circle at this center
          float fn = whichCircle + 1.0;
          float radius = 3.0 / fn;
          if (int(whichCircle + 1.0) % 2 == 0) radius *= 0.7;
          float angle = alongCircle * 2.0 * PI;

          float x = cx + radius * cos(angle);
          float y = cy + radius * sin(angle);
          float z = 0.0;

          gl_FragColor = vec4(x, y, z, -1.0); // negative w = circle particle
        }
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
        float w = posData.w;

        float hue, saturation, lightness;

        if (w < 0.0) {
          // Circle particles: dim white outlines
          hue = 0.0;
          saturation = 0.0;
          lightness = 0.08;
        } else {
          // Trace particles: rainbow by trail age
          float trailAge = w;
          hue = fract(trailAge * 0.8 + uHueShift);
          saturation = 0.7;
          lightness = 0.12 + (1.0 - trailAge) * 0.25;
        }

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
        float alpha = glow * 0.18 + core * 0.3;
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
            uScale: { value: 1.5 },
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

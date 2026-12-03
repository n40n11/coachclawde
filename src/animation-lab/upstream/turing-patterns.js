import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 22);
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
        const goldenRatio = (1.0 + Math.sqrt(5.0)) / 2.0;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            const theta = 2.0 * Math.PI * i / goldenRatio;
            const phi = Math.acos(1.0 - 2.0 * (i + 0.5) / PARTICLE_COUNT);
            data[idx] = R * Math.sin(phi) * Math.cos(theta);
            data[idx + 1] = R * Math.sin(phi) * Math.sin(theta);
            data[idx + 2] = R * Math.cos(phi);
            data[idx + 3] = 0;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uTime;
      uniform float uSpeed;
      uniform float uFrame;

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      // Approximate Turing pattern using layered spherical harmonics
      float turingField(vec3 p, float t) {
        // Multiple frequency bands to create spot/stripe patterns
        float f = 0.0;
        f += sin(4.0 * p.x + t * 0.2) * sin(4.0 * p.y) * cos(4.0 * p.z);
        f += 0.5 * cos(6.0 * p.y + t * 0.15) * sin(6.0 * p.z) * cos(6.0 * p.x + t * 0.1);
        f += 0.3 * sin(8.0 * p.z + t * 0.25) * cos(8.0 * p.x) * sin(8.0 * p.y - t * 0.12);
        f += 0.2 * cos(10.0 * p.x - t * 0.18) * sin(10.0 * p.y + t * 0.08) * cos(10.0 * p.z);
        // Threshold to create spots
        return smoothstep(-0.3, 0.5, f);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);
        vec3 p = pos.xyz;

        float t = uTime * uSpeed;
        float R = 6.0;

        // Current position on sphere
        float r = length(p);
        vec3 pNorm = p / (r + 0.001);

        // Compute Turing field gradient on sphere (for drift)
        float eps = 0.02;
        vec3 dx = vec3(eps, 0, 0);
        vec3 dy = vec3(0, eps, 0);
        vec3 dz = vec3(0, 0, eps);

        float fx = turingField(pNorm + dx, t) - turingField(pNorm - dx, t);
        float fy = turingField(pNorm + dy, t) - turingField(pNorm - dy, t);
        float fz = turingField(pNorm + dz, t) - turingField(pNorm - dz, t);

        vec3 grad = vec3(fx, fy, fz) / (2.0 * eps);

        // Project gradient tangent to sphere
        vec3 tangentGrad = grad - dot(grad, pNorm) * pNorm;

        // Drift along gradient (toward high concentration)
        float dt = 0.003 * uSpeed;
        p += tangentGrad * dt;

        // Add noise
        vec2 seed = uv * 1000.0 + uFrame;
        p.x += (hash(seed) - 0.5) * 0.003;
        p.y += (hash(seed + 100.0) - 0.5) * 0.003;
        p.z += (hash(seed + 200.0) - 0.5) * 0.003;

        // Re-project to sphere
        p = normalize(p) * R;

        float field = turingField(normalize(p), t);

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - vec3(x, y, z);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
          z += toMouse.z * mouseForce * dt;
        }

        gl_FragColor = vec4(p, field);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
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
        float field = posData.w;

        // Color: field value creates leopard-spot look
        // High field (spots): warm orange/amber (hue 0.08), bright
        // Low field (gaps): deep blue/purple (hue 0.7), dark
        float hue = fract(mix(0.7, 0.08, field) + uHueShift);
        float saturation = 0.85;
        float lightness = 0.08 + field * 0.3;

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
            uPointSize: { value: 1.5 },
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
        posVar.material.uniforms.uTime.value += 0.016;
        posVar.material.uniforms.uFrame.value += 1.0;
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

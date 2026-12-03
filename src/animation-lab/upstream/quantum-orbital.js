import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 20);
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
            data[idx] = (Math.random() * 2.0 - 1.0) * 5.0;
            data[idx + 1] = (Math.random() * 2.0 - 1.0) * 5.0;
            data[idx + 2] = (Math.random() * 2.0 - 1.0) * 5.0;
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

        // Distribute particles in 3D using hash
        float h1 = fract(idx * golden);
        float h2 = fract(idx * golden * golden);
        float h3 = fract(idx * golden * golden * golden);

        // Spherical coordinates (uniform in solid angle, exponential in r)
        float theta = acos(2.0 * h1 - 1.0);
        float phi = h2 * 2.0 * PI;
        float rMax = 8.0;
        // Exponential distribution biased toward center (like orbital)
        float r = -log(1.0 - h3 * 0.99) * 2.0;
        r = min(r, rMax);

        // Morph between orbitals
        float morphTime = mod(uTime * 0.15 * uSpeed, 4.0);

        // Orbital shapes modulate the radius
        float cosTheta = cos(theta);
        float sinTheta = sin(theta);

        // 1s orbital: spherical (just exp(-r))
        float psi_1s = 1.0;

        // 2p orbital: cos(theta) * r * exp(-r/2) — dumbbell shape
        float psi_2p = abs(cosTheta) * r * 0.5;

        // 3d orbital: (3cos²θ - 1) * r² — cloverleaf
        float psi_3d = abs(3.0 * cosTheta * cosTheta - 1.0) * r * r * 0.05;

        // 2p_xy: sin(theta)cos(phi) — horizontal dumbbell
        float psi_2pxy = abs(sinTheta * cos(phi)) * r * 0.5;

        // Blend weights
        float w1 = max(0.0, 1.0 - abs(morphTime - 0.0)) + max(0.0, 1.0 - abs(morphTime - 4.0));
        float w2 = max(0.0, 1.0 - abs(morphTime - 1.0));
        float w3 = max(0.0, 1.0 - abs(morphTime - 2.0));
        float w4 = max(0.0, 1.0 - abs(morphTime - 3.0));
        float wTotal = w1 + w2 + w3 + w4 + 0.001;

        // Modulated radius
        float orbitalMod = (psi_1s * w1 + psi_2p * w2 + psi_3d * w3 + psi_2pxy * w4) / wTotal;
        float finalR = r * (0.3 + orbitalMod * 0.7);

        float x = finalR * sinTheta * cos(phi);
        float y = finalR * cosTheta;
        float z = finalR * sinTheta * sin(phi);

        // Scale
        x *= 1.0; y *= 1.0; z *= 1.0;

        // Mouse attraction
        vec3 p = vec3(x, y, z);
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - p;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          p += toMouse * mouseForce * uDt * uSpeed;
        }

        float density = orbitalMod;
        gl_FragColor = vec4(p, morphTime);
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
        float morphTime = posData.w;

        // Color based on morph phase:
        // 1s=cyan(0.5), 2p=magenta(0.83), 3d=gold(0.12), 2pxy=green(0.33)
        float w1 = max(0.0, 1.0 - abs(morphTime - 0.0)) + max(0.0, 1.0 - abs(morphTime - 4.0));
        float w2 = max(0.0, 1.0 - abs(morphTime - 1.0));
        float w3 = max(0.0, 1.0 - abs(morphTime - 2.0));
        float w4 = max(0.0, 1.0 - abs(morphTime - 3.0));
        float wTotal = w1 + w2 + w3 + w4 + 0.001;

        float hue = (0.5 * w1 + 0.83 * w2 + 0.12 * w3 + 0.33 * w4) / wTotal;
        hue = fract(hue + uHueShift);

        // Density-based lightness: particles near center are brighter
        float dist = length(pos);
        float lightness = 0.12 + 0.2 * exp(-dist * 0.15);
        float saturation = 0.6;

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

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 8, 20);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function initSeedData(tex) {
        const data = tex.image.data;
        const NUM_ARMS = 4;
        function pseudoRandom(seed) {
            let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
            return x - Math.floor(x);
        }
        function gaussianLike(seed) {
            let sum = 0;
            for (let k = 0; k < 6; k++) {
                sum += pseudoRandom(seed + k * 73.13);
            }
            return (sum / 6.0 - 0.5) * 2.0;
        }
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const t = i / PARTICLE_COUNT;
            const armId = i % NUM_ARMS;
            const armOffset = armId * (Math.PI / 2.0);
            const armAngle = t * 2.0 * Math.PI * 3.0 + armOffset;
            const radius = Math.sqrt(t) * 8.0;
            const height = gaussianLike(i * 1.7) * 0.3 / (1.0 + radius * 0.5);
            const idx = i * 4;
            data[idx] = armAngle;
            data[idx + 1] = radius;
            data[idx + 2] = height;
            data[idx + 3] = t;
        }
    }
    initSeedData(posTex0);
    const positionShader = `
      uniform float uTime;
      uniform float uSpeed;
      uniform sampler2D uSeedTexture;

      // Simple GPU-friendly hash noise
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 seed = texture2D(uSeedTexture, uv);

        float armAngle = seed.x;
        float radius = seed.y;
        float height = seed.z;
        float particleIndex = seed.w;

        // Animate time with speed multiplier
        float t = uTime * uSpeed;

        // Differential rotation: inner particles spin faster
        float angle = armAngle + t * 0.1 / (1.0 + radius * 0.3);

        // Convert polar to Cartesian
        float x = radius * cos(angle);
        float y = height;
        float z = radius * sin(angle);

        // Add subtle noise wobble
        float wobbleX = (hash(uv * 100.0 + t * 0.3) - 0.5) * 0.08;
        float wobbleY = (hash(uv * 200.0 + t * 0.2) - 0.5) * 0.04;
        float wobbleZ = (hash(uv * 300.0 + t * 0.25) - 0.5) * 0.08;

        x += wobbleX;
        y += wobbleY;
        z += wobbleZ;

        gl_FragColor = vec4(x, y, z, radius);
      }
    `;
    const seedData = new Float32Array(posTex0.image.data);
    const seedTexture = new THREE.DataTexture(seedData, WIDTH, WIDTH, THREE.RGBAFormat, THREE.FloatType);
    seedTexture.needsUpdate = true;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uSeedTexture = { value: seedTexture };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null) {
        throw new Error(err);
    }
    const vertexShader = `
      uniform vec3 uMouseWorld;
      uniform float uMouseStrength;
      uniform sampler2D uPositionTexture;
      uniform sampler2D uSeedTexture;
      uniform float uHueShift;
      uniform float uPointSize;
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
        vec4 seedVal = texture2D(uSeedTexture, aTexCoord);

        float x = posData.x;
        float y = posData.y;
        float z = posData.z;
        float radius = posData.w;

        float height = seedVal.z;

        vec3 pos = vec3(x, y, z);
        // Mouse displacement
        vec3 toM = uMouseWorld - pos;
        float mDist = length(toM);
        pos += toM * uMouseStrength * 0.5 / (mDist * mDist + 2.0);

        // Color: hue from radius (warm yellow/white center -> blue outer arms)
        // Center (radius~0): hue ~0.12 (warm yellow), outer (radius~8): hue ~0.6 (blue)
        float hue = fract(mix(0.12, 0.6, clamp(radius / 8.0, 0.0, 1.0)) + uHueShift);
        float saturation = 0.6;
        // Lightness from proximity to disk plane + radius-based brightness
        float diskProximity = exp(-abs(height) * 5.0);
        float lightness = (0.15 + 0.2 * exp(-radius * 0.3)) * diskProximity;

        vColor = hsl2rgb(hue, saturation, lightness);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (80.0 / -mvPosition.z);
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
            uMouseWorld: { value: new THREE.Vector3(0, 0, -1000) },
            uMouseStrength: { value: 0.0 },
            uPositionTexture: { value: null },
            uSeedTexture: { value: seedTexture },
            uHueShift: { value: 0.0 },
            uPointSize: { value: 1.0 },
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
        posVar.material.uniforms.uTime.value = now * 0.001;
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        if (mouseActive) {
            material.uniforms.uMouseWorld.value.copy(mouse3D);
            material.uniforms.uMouseStrength.value = 1.0;
        }
        else {
            material.uniforms.uMouseStrength.value *= 0.95;
        }
        gpuCompute.compute();
        material.uniforms.uPositionTexture.value =
            gpuCompute.getCurrentRenderTarget(posVar).texture;
        pivot.rotation.x += 0.0008;
        orbitControls.update();
    }
    return { scene, camera, points, orbitControls, advance };
}

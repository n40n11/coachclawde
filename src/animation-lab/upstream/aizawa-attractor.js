import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 12);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    const A = 0.95, B = 0.7, C = 0.6, D = 3.5, E = 0.25, F = 0.1;
    function aizawa(x, y, z) {
        const dx = (z - B) * x - D * y;
        const dy = D * x + (z - B) * y;
        const dz = C + A * z - (z * z * z) / 3.0 - (x * x + y * y) * (1.0 + E * z) + F * z * x * x * x;
        return [dx, dy, dz];
    }
    function seedTexture(tex) {
        const data = tex.image.data;
        const DT = 0.005;
        const NUM_TRAILS = 128;
        const PER_TRAIL = Math.floor(PARTICLE_COUNT / NUM_TRAILS);
        for (let trail = 0; trail < NUM_TRAILS; trail++) {
            const angle = (trail / NUM_TRAILS) * Math.PI * 2;
            const r = 0.1 + (trail % 7) * 0.05;
            let x = r * Math.cos(angle);
            let y = r * Math.sin(angle);
            let z = (trail % 13) * 0.15 - 0.5;
            for (let w = 0; w < 500; w++) {
                const [dx, dy, dz] = aizawa(x, y, z);
                x += dx * DT;
                y += dy * DT;
                z += dz * DT;
            }
            for (let j = 0; j < PER_TRAIL; j++) {
                const i = trail * PER_TRAIL + j;
                if (i >= PARTICLE_COUNT)
                    break;
                const steps = 2 + Math.floor(j * 0.15);
                for (let s = 0; s < steps; s++) {
                    const [k1x, k1y, k1z] = aizawa(x, y, z);
                    const [k2x, k2y, k2z] = aizawa(x + k1x * DT * 0.5, y + k1y * DT * 0.5, z + k1z * DT * 0.5);
                    const [k3x, k3y, k3z] = aizawa(x + k2x * DT * 0.5, y + k2y * DT * 0.5, z + k2z * DT * 0.5);
                    const [k4x, k4y, k4z] = aizawa(x + k3x * DT, y + k3y * DT, z + k3z * DT);
                    x += (k1x + 2 * k2x + 2 * k3x + k4x) * DT / 6;
                    y += (k1y + 2 * k2y + 2 * k3y + k4y) * DT / 6;
                    z += (k1z + 2 * k2z + 2 * k3z + k4z) * DT / 6;
                }
                const idx = i * 4;
                data[idx] = x;
                data[idx + 1] = y;
                data[idx + 2] = z;
                data[idx + 3] = 0;
            }
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uDt;
      uniform float uSpeed;
      uniform float uFrame;

      // Simple GPU-friendly hash noise
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise(vec2 p) {
        return hash(p) * 2.0 - 1.0; // range [-1, 1]
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);

        float x = pos.x;
        float y = pos.y;
        float z = pos.z;

        // Aizawa parameters
        float a = 0.95;
        float b = 0.7;
        float c = 0.6;
        float d = 3.5;
        float e = 0.25;
        float f = 0.1;

        float dt = uDt * uSpeed;

        // Aizawa equations with RK2 (midpoint method) for stability
        float dx1 = (z - b) * x - d * y;
        float dy1 = d * x + (z - b) * y;
        float dz1 = c + a * z - (z * z * z) / 3.0 - (x * x + y * y) * (1.0 + e * z) + f * z * x * x * x;

        float mx = x + dx1 * dt * 0.5;
        float my = y + dy1 * dt * 0.5;
        float mz = z + dz1 * dt * 0.5;

        float dx2 = (mz - b) * mx - d * my;
        float dy2 = d * mx + (mz - b) * my;
        float dz2 = c + a * mz - (mz * mz * mz) / 3.0 - (mx * mx + my * my) * (1.0 + e * mz) + f * mz * mx * mx * mx;

        // Add subtle noise perturbation to prevent trajectory collapse
        vec2 seed = uv * 1000.0 + uFrame;
        float nx = noise(seed) * 0.015;
        float ny = noise(seed + 100.0) * 0.015;
        float nz = noise(seed + 200.0) * 0.015;

        x += dx2 * dt + nx;
        y += dy2 * dt + ny;
        z += dz2 * dt + nz;

        // Store velocity magnitude in .w for coloring
        float speed = length(vec3(dx1, dy1, dz1));

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - vec3(x, y, z);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
          z += toMouse.z * mouseForce * dt;
        }


        gl_FragColor = vec4(x, y, z, speed);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.005 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
    posVar.material.uniforms.uMouse = { value: new THREE.Vector3(0, 0, -1000) };
    posVar.material.uniforms.uMouseActive = { value: 0.0 };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null) {
        throw new Error(err);
    }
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
        float x = posData.x;
        float y = posData.y;
        float z = posData.z;
        float speed = posData.w;

        // Scale to fill screen (Aizawa is smaller than Lorenz)
        vec3 pos = vec3(x, y, z) * uScale;

        // Color: z-coordinate -> hue (maps shell layers), speed -> brightness
        float zNorm = (z + 1.0) / 2.5; // Aizawa z roughly in [-0.5, 2.0]
        float hue = fract(zNorm * 0.7 + uHueShift);
        float saturation = 0.9;
        float lightness = 0.1 + min(speed / 8.0, 0.28);

        vColor = hsl2rgb(hue, saturation, lightness);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (55.0 / -mvPosition.z);
        gl_PointSize = max(gl_PointSize, 0.2);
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
            uScale: { value: 3.0 },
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

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 2, 45);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const A = 14, B = 43, C = -1, D = 16, E = 4, DT = 0.0008;
        const NUM_TRAILS = 64;
        const PER_TRAIL = Math.floor(PARTICLE_COUNT / NUM_TRAILS);
        for (let trail = 0; trail < NUM_TRAILS; trail++) {
            let x = 1.0 + trail * 0.02 * Math.sin(trail * 0.7);
            let y = 1.0 + trail * 0.015 * Math.cos(trail * 1.1);
            let z = 1.0 + trail * 0.01 * Math.sin(trail * 0.5);
            for (let j = 0; j < PER_TRAIL; j++) {
                const i = trail * PER_TRAIL + j;
                if (i >= PARTICLE_COUNT)
                    break;
                const steps = 3 + Math.floor(j * 0.3);
                for (let s = 0; s < steps; s++) {
                    const dx1 = A * (y - x) + E * y * z;
                    const dy1 = C * x + D * y - x * z;
                    const dz1 = -B * z + x * y;
                    const x2 = x + dx1 * DT * 0.5, y2 = y + dy1 * DT * 0.5, z2 = z + dz1 * DT * 0.5;
                    const dx2 = A * (y2 - x2) + E * y2 * z2;
                    const dy2 = C * x2 + D * y2 - x2 * z2;
                    const dz2 = -B * z2 + x2 * y2;
                    const x3 = x + dx2 * DT * 0.5, y3 = y + dy2 * DT * 0.5, z3 = z + dz2 * DT * 0.5;
                    const dx3 = A * (y3 - x3) + E * y3 * z3;
                    const dy3 = C * x3 + D * y3 - x3 * z3;
                    const dz3 = -B * z3 + x3 * y3;
                    const x4 = x + dx3 * DT, y4 = y + dy3 * DT, z4 = z + dz3 * DT;
                    const dx4 = A * (y4 - x4) + E * y4 * z4;
                    const dy4 = C * x4 + D * y4 - x4 * z4;
                    const dz4 = -B * z4 + x4 * y4;
                    x += (dx1 + 2.0 * dx2 + 2.0 * dx3 + dx4) * DT / 6.0;
                    y += (dy1 + 2.0 * dy2 + 2.0 * dy3 + dy4) * DT / 6.0;
                    z += (dz1 + 2.0 * dz2 + 2.0 * dz3 + dz4) * DT / 6.0;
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

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise(vec2 p) {
        return hash(p) * 2.0 - 1.0;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);

        float x = pos.x;
        float y = pos.y;
        float z = pos.z;

        float a = 14.0;
        float b = 43.0;
        float c = -1.0;
        float d = 16.0;
        float e = 4.0;

        float dt = uDt * uSpeed;

        // RK2 midpoint method
        float dx1 = a*(y - x) + e*y*z;
        float dy1 = c*x + d*y - x*z;
        float dz1 = -b*z + x*y;

        float mx = x + dx1 * dt * 0.5;
        float my = y + dy1 * dt * 0.5;
        float mz = z + dz1 * dt * 0.5;

        float dx2 = a*(my - mx) + e*my*mz;
        float dy2 = c*mx + d*my - mx*mz;
        float dz2 = -b*mz + mx*my;

        vec2 seed = uv * 1000.0 + uFrame;
        float nx = noise(seed) * 0.015;
        float ny = noise(seed + 100.0) * 0.015;
        float nz = noise(seed + 200.0) * 0.015;

        x += dx2 * dt + nx;
        y += dy2 * dt + ny;
        z += dz2 * dt + nz;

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
    posVar.material.uniforms.uDt = { value: 0.0008 };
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
        float x = posData.x;
        float y = posData.y;
        float z = posData.z;
        float speed = posData.w;

        vec3 pos = vec3(x, y, z - 20.0) * uScale;

        float wingHue = (atan(y, x) / 3.14159265 + 1.0) * 0.5;
        float quadrant = abs(sin(atan(y, x) * 2.0));
        float hue = fract(wingHue * 0.7 + quadrant * 0.15 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(speed / 200.0, 0.25);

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
            uScale: { value: 0.7 },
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

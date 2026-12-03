import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 28);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const ALPHA = 15.6, BETA = 28.0, M0 = -1.143, M1 = -0.714, DT = 0.005;
        const NUM_TRAILS = 64;
        const PER_TRAIL = Math.floor(PARTICLE_COUNT / NUM_TRAILS);
        function chuaF(x) {
            return M1 * x + 0.5 * (M0 - M1) * (Math.abs(x + 1) - Math.abs(x - 1));
        }
        for (let trail = 0; trail < NUM_TRAILS; trail++) {
            let x = 0.7 + trail * 0.02 * Math.sin(trail * 0.9);
            let y = 0.0 + trail * 0.015 * Math.cos(trail * 1.2);
            let z = 0.0 + trail * 0.02 * Math.sin(trail * 0.6);
            for (let j = 0; j < PER_TRAIL; j++) {
                const i = trail * PER_TRAIL + j;
                if (i >= PARTICLE_COUNT)
                    break;
                const steps = 3 + Math.floor(j * 0.2);
                for (let s = 0; s < steps; s++) {
                    const dx1 = ALPHA * (y - x - chuaF(x));
                    const dy1 = x - y + z;
                    const dz1 = -BETA * y;
                    const x2 = x + dx1 * DT * 0.5, y2 = y + dy1 * DT * 0.5, z2 = z + dz1 * DT * 0.5;
                    const dx2 = ALPHA * (y2 - x2 - chuaF(x2));
                    const dy2 = x2 - y2 + z2;
                    const dz2 = -BETA * y2;
                    const x3 = x + dx2 * DT * 0.5, y3 = y + dy2 * DT * 0.5, z3 = z + dz2 * DT * 0.5;
                    const dx3 = ALPHA * (y3 - x3 - chuaF(x3));
                    const dy3 = x3 - y3 + z3;
                    const dz3 = -BETA * y3;
                    const x4 = x + dx3 * DT, y4 = y + dy3 * DT, z4 = z + dz3 * DT;
                    const dx4 = ALPHA * (y4 - x4 - chuaF(x4));
                    const dy4 = x4 - y4 + z4;
                    const dz4 = -BETA * y4;
                    x += (dx1 + 2 * dx2 + 2 * dx3 + dx4) * DT / 6;
                    y += (dy1 + 2 * dy2 + 2 * dy3 + dy4) * DT / 6;
                    z += (dz1 + 2 * dz2 + 2 * dz3 + dz4) * DT / 6;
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

      float chuaF(float x) {
        float m0 = -1.143;
        float m1 = -0.714;
        return m1 * x + 0.5 * (m0 - m1) * (abs(x + 1.0) - abs(x - 1.0));
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);

        float x = pos.x;
        float y = pos.y;
        float z = pos.z;

        float alpha = 15.6;
        float beta = 28.0;

        float dt = uDt * uSpeed;

        // RK2 midpoint method
        float dx1 = alpha * (y - x - chuaF(x));
        float dy1 = x - y + z;
        float dz1 = -beta * y;

        float mx = x + dx1 * dt * 0.5;
        float my = y + dy1 * dt * 0.5;
        float mz = z + dz1 * dt * 0.5;

        float dx2 = alpha * (my - mx - chuaF(mx));
        float dy2 = mx - my + mz;
        float dz2 = -beta * my;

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
    posVar.material.uniforms.uDt = { value: 0.005 };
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

        vec3 pos = vec3(x, y, z) * uScale;

        // Color: scroll side (sign of x) -> hue, speed -> brightness
        float scrollSide = step(0.0, x);
        float hue = fract(scrollSide * 0.5 + 0.08 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(speed / 4.0, 0.25);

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
            uScale: { value: 4.2 },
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

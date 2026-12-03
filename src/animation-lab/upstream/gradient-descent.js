import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 10, 16);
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
            data[idx] = (Math.random() * 2.0 - 1.0) * 7.0;
            data[idx + 1] = (Math.random() * 2.0 - 1.0) * 7.0;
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

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      // Loss landscape: sum of inverted Gaussians (local minima) + quadratic valley
      float loss(vec2 p) {
        float L = 0.0;
        // Global quadratic bowl
        L += 0.02 * dot(p, p);
        // Local minima (inverted Gaussians)
        L -= 3.0 * exp(-dot(p - vec2(3.0, 2.0), p - vec2(3.0, 2.0)) * 0.3);
        L -= 2.5 * exp(-dot(p - vec2(-4.0, 1.0), p - vec2(-4.0, 1.0)) * 0.4);
        L -= 2.0 * exp(-dot(p - vec2(1.0, -3.0), p - vec2(1.0, -3.0)) * 0.35);
        L -= 1.5 * exp(-dot(p - vec2(-2.0, -4.0), p - vec2(-2.0, -4.0)) * 0.5);
        L -= 3.5 * exp(-dot(p - vec2(-1.0, 3.0), p - vec2(-1.0, 3.0)) * 0.25);
        // Narrow valley (Rosenbrock-like)
        L += 0.1 * (1.0 - p.x) * (1.0 - p.x) + 0.3 * (p.y - p.x*p.x) * (p.y - p.x*p.x);
        return L;
      }

      vec2 gradLoss(vec2 p) {
        float eps = 0.05;
        float dx = (loss(p + vec2(eps, 0.0)) - loss(p - vec2(eps, 0.0))) / (2.0 * eps);
        float dy = (loss(p + vec2(0.0, eps)) - loss(p - vec2(0.0, eps))) / (2.0 * eps);
        return vec2(dx, dy);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 state = texture2D(texturePosition, uv);

        // State: x,y = position on loss surface; z = velocity_x; w = velocity_y
        float x = state.x;
        float y = state.y;
        float vx = state.z;
        float vy = state.w;

        float dt = uDt * uSpeed;
        float lr = 0.8; // learning rate
        float momentum = 0.9;

        // Compute gradient
        vec2 grad = gradLoss(vec2(x, y));

        // SGD with momentum
        vx = momentum * vx - lr * grad.x * dt;
        vy = momentum * vy - lr * grad.y * dt;

        // Stochastic noise (SGD noise)
        vec2 seed = uv * 1000.0 + uFrame;
        vx += (hash(seed) - 0.5) * 0.15 * dt;
        vy += (hash(seed + 100.0) - 0.5) * 0.15 * dt;

        x += vx;
        y += vy;

        // Soft boundary
        if (abs(x) > 8.0) { x *= 0.95; vx *= -0.5; }
        if (abs(y) > 8.0) { y *= 0.95; vy *= -0.5; }

        // Mouse attraction (project mouse 3D onto the loss surface XZ plane)
        if (uMouseActive > 0.01) {
          vec2 toMouse = uMouse.xz - vec2(x, y);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
        }

        gl_FragColor = vec4(x, y, vx, vy);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.01 };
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
        float px = posData.x;
        float py = posData.y;

        // Compute loss for height
        float L = 0.0;
        L += 0.02 * (px*px + py*py);
        L -= 3.0 * exp(-((px-3.0)*(px-3.0)+(py-2.0)*(py-2.0))*0.3);
        L -= 2.5 * exp(-((px+4.0)*(px+4.0)+(py-1.0)*(py-1.0))*0.4);
        L -= 2.0 * exp(-((px-1.0)*(px-1.0)+(py+3.0)*(py+3.0))*0.35);
        L -= 1.5 * exp(-((px+2.0)*(px+2.0)+(py+4.0)*(py+4.0))*0.5);
        L -= 3.5 * exp(-((px+1.0)*(px+1.0)+(py-3.0)*(py-3.0))*0.25);
        L += 0.1*(1.0-px)*(1.0-px) + 0.3*(py-px*px)*(py-px*px);

        vec3 pos = vec3(px, -L * 1.5, py) * uScale; // invert L so minima are valleys
        float gradMag = length(posData.zw);

        // Coloring: gradient magnitude -> hue (steep=hot red, flat=cool blue settled)
        float hue = fract(0.6 - gradMag * 0.15 + uHueShift);
        float saturation = 0.6;
        float lightness = 0.12 + min(gradMag * 0.2, 0.25);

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

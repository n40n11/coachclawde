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
        const a = 3.0;
        const R = 2.0;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            let x, y;
            do {
                x = (Math.random() - 0.5) * 12;
                y = (Math.random() - 0.5) * 4;
            } while ((x > a && Math.sqrt((x - a) ** 2 + y ** 2) > R) ||
                (x < -a && Math.sqrt((x + a) ** 2 + y ** 2) > R));
            const angle = Math.random() * Math.PI * 2;
            const speed = 5.0;
            data[idx] = x;
            data[idx + 1] = y;
            data[idx + 2] = Math.cos(angle) * speed;
            data[idx + 3] = Math.sin(angle) * speed;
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

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 state = texture2D(texturePosition, uv);

        // State: x, y = position; z, w = velocity
        float x = state.x;
        float y = state.y;
        float vx = state.z;
        float vy = state.w;

        float dt = uDt * uSpeed;
        float a = 3.0; // half-length of flat section
        float R = 2.0; // radius of semicircles

        // Multiple sub-steps for accurate reflections
        for (int step = 0; step < 3; step++) {
          x += vx * dt * 0.33;
          y += vy * dt * 0.33;

          // Reflect off flat walls (top and bottom)
          if (y > R) { y = 2.0 * R - y; vy = -vy; }
          if (y < -R) { y = -2.0 * R - y; vy = -vy; }

          // Reflect off right semicircle (center at (a, 0))
          float dx_r = x - a;
          float r_right = sqrt(dx_r * dx_r + y * y);
          if (x > a && r_right > R) {
            vec2 n = normalize(vec2(dx_r, y));
            // Reflect velocity
            float dot_vn = vx * n.x + vy * n.y;
            vx -= 2.0 * dot_vn * n.x;
            vy -= 2.0 * dot_vn * n.y;
            // Push back inside
            x = a + n.x * R * 0.99;
            y = n.y * R * 0.99;
          }

          // Reflect off left semicircle (center at (-a, 0))
          float dx_l = x + a;
          float r_left = sqrt(dx_l * dx_l + y * y);
          if (x < -a && r_left > R) {
            vec2 n = normalize(vec2(dx_l, y));
            float dot_vn = vx * n.x + vy * n.y;
            vx -= 2.0 * dot_vn * n.x;
            vy -= 2.0 * dot_vn * n.y;
            x = -a + n.x * R * 0.99;
            y = n.y * R * 0.99;
          }
        }

        // Normalize velocity to keep unit speed
        float speed = sqrt(vx * vx + vy * vy);
        if (speed > 0.01) { vx /= speed; vy /= speed; }
        vx *= 5.0; vy *= 5.0; // constant speed magnitude

        gl_FragColor = vec4(x, y, vx, vy);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.008 };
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
        float vx = posData.z;
        float vy = posData.w;

        // Slight z from velocity angle for depth
        float z = sin(atan(vy, vx) * 2.0) * 0.3;
        vec3 pos = vec3(x, y, z) * uScale;

        // Color by angular momentum (conserved in regular orbits, chaotic otherwise)
        float angMom = x * vy - y * vx;
        float hue = fract(angMom * 0.05 + 0.5 + uHueShift);
        float saturation = 0.7;
        float lightness = 0.12 + abs(angMom) * 0.015;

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

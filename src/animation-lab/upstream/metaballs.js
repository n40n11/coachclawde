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
        const t = 0;
        function blobCenter(i, t) {
            const fi = i;
            return [
                3.0 * Math.sin(t * 0.3 + fi * 1.5),
                3.0 * Math.cos(t * 0.25 + fi * 2.1),
                3.0 * Math.sin(t * 0.35 + fi * 0.8 + 1.0)
            ];
        }
        function metaField(px, py, pz, t) {
            let f = 0;
            for (let i = 0; i < 6; i++) {
                const c = blobCenter(i, t);
                const dx = px - c[0], dy = py - c[1], dz = pz - c[2];
                const d2 = dx * dx + dy * dy + dz * dz + 0.01;
                f += 1.0 / d2;
            }
            return f;
        }
        function metaGrad(px, py, pz, t) {
            let gx = 0, gy = 0, gz = 0;
            for (let i = 0; i < 6; i++) {
                const c = blobCenter(i, t);
                const dx = px - c[0], dy = py - c[1], dz = pz - c[2];
                const d2 = dx * dx + dy * dy + dz * dz + 0.01;
                const factor = -2.0 / (d2 * d2);
                gx += factor * dx;
                gy += factor * dy;
                gz += factor * dz;
            }
            return [gx, gy, gz];
        }
        const threshold = 0.15;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2.0 * Math.random() - 1.0);
            const r = 2.0 + Math.random() * 4.0;
            let px = r * Math.sin(phi) * Math.cos(theta);
            let py = r * Math.cos(phi);
            let pz = r * Math.sin(phi) * Math.sin(theta);
            for (let j = 0; j < 5; j++) {
                const f = metaField(px, py, pz, t);
                const g = metaGrad(px, py, pz, t);
                const g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] + 0.001;
                const step = (f - threshold) / g2;
                px -= step * g[0];
                py -= step * g[1];
                pz -= step * g[2];
            }
            const idx = i * 4;
            data[idx] = px;
            data[idx + 1] = py;
            data[idx + 2] = pz;
            data[idx + 3] = metaField(px, py, pz, t);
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

      // 6 blob centers on slow Lissajous orbits
      vec3 blobCenter(int i, float t) {
        float fi = float(i);
        return vec3(
          3.0 * sin(t * 0.3 + fi * 1.5),
          3.0 * cos(t * 0.25 + fi * 2.1),
          3.0 * sin(t * 0.35 + fi * 0.8 + 1.0)
        );
      }

      float metaField(vec3 p, float t) {
        float f = 0.0;
        for (int i = 0; i < 6; i++) {
          vec3 c = blobCenter(i, t);
          float d2 = dot(p - c, p - c) + 0.01;
          f += 1.0 / d2;
        }
        return f;
      }

      vec3 metaGrad(vec3 p, float t) {
        vec3 g = vec3(0.0);
        for (int i = 0; i < 6; i++) {
          vec3 c = blobCenter(i, t);
          vec3 diff = p - c;
          float d2 = dot(diff, diff) + 0.01;
          g -= 2.0 * diff / (d2 * d2);
        }
        return g;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);
        vec3 p = pos.xyz;

        float t = uTime;
        float threshold = 0.15;

        // Tangential drift
        vec3 g = metaGrad(p, t);
        float gLen = length(g) + 0.001;
        vec3 gNorm = g / gLen;

        vec3 noiseDir = vec3(
          sin(p.y * 0.5 + t * 0.6),
          cos(p.z * 0.5 + t * 0.5),
          sin(p.x * 0.5 + t * 0.4)
        );
        vec3 tangent = cross(gNorm, noiseDir);
        float tLen = length(tangent) + 0.001;
        tangent /= tLen;

        float dt = uDt * uSpeed;
        p += tangent * dt * 3.0;

        // Newton projection to F(p) = threshold
        float f = metaField(p, t);
        g = metaGrad(p, t);
        gLen = dot(g, g) + 0.001;
        p -= (f - threshold) * g / gLen;

        // Reset if escaped
        float r = length(p);
        if (r > 15.0 || r < 0.1) {
          float h1 = hash(uv * 500.0 + uFrame);
          float h2 = hash(uv * 700.0 + uFrame + 50.0);
          float h3 = hash(uv * 900.0 + uFrame + 100.0);
          float theta = h1 * 6.28318;
          float phi = acos(2.0 * h2 - 1.0);
          float rr = 2.0 + h3 * 4.0;
          p = vec3(rr*sin(phi)*cos(theta), rr*cos(phi), rr*sin(phi)*sin(theta));
          // Project
          for (int j = 0; j < 3; j++) {
            float f2 = metaField(p, t);
            vec3 g2 = metaGrad(p, t);
            p -= (f2 - threshold) * g2 / (dot(g2, g2) + 0.001);
          }
        }

        float field = metaField(p, t);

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
    posVar.material.uniforms.uDt = { value: 0.015 };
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
        float field = posData.w;

        // Metallic coloring based on field intensity
        float hue = fract(0.55 + (field - 0.15) * 0.5 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(field * 0.4, 0.3);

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

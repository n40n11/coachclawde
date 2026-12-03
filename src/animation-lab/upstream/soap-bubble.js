import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 2, 18);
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
            data[idx] = (Math.random() * 2.0 - 1.0) * 10.0;
            data[idx + 1] = (Math.random() * 2.0 - 1.0) * 10.0;
            data[idx + 2] = (Math.random() * 2.0 - 1.0) * 10.0;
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

        // 4 bubbles, particles split between them
        float numBubbles = 4.0;
        float perBubble = total / numBubbles;
        float bubbleIdx = floor(idx / perBubble);
        float localIdx = mod(idx, perBubble);

        float t = uTime * uSpeed;

        // Bubble centers (slowly orbiting, occasionally merging)
        float mergePhase = sin(t * 0.15) * 0.5 + 0.5; // 0-1, controls merge

        float cx0 = 2.5 * cos(t * 0.2) * (1.0 - mergePhase * 0.5);
        float cy0 = 1.0 * sin(t * 0.3);
        float cz0 = 2.5 * sin(t * 0.2) * (1.0 - mergePhase * 0.5);
        float r0 = 3.0 + sin(t * 0.5) * 0.3;

        float cx1 = -2.5 * cos(t * 0.17) * (1.0 - mergePhase * 0.5);
        float cy1 = -0.5 * cos(t * 0.25);
        float cz1 = 2.0 * sin(t * 0.23) * (1.0 - mergePhase * 0.5);
        float r1 = 2.5 + cos(t * 0.45) * 0.2;

        float cx2 = 1.5 * sin(t * 0.13) * (1.0 - mergePhase * 0.3);
        float cy2 = 2.0 * cos(t * 0.19);
        float cz2 = -2.0 * cos(t * 0.21) * (1.0 - mergePhase * 0.3);
        float r2 = 2.0 + sin(t * 0.55) * 0.2;

        float cx3 = -1.0 * cos(t * 0.16) * (1.0 - mergePhase * 0.4);
        float cy3 = -1.5 * sin(t * 0.22);
        float cz3 = -2.5 * sin(t * 0.18) * (1.0 - mergePhase * 0.4);
        float r3 = 2.2 + cos(t * 0.4) * 0.3;

        // Select this particle's bubble
        vec3 center;
        float radius;
        if (bubbleIdx < 1.0) { center = vec3(cx0,cy0,cz0); radius = r0; }
        else if (bubbleIdx < 2.0) { center = vec3(cx1,cy1,cz1); radius = r1; }
        else if (bubbleIdx < 3.0) { center = vec3(cx2,cy2,cz2); radius = r2; }
        else { center = vec3(cx3,cy3,cz3); radius = r3; }

        // Position on sphere surface (golden ratio distribution)
        float theta = 2.0 * PI * localIdx / golden;
        float phi = acos(1.0 - 2.0 * (localIdx + 0.5) / perBubble);

        vec3 pos = center + radius * vec3(
            sin(phi) * cos(theta),
            cos(phi),
            sin(phi) * sin(theta)
        );

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - pos;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          pos += toMouse * mouseForce * uDt;
        }

        // Thin-film interference color: depends on viewing angle (dot with normal)
        vec3 normal = normalize(pos - center);
        float filmThickness = dot(normal, normalize(pos)) * 0.5 + 0.5;
        // Add surface ripples
        filmThickness += sin(theta * 5.0 + t * 2.0) * 0.1 + sin(phi * 7.0 - t * 1.5) * 0.08;

        gl_FragColor = vec4(pos, filmThickness);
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
        float filmThickness = posData.w;

        // Thin-film iridescence: rapid hue cycling from filmThickness
        float hue = fract(filmThickness * 3.0 + uHueShift);
        float saturation = 0.7;
        float lightness = 0.12 + 0.18;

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

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 2, 22);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const golden = (1 + Math.sqrt(5)) / 2;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const theta = 2 * Math.PI * i / golden;
            const phi = Math.acos(1 - 2 * (i + 0.5) / PARTICLE_COUNT);
            const idx = i * 4;
            data[idx] = theta;
            data[idx + 1] = phi;
            data[idx + 2] = 0;
            data[idx + 3] = 0;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uTime;
      uniform float uSpeed;

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 prev = texture2D(texturePosition, uv);

        float theta = prev.x;
        float phi = prev.y;
        float prevR = prev.z;

        float t = uTime * uSpeed;
        float R = 5.0;

        // Spherical harmonics combination
        float r = R * (1.0
          + 0.3 * sin(3.0*theta + t*0.3) * sin(2.0*phi)
          + 0.2 * cos(2.0*theta - t*0.2) * sin(3.0*phi)
          + 0.15 * sin(4.0*theta + t*0.5) * cos(phi)
          + 0.1 * cos(5.0*theta) * sin(4.0*phi + t*0.4)
          + 0.12 * sin(2.0*theta - t*0.15) * cos(3.0*phi + t*0.25)
        );

        // Convert to cartesian for output
        float x = r * sin(phi) * cos(theta);
        float y = r * sin(phi) * sin(theta);
        float z = r * cos(phi);

        float speed = abs(r - prevR) * 10.0;

        // Store theta, phi, current r, speed
        // But we need to output position for the vertex shader...
        // We'll encode: x,y,z in xyz, speed in w
        // But we need theta/phi to persist. Solution: use a second approach.
        // Since theta/phi are fixed per particle (derived from UV), we can
        // recompute them from the golden ratio distribution each frame.

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - vec3(x, y, z);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * 0.02;
          y += toMouse.y * mouseForce * 0.02;
          z += toMouse.z * mouseForce * 0.02;
        }


        gl_FragColor = vec4(x, y, z, speed);
      }
    `;
    const positionShaderFinal = `
      uniform float uTime;
      uniform float uSpeed;

      #define PI 3.14159265359
      #define GOLDEN_RATIO 1.6180339887

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;

        // Derive fixed theta, phi from pixel index (golden ratio spiral)
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;
        float theta = 2.0 * PI * idx / GOLDEN_RATIO;
        float phi = acos(1.0 - 2.0 * (idx + 0.5) / total);

        float t = uTime * uSpeed;
        float R = 5.0;

        // Spherical harmonics combination - creates morphing organic shape
        float r = R * (1.0
          + 0.3 * sin(3.0*theta + t*0.3) * sin(2.0*phi)
          + 0.2 * cos(2.0*theta - t*0.2) * sin(3.0*phi)
          + 0.15 * sin(4.0*theta + t*0.5) * cos(phi)
          + 0.1 * cos(5.0*theta) * sin(4.0*phi + t*0.4)
          + 0.12 * sin(2.0*theta - t*0.15) * cos(3.0*phi + t*0.25)
        );

        float x = r * sin(phi) * cos(theta);
        float y = r * sin(phi) * sin(theta);
        float z = r * cos(phi);

        // Speed: displacement from base sphere
        float displacement = abs(r - R);
        float speed = displacement / R;

        gl_FragColor = vec4(x, y, z, speed);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShaderFinal, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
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
        float speed = posData.w;

        vec3 pos = posData.xyz * uScale;

        // Color by latitude and displacement
        float lat = pos.y / (5.0 * uScale);
        float hue = fract(lat * 0.4 + 0.55 + speed * 0.3 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(speed * 0.5, 0.25);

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
            uScale: { value: 2.8 },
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

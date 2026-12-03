import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 25);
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

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;

        // 6 layers, particles split between neurons and connections
        float numLayers = 6.0;
        float neuronsPerLayer = 64.0; // 6*64 = 384 neurons
        float totalNeurons = numLayers * neuronsPerLayer;

        bool isNeuron = idx < totalNeurons;

        float t = uTime;

        if (isNeuron) {
          // Neuron position: arranged in layers
          float layerIdx = floor(idx / neuronsPerLayer);
          float neuronInLayer = mod(idx, neuronsPerLayer);

          // Layer x position
          float x = (layerIdx / (numLayers - 1.0) - 0.5) * 16.0;

          // Neuron y,z position (grid within layer)
          float gridSize = 8.0;
          float ny = (mod(neuronInLayer, gridSize) / gridSize - 0.5) * 8.0;
          float nz = (floor(neuronInLayer / gridSize) / gridSize - 0.5) * 8.0;

          // Firing: wave propagates through layers
          float fireWave = sin(t * 2.0 - layerIdx * 0.8);
          float firing = smoothstep(0.3, 0.8, fireWave);

          // Individual neuron variation
          float neuronPhase = hash(vec2(idx, 3.0)) * 2.0;
          firing *= smoothstep(-0.2, 0.5, sin(t * 1.5 + neuronPhase));

          // Pulse: neuron "blooms" when firing
          float bloom = 1.0 + firing * 0.3;
          ny *= bloom;
          nz *= bloom;

          // Mouse attraction
          vec3 p = vec3(x, ny, nz);
          if (uMouseActive > 0.01) {
            vec3 toMouse = uMouse - p;
            float mouseDist = length(toMouse);
            float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
            p += toMouse * mouseForce * uDt * uSpeed;
          }

          gl_FragColor = vec4(p, firing);
        } else {
          // Connection particle: traces a line between neurons in adjacent layers
          float connIdx = idx - totalNeurons;
          float connTotal = total - totalNeurons;

          // Which connection (between which layers)
          float layerPair = floor(connIdx / (connTotal / (numLayers - 1.0)));
          layerPair = min(layerPair, numLayers - 2.0);
          float localIdx = mod(connIdx, connTotal / (numLayers - 1.0));
          float localTotal = connTotal / (numLayers - 1.0);

          // Source and target neuron (random but deterministic)
          float srcNeuron = floor(hash(vec2(localIdx, layerPair)) * neuronsPerLayer);
          float tgtNeuron = floor(hash(vec2(localIdx + 100.0, layerPair)) * neuronsPerLayer);

          // Position along connection
          float along = fract(localIdx / localTotal * 7.0);

          // Source position
          float x1 = (layerPair / (numLayers - 1.0) - 0.5) * 16.0;
          float gridSize = 8.0;
          float y1 = (mod(srcNeuron, gridSize) / gridSize - 0.5) * 8.0;
          float z1 = (floor(srcNeuron / gridSize) / gridSize - 0.5) * 8.0;

          // Target position
          float x2 = ((layerPair + 1.0) / (numLayers - 1.0) - 0.5) * 16.0;
          float y2 = (mod(tgtNeuron, gridSize) / gridSize - 0.5) * 8.0;
          float z2 = (floor(tgtNeuron / gridSize) / gridSize - 0.5) * 8.0;

          // Interpolate along connection with slight curve
          float x = mix(x1, x2, along);
          float y = mix(y1, y2, along) + sin(along * PI) * 0.5;
          float z = mix(z1, z2, along);

          // Signal traveling along connection
          float signalPhase = t * 3.0 - layerPair * 0.8;
          float signal = smoothstep(0.0, 0.3, sin(signalPhase - along * 3.0));
          signal *= smoothstep(-0.1, 0.4, sin(t * 1.5 + hash(vec2(localIdx, 7.0)) * 2.0));

          // Mouse attraction
          vec3 p = vec3(x, y, z);
          if (uMouseActive > 0.01) {
            vec3 toMouse = uMouse - p;
            float mouseDist = length(toMouse);
            float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
            p += toMouse * mouseForce * uDt * uSpeed;
          }

          gl_FragColor = vec4(p, signal * 0.7);
        }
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
        float firing = posData.w;

        // Color: firing drives hue and brightness
        // Neurons: warm pulse (hue 0.08 gold when firing, hue 0.6 blue when resting)
        // Connections: cyan traces (hue 0.5) that brighten with signal
        float hue = fract(mix(0.6, 0.08, firing) + uHueShift);
        float saturation = 0.6 + firing * 0.2;
        float lightness = 0.08 + firing * 0.35;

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
            uScale: { value: 1.0 },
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

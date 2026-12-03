import {
  BufferAttribute, Color, FloatType, NearestFilter, NoBlending, ShaderMaterial, WebGLRenderTarget,
} from 'three'
import type {
  BufferGeometry, PerspectiveCamera, Points, Scene, Texture, WebGLRenderer,
} from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import catalog from './upstream/catalog.json'
import type { LabSettings } from './settings'

type Disposable = { dispose(): void }
type Scope = {
  renderer: WebGLRenderer
  width: number
  height: number
  speedSlider: { value: string }
  sizeSlider: { value: string }
  hueSlider: { value: string }
  own<T extends Disposable>(value: T): T
  listen(event: 'mousemove' | 'mouseleave', handler: (event: MouseEvent) => void): void
}

type DanlexScene = {
  scene: Scene
  camera: PerspectiveCamera
  points: Points<BufferGeometry, ShaderMaterial>
  orbitControls: OrbitControls
  advance(time: number, delta: number): void
}

type Factory = (scope: Scope) => DanlexScene

const modules = import.meta.glob<Factory>('./upstream/*.js', { import: 'default' })
export const simulations = catalog
export const loadSimulation = (id: string) => modules['./upstream/' + id + '.js']?.()

const captureFragment = `
varying vec4 vLabPosition;
void main() {
  gl_FragColor = vLabPosition;
}
`

const projection = `
vec2 labUv() {
  return (vec2(float(gl_VertexID % 256), float(gl_VertexID / 256)) + 0.5) / 256.0;
}
void labProject() {
  danlexVertex();
  vec2 position = gl_Position.xy / max(gl_Position.w, 0.0001);
  vec2 wave = sin(position.yx * vec2(6.0, 8.0) + uLabTime * vec2(1.7, 1.3));
  gl_Position.xy += wave * uLabDeform * 0.16 * gl_Position.w;
}
`

const drawOrder = Uint32Array.from({ length: 65_536 }, (_, index) => (index * 40_503) & 65_535)

export function createSimulation(factory: Factory, renderer: WebGLRenderer, width: number, height: number) {
  const controller = new AbortController()
  const owned: Disposable[] = []
  let interactive = true
  const scope: Scope = {
    renderer, width, height,
    speedSlider: { value: '1' },
    sizeSlider: { value: '1' },
    hueSlider: { value: '0' },
    own(value) {
      owned.push(value)
      return value
    },
    listen(event, handler) {
      renderer.domElement.addEventListener(event, (mouse) => {
        if (interactive || event === 'mouseleave') handler(mouse)
      }, { signal: controller.signal })
    },
  }

  function dispose() {
    controller.abort()
    for (const resource of owned.reverse()) resource.dispose()
  }

  try {
    const simulation = factory(scope)
    const { scene, camera, points, orbitControls } = simulation
    const { geometry, material } = points
    scope.own(geometry)
    scope.own(material)
    points.frustumCulled = false
    geometry.setIndex(new BufferAttribute(drawOrder, 1))
    orbitControls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches

    const vertex = material.vertexShader.replace(/\bvoid main\s*\(/, 'void danlexVertex(')
    const projectedVertex = vertex + `
uniform float uLabTime;
uniform float uLabDeform;
` + projection
    Object.assign(material.uniforms, {
      uLabTime: { value: 0 },
      uLabDeform: { value: 0 },
      uLabWeight: { value: 1 },
      uLabBlend: { value: 0 },
      uLabOther: { value: null },
      uLabTint: { value: new Color() },
      uLabPixelRatio: { value: 1 },
    })
    material.vertexShader = projectedVertex + `
uniform sampler2D uLabOther;
uniform float uLabBlend;
uniform float uLabPixelRatio;
void main() {
  labProject();
  if (uLabBlend > 0.0) {
    vec4 other = texture2D(uLabOther, labUv());
    gl_Position.xy = mix(gl_Position.xy, other.xy * gl_Position.w, uLabBlend);
    if (other.w > 0.0) gl_PointSize = mix(gl_PointSize, other.z, uLabBlend);
  }
  gl_PointSize = max(1.0, gl_PointSize * uLabPixelRatio);
}
`
    material.fragmentShader = material.fragmentShader.replace(/\bvoid main\s*\(/, 'void danlexFragment(') + `
uniform vec3 uLabTint;
uniform float uLabWeight;
void main() {
  danlexFragment();
  vec3 original = gl_FragColor.rgb;
  float light = max(original.r, max(original.g, original.b));
  gl_FragColor.rgb = mix(uLabTint, vec3(1.0), smoothstep(0.4, 1.3, light) * 0.55) * light;
  gl_FragColor.a *= uLabWeight;
}
`
    const captureMaterial = scope.own(new ShaderMaterial({
      uniforms: material.uniforms,
      vertexShader: projectedVertex + `
varying vec4 vLabPosition;
void main() {
  labProject();
  vec2 ndc = clamp(gl_Position.xy / max(gl_Position.w, 0.0001), -4.0, 4.0);
  vLabPosition = vec4(ndc, gl_PointSize, step(0.0001, gl_Position.w));
  gl_Position = vec4(labUv() * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`,
      fragmentShader: captureFragment,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    }))
    const positions = scope.own(new WebGLRenderTarget(256, 256, {
      type: FloatType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    }))
    const uniforms = material.uniforms
    let previousTime: number | undefined
    let runningTime = 0

    return {
      scene, camera, positions, dispose,
      resize(w: number, h: number) {
        scope.width = w
        scope.height = h
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      interactive(enabled: boolean) {
        interactive = enabled
        orbitControls.enabled = enabled
      },
      update(settings: LabSettings, elapsed: number, pixelRatio: number) {
        scope.speedSlider.value = String(settings.speed)
        scope.sizeSlider.value = String(settings.size)
        geometry.setDrawRange(0, settings.count)
        uniforms.uLabTime.value = elapsed
        uniforms.uLabDeform.value = settings.deformation
        uniforms.uLabPixelRatio.value = pixelRatio
        uniforms.uLabTint.value.set(settings.colour).convertLinearToSRGB()
        if (!settings.paused || previousTime === undefined) {
          const delta = elapsed - (previousTime ?? elapsed)
          runningTime += delta
          simulation.advance(runningTime * 1000, delta)
        }
        previousTime = elapsed
        uniforms.uPointSize.value = settings.size
      },
      capture() {
        const previous = renderer.getRenderTarget()
        points.material = captureMaterial
        renderer.setRenderTarget(positions)
        try {
          renderer.render(scene, camera)
        } finally {
          points.material = material
          renderer.setRenderTarget(previous)
        }
      },
      blend(other: Texture | null, weight: number) {
        uniforms.uLabOther.value = other
        uniforms.uLabWeight.value = weight
        uniforms.uLabBlend.value = other ? 1 - weight : 0
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}

export type LabSimulation = ReturnType<typeof createSimulation>

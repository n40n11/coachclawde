import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const revision = 'f840eae6c796553d1bd28e5e04ee41ad10571431'
const checkout = process.argv[2]
const output = new URL('../src/animation-lab/upstream/', import.meta.url)
if (!checkout || execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !== revision) {
  throw new Error('Pass a checkout of danlex/particles at ' + revision)
}

function replace(source, pattern, replacement) {
  if (!pattern.test(source)) throw new Error('Missing upstream adapter pattern: ' + pattern)
  return source.replace(pattern, replacement)
}

function adapt(body) {
  const imports = body.match(/^\s*import .*;$/gm)
    .filter((line) => !/EffectComposer|RenderPass|UnrealBloomPass/.test(line))
  let code = body.replace(/^\s*import .*;$/gm, '')
  code = replace(code, /    const renderer = new THREE\.WebGLRenderer[^\n]+\n[^]*?document\.body\.appendChild\(renderer\.domElement\);/, '')
  code = replace(code, /new OrbitControls\(camera, renderer\.domElement\)/, 'scope.own(new OrbitControls(camera, renderer.domElement))')
  code = replace(code, /    const composer = [^]*?composer\.addPass\(bloomPass\);/, '')
  code = replace(code, /new GPUComputationRenderer\(WIDTH, WIDTH, renderer\)/, 'scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer))')
  code = replace(code, /console\.error\('GPU (?:Computation init|init) error:', err\);/, 'throw new Error(err);')
  code = replace(code, /    document\.getElementById\('particle-count'\)[^]*?document\.getElementById\('zoomOut'\)\.addEventListener\('click', \(\) => \{[^]*?\n    \}\);/,
    '    const { speedSlider, sizeSlider, hueSlider } = scope;\n\n')
  code = code.replace(/renderer\.domElement\.addEventListener\(/g, 'scope.listen(')
    .replaceAll('e.clientX / innerWidth', 'e.offsetX / innerWidth')
    .replaceAll('e.clientY / innerHeight', 'e.offsetY / innerHeight')
  code = replace(code, /function animate\(now\) \{\s*requestAnimationFrame\(animate\);/, 'function advance(now, delta) {')
  code = replace(code, /    +frameCount\+\+;[^]*?lastTime = now;\s*\}/, '')
  code = code.replace(/^    (?:let lastTime = performance\.now\(\)|let frameCount = 0|const startTime = performance\.now\(\));\n/gm, '')
    .replace(/^.*const delta = Math\.min\(\(now - lastTime\).*\n/gm, '')
    .replaceAll('(now - startTime)', 'now')
  code = code.replace(/^.*bloomSlider\.value.*$/gm, '')
  code = replace(code, /\s*composer\.render\(\);/, '')
  code = replace(code, /    animate\(performance\.now\(\)\);[^]*$/, '    return { scene, camera, points, orbitControls, advance };\n  }')
  code = code.replace(/\binnerWidth\b/g, 'scope.width').replace(/\binnerHeight\b/g, 'scope.height')
  const factory = '\n\nexport default function createSimulation(scope) {\n  const { renderer } = scope;\n'
  return ts.transpileModule(imports.join('\n') + factory + code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, removeComments: true },
    reportDiagnostics: true,
  })
}

mkdirSync(output, { recursive: true })
const catalog = []
for (const file of readdirSync(checkout).filter((name) => name.endsWith('.html')).sort()) {
  const html = readFileSync(join(checkout, file), 'utf8').replace(/\r\n/g, '\n')
  const body = html.match(/<script type="module">([^]*?)<\/script>/)?.[1]
  if (!body?.includes('new THREE.WebGLRenderer')) continue
  const id = file.slice(0, -5)
  const name = html.match(/<h1>([^<]+)<\/h1>/)?.[1]
  if (!name) throw new Error('Missing title for ' + file)
  const { outputText, diagnostics } = adapt(body)
  if (diagnostics.length) throw new Error(file + ': ' + ts.flattenDiagnosticMessageText(diagnostics[0].messageText, '\n'))
  if (/\b(?:document|window|requestAnimationFrame|bloomSlider|composer)\b/.test(outputText.replace(/\x60[^\x60]*\x60/g, ''))) {
    throw new Error('Page dependency left in ' + file)
  }
  writeFileSync(new URL(id + '.js', output), outputText)
  catalog.push({ id, name: name.replaceAll('&amp;', '&') })
}
if (catalog.length !== 115) throw new Error('Expected 115 simulations, found ' + catalog.length)
writeFileSync(new URL('catalog.json', output), JSON.stringify(catalog, null, 2) + '\n')
copyFileSync(join(checkout, 'LICENSE'), new URL('LICENSE.txt', output))

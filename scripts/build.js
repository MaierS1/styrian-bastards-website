const fs = require('fs')
const path = require('path')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const dist = path.join(root, 'dist')
const excluded = new Set(['.git', '.github', '.gitignore', 'dist', 'node_modules', 'package.json', 'scripts'])

function shouldSkip(entry) {
  return excluded.has(entry) || entry.endsWith('.log')
}

function copyRecursive(source, target) {
  const stat = fs.statSync(source)

  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true })
    for (const entry of fs.readdirSync(source)) {
      if (shouldSkip(entry)) continue
      copyRecursive(path.join(source, entry), path.join(target, entry))
    }
    return
  }

  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(source, target)
}

fs.rmSync(dist, { recursive: true, force: true })
fs.mkdirSync(dist, { recursive: true })

for (const entry of fs.readdirSync(root)) {
  if (shouldSkip(entry)) continue
  copyRecursive(path.join(root, entry), path.join(dist, entry))
}

execFileSync(process.execPath, [path.join(root, 'scripts', 'build-vb-source-index.mjs'), root, path.join(dist, 'vb-knowledge-sources.json')], { stdio: 'inherit' })

console.log(`Built static site into ${dist}`)

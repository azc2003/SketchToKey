import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import * as THREE from 'three'

/**
 * Export scene geometry as an STL file and download it.
 * @param {THREE.Mesh[]} meshes - Array of meshes to export
 * @param {boolean} binary - Whether to use binary format
 * @param {string} filename - Output filename
 */
export function exportSTL(meshes, binary = true, filename = 'key_turner.stl') {
  if (!meshes || meshes.length === 0) {
    alert('No handle geometry to export. Draw a path first!')
    return
  }

  // Create a temporary scene with all meshes
  const scene = new THREE.Scene()
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false)
    const clone = mesh.clone()
    clone.geometry = mesh.geometry.clone()
    clone.geometry.applyMatrix4(mesh.matrixWorld)
    clone.position.set(0, 0, 0)
    clone.rotation.set(0, 0, 0)
    clone.scale.set(1, 1, 1)
    clone.updateMatrix()
    scene.add(clone)
  }

  const exporter = new STLExporter()
  const result = exporter.parse(scene, { binary })

  // Download
  let blob
  if (binary) {
    blob = new Blob([result], { type: 'application/octet-stream' })
  } else {
    blob = new Blob([result], { type: 'text/plain' })
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

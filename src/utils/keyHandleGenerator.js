import * as THREE from 'three'
import { smoothPath } from './smoothPath'

// ─── Constants ───

const GRAVITY = 9.81
const MATERIAL_TENSILE_STRESS_PA = 40_000_000 // ~40 MPa (PLA/PETG conservative)
const MATERIAL_SHEAR_STRESS_PA = 25_000_000   // ~25 MPa shear allowable
const MIN_ENDPOINT_SPAN_MM = 10.0

// ─── Vector helpers ───

function vec3Len(v) {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
}

function unit(v) {
  const n = vec3Len(v)
  if (n <= 1e-12) return [0, 0, 0]
  return [v[0] / n, v[1] / n, v[2] / n]
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function vecSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function vecScale(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s]
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v))
}

function interp1d(targets, xp, fp) {
  const result = new Float64Array(targets.length)
  let j = 0
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    if (t <= xp[0]) { result[i] = fp[0]; continue }
    if (t >= xp[xp.length - 1]) { result[i] = fp[fp.length - 1]; continue }
    while (j < xp.length - 2 && xp[j + 1] < t) j++
    const frac = (t - xp[j]) / (xp[j + 1] - xp[j])
    result[i] = fp[j] + frac * (fp[j + 1] - fp[j])
  }
  return result
}

// ─── Geometry helpers ───

export function autoDimensions(handleHeightMm) {
  const scale = clamp(handleHeightMm / 80.0, 0.5, 2.5)
  return {
    resampleStepMm: Math.max(0.5, 1.0 * scale),
    baseBodyWidthMm: Math.max(6.0, 8.0 * scale),
    baseBodyDepthMm: Math.max(4.0, 6.0 * scale),
  }
}

/**
 * Convert 2D normalized canvas points to 3D handle path.
 */
export function normalizePoints(rawPoints, imageWidthPx, imageHeightPx, mmPerPixel) {
  if (rawPoints.length < 2) throw new Error('Need at least 2 points')

  const n = rawPoints.length
  const mmPerPx = Math.max(0.001, mmPerPixel)

  // Z = vertical (key axis)
  const zMm = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    zMm[i] = (0.5 - rawPoints[i][1]) * imageHeightPx * mmPerPx
  }

  // X = lateral deviation from baseline
  const xRel = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const baseline = rawPoints[0][0] + (rawPoints[n - 1][0] - rawPoints[0][0]) * t
    xRel[i] = (rawPoints[i][0] - baseline) * imageWidthPx
  }

  let maxAbs = 0
  for (let i = 0; i < n; i++) maxAbs = Math.max(maxAbs, Math.abs(xRel[i]))
  if (maxAbs <= 1e-5) throw new Error('Curve has no horizontal variation; draw a curved handle')

  let mean = 0
  for (let i = 0; i < n; i++) mean += xRel[i]
  if (mean < 0) for (let i = 0; i < n; i++) xRel[i] = -xRel[i]

  const result = []
  for (let i = 0; i < n; i++) {
    let xMm = xRel[i] * mmPerPx
    if (i === 0 || i === n - 1) xMm = 0
    result.push([xMm, 0, zMm[i]])
  }

  return result
}

export function smoothCenterline3D(points, smoothLevel = 3) {
  if (!points || points.length < 3) return points

  const level = clamp(Number.isFinite(smoothLevel) ? smoothLevel : 3, 1, 10)
  const vectors = points.map(p => new THREE.Vector3(p[0], p[1], p[2]))
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.5)

  const perSpanSamples = 4 + Math.floor(level * 1.2)
  const sampleCount = Math.min(
    Math.max((points.length - 1) * perSpanSamples, points.length),
    1200
  )

  const sampled = curve.getPoints(sampleCount)
  const result = sampled.map(v => [v.x, v.y, v.z])

  result[0] = [...points[0]]
  result[result.length - 1] = [...points[points.length - 1]]
  for (let i = 1; i < result.length - 1; i++) {
    result[i][0] = Math.max(0, result[i][0])
  }

  return result
}

export function resamplePolyline3D(points, stepMm) {
  if (points.length < 2) throw new Error('Need at least 2 points')

  const cumLen = [0]
  for (let i = 1; i < points.length; i++) {
    const d = vec3Len(vecSub(points[i], points[i - 1]))
    cumLen.push(cumLen[i - 1] + d)
  }
  const totalLen = cumLen[cumLen.length - 1]
  if (totalLen <= 1e-6) throw new Error('The drawn line is too short')
  if (totalLen <= stepMm) return points.slice()

  const targets = []
  for (let d = 0; d < totalLen; d += stepMm) targets.push(d)
  if (targets[targets.length - 1] !== totalLen) targets.push(totalLen)

  const px = points.map(p => p[0])
  const py = points.map(p => p[1])
  const pz = points.map(p => p[2])

  const tArr = new Float64Array(targets)
  const rx = interp1d(tArr, cumLen, px)
  const ry = interp1d(tArr, cumLen, py)
  const rz = interp1d(tArr, cumLen, pz)

  const result = []
  for (let i = 0; i < targets.length; i++) {
    result.push([rx[i], ry[i], rz[i]])
  }
  return result
}

// ─── Cross-section profile ───

/**
 * Compute width/depth along the lever path:
 * - Narrow body along the middle (lever)
 * - Wider at the key slot end (bottom, index 0)
 * - Wider at the grip end (top, last index)
 */
function bodyProfileAlongPath(pathPoints, bodyWidthMm, bodyDepthMm, gripScale, slotWidthMm, slotDepthMm) {
  const n = pathPoints.length
  const segLengths = []
  for (let i = 1; i < n; i++) {
    segLengths.push(vec3Len(vecSub(pathPoints[i], pathPoints[i - 1])))
  }
  const totalLen = segLengths.reduce((a, b) => a + b, 0)
  if (totalLen <= 1e-9) {
    return {
      widths: new Float64Array(n).fill(bodyWidthMm),
      depths: new Float64Array(n).fill(bodyDepthMm),
    }
  }

  const cumLen = [0]
  for (let i = 0; i < segLengths.length; i++) cumLen.push(cumLen[i] + segLengths[i])

  const widths = new Float64Array(n)
  const depths = new Float64Array(n)

  // Slot end needs to encompass the key bow
  const slotEndWidth = Math.max(slotWidthMm + 4, bodyWidthMm * 1.3)
  const slotEndDepth = Math.max(slotDepthMm + 6, bodyDepthMm * 1.3)
  // Grip end is enlarged for comfort
  const gripWidth = bodyWidthMm * Math.max(1.0, gripScale) * 1.4
  const gripDepth = bodyDepthMm * Math.max(1.0, gripScale) * 1.3

  for (let i = 0; i < n; i++) {
    const t = cumLen[i] / totalLen // 0 = slot end, 1 = grip end

    // Blend: slot end → body → grip end
    // Slot taper zone: 0..0.15
    // Body zone: 0.15..0.7
    // Grip taper zone: 0.7..1.0
    let w, d
    if (t < 0.15) {
      const f = t / 0.15
      w = slotEndWidth + (bodyWidthMm - slotEndWidth) * f
      d = slotEndDepth + (bodyDepthMm - slotEndDepth) * f
    } else if (t < 0.7) {
      w = bodyWidthMm
      d = bodyDepthMm
    } else {
      const f = (t - 0.7) / 0.3
      w = bodyWidthMm + (gripWidth - bodyWidthMm) * f
      d = bodyDepthMm + (gripDepth - bodyDepthMm) * f
    }

    widths[i] = w
    depths[i] = d
  }

  return { widths, depths }
}

// ─── Mechanical Design ───

export function computeMechanicalDesign(
  pathPoints, rawPoints, handleHeightMm,
  keyBowWidthMm, keyBowThicknessMm, keyTorqueNm,
  targetSafetyFactor, baseDims,
  handleWidthScale = 1.0, slotClearanceMm = 0.3, gripLengthScale = 1.0,
) {
  const safeHandleWidthScale = clamp(Number(handleWidthScale) || 1.0, 0.5, 2.8)
  const safeGripScale = clamp(Number(gripLengthScale) || 1.0, 0.5, 2.0)

  // Key slot dimensions
  const slotWidthMm = keyBowWidthMm + slotClearanceMm * 2
  const slotDepthMm = keyBowThicknessMm + slotClearanceMm * 2
  const slotLengthMm = Math.max(keyBowWidthMm * 0.6, 12) // depth of insertion

  // Lever geometry
  const leverArmMm = Math.max(Math.max(...pathPoints.map(p => p[0])), 6.0)
  const endpointSpanMm = Math.max(
    Math.abs(pathPoints[pathPoints.length - 1][2] - pathPoints[0][2]),
    MIN_ENDPOINT_SPAN_MM
  )

  let pathLengthMm = 0
  for (let i = 1; i < pathPoints.length; i++) {
    pathLengthMm += vec3Len(vecSub(pathPoints[i], pathPoints[i - 1]))
  }

  // Body cross-section
  const bodyWidthMm = Math.max(6.0, baseDims.baseBodyWidthMm * safeHandleWidthScale)
  const bodyDepthMm = Math.max(4.0, baseDims.baseBodyDepthMm * safeHandleWidthScale)

  // Wall thickness around the key slot
  const wallThicknessMm = Math.max(2.0, (bodyWidthMm - slotWidthMm) / 2)
  const wallThicknessDepthMm = Math.max(2.0, (bodyDepthMm + 6 - slotDepthMm) / 2)

  // Torque analysis
  const torqueNm = Math.max(0.1, keyTorqueNm)
  const leverArmM = leverArmMm / 1000.0

  // Force at the grip (F = T / r)
  const gripForceN = leverArmM > 1e-6 ? torqueNm / leverArmM : 999

  // Bending stress at the slot (weakest section)
  // Section modulus of rectangular section with slot hole:
  // Outer: bodyWidth × (slotDepth + 2*wallThickness)
  // Approximate as two side walls in bending
  const outerWidthM = bodyWidthMm / 1000
  const outerDepthM = (slotDepthMm + 2 * wallThicknessDepthMm) / 1000
  const slotWidthM = slotWidthMm / 1000
  const slotDepthM = slotDepthMm / 1000

  // I of outer rectangle - I of slot hole
  const iOuter = (outerWidthM * Math.pow(outerDepthM, 3)) / 12
  const iSlot = (slotWidthM * Math.pow(slotDepthM, 3)) / 12
  const iNet = Math.max(iOuter - iSlot, 1e-15)

  const cMax = outerDepthM / 2 // distance from neutral axis to outer fiber
  const bendingMoment = torqueNm // torque about the key axis acts as bending
  const bendingStress = (bendingMoment * cMax) / iNet

  const structuralSf = MATERIAL_TENSILE_STRESS_PA / Math.max(bendingStress, 1e-6)

  // Shear stress in slot walls
  const slotWallAreaM2 = 2 * (wallThicknessMm / 1000) * (slotLengthMm / 1000)
  const shearStress = gripForceN / Math.max(slotWallAreaM2, 1e-12)
  const slotShearSf = MATERIAL_SHEAR_STRESS_PA / Math.max(shearStress, 1e-6)

  const minimumSf = Math.min(structuralSf, slotShearSf)

  // Profile
  const profile = bodyProfileAlongPath(
    pathPoints, bodyWidthMm, bodyDepthMm, safeGripScale,
    slotWidthMm, slotDepthMm
  )

  // Notes
  const notes = []
  if (structuralSf < targetSafetyFactor) notes.push('Lever body bending stress exceeds target safety factor at the slot section.')
  if (slotShearSf < targetSafetyFactor) notes.push('Slot wall shear stress exceeds target. Increase wall thickness or handle width.')
  if (wallThicknessMm < 2.5) notes.push('Slot wall is thin; consider increasing handle width or reducing slot clearance.')
  if (leverArmMm < 20) notes.push('Lever arm is short; turning torque advantage is limited.')
  if (pathLengthMm < 0.3 * handleHeightMm) notes.push('Handle path is short relative to height; grip area may be limited.')
  if (slotWidthMm > bodyWidthMm * 0.85) notes.push('Key bow is wide relative to handle body; walls are thin.')

  return {
    profile,
    bodyWidthMm,
    bodyDepthMm,
    slotWidthMm,
    slotDepthMm,
    slotLengthMm,
    wallThicknessMm,
    wallThicknessDepthMm,
    leverArmMm,
    endpointSpanMm,
    pathLengthMm,
    structuralSf,
    slotShearSf,
    minimumSf,
    targetSafetyFactor,
    gripForceN,
    bendingStress,
    shearStress,
    torqueNm,
    notes,
  }
}

// ─── Mesh Generation ───

/**
 * Build a rectangular cross-section lever body along a 3D path
 * with varying width/depth.
 */
export function buildLeverMesh(pathPoints, widths, depths, sections = 4) {
  const n = pathPoints.length
  if (n < 2) throw new Error('Need at least 2 points for lever')

  // Tangents
  const tangents = []
  if (n === 2) {
    const dir = unit(vecSub(pathPoints[1], pathPoints[0]))
    tangents[0] = dir
    tangents[1] = dir
  } else {
    tangents[0] = unit(vecSub(pathPoints[1], pathPoints[0]))
    tangents[n - 1] = unit(vecSub(pathPoints[n - 1], pathPoints[n - 2]))
    for (let i = 1; i < n - 1; i++) {
      tangents[i] = unit(vecSub(pathPoints[i + 1], pathPoints[i - 1]))
    }
  }

  // Rounded rectangle cross-section
  // Generate profile points for a rounded rect
  function roundedRectProfile(w, h, cornerRadius, segments) {
    const pts = []
    const hw = w / 2
    const hh = h / 2
    const r = Math.min(cornerRadius, hw * 0.4, hh * 0.4)
    const cornerSegs = Math.max(2, Math.floor(segments / 4))

    // Four corners: top-right, top-left, bottom-left, bottom-right
    const corners = [
      { cx: hw - r, cy: hh - r, startAngle: 0 },
      { cx: -(hw - r), cy: hh - r, startAngle: Math.PI / 2 },
      { cx: -(hw - r), cy: -(hh - r), startAngle: Math.PI },
      { cx: hw - r, cy: -(hh - r), startAngle: 3 * Math.PI / 2 },
    ]

    for (const corner of corners) {
      for (let j = 0; j <= cornerSegs; j++) {
        const angle = corner.startAngle + (Math.PI / 2) * (j / cornerSegs)
        pts.push({
          y: corner.cy + r * Math.sin(angle),
          z: corner.cx + r * Math.cos(angle),
        })
      }
    }
    return pts
  }

  const profileSegs = 24 // total segments around cross-section
  const vertices = []
  let prevNormal = null

  for (let i = 0; i < n; i++) {
    const p = pathPoints[i]
    let t = tangents[i]
    if (vec3Len(t) <= 1e-12) t = [0, 0, 1]

    let normal
    if (prevNormal === null) {
      let ref = [0, 1, 0]
      if (Math.abs(dot(ref, t)) > 0.9) ref = [0, 0, 1]
      normal = unit(cross(t, ref))
    } else {
      normal = vecSub(prevNormal, vecScale(t, dot(prevNormal, t)))
      if (vec3Len(normal) <= 1e-10) {
        let ref = [0, 1, 0]
        if (Math.abs(dot(ref, t)) > 0.9) ref = [0, 0, 1]
        normal = unit(cross(t, ref))
      } else {
        normal = unit(normal)
      }
    }
    const binormal = unit(cross(t, normal))
    prevNormal = normal

    const w = widths[i]
    const d = depths[i]
    const cornerR = Math.min(w, d) * 0.2

    const profile = roundedRectProfile(w, d, cornerR, profileSegs)

    for (const pt of profile) {
      vertices.push(
        p[0] + pt.y * normal[0] + pt.z * binormal[0],
        p[1] + pt.y * normal[1] + pt.z * binormal[1],
        p[2] + pt.y * normal[2] + pt.z * binormal[2],
      )
    }
  }

  const ringSize = roundedRectProfile(1, 1, 0.2, profileSegs).length
  const indices = []

  // Side faces
  for (let i = 0; i < n - 1; i++) {
    const base0 = i * ringSize
    const base1 = (i + 1) * ringSize
    for (let j = 0; j < ringSize; j++) {
      const j1 = (j + 1) % ringSize
      const a = base0 + j
      const b = base0 + j1
      const c = base1 + j
      const d = base1 + j1
      indices.push(a, b, c)
      indices.push(b, d, c)
    }
  }

  // End caps (fan from center)
  const startCenterIdx = vertices.length / 3
  vertices.push(pathPoints[0][0], pathPoints[0][1], pathPoints[0][2])

  const endCenterIdx = vertices.length / 3
  vertices.push(
    pathPoints[n - 1][0],
    pathPoints[n - 1][1],
    pathPoints[n - 1][2],
  )

  const startBase = 0
  const endBase = (n - 1) * ringSize
  for (let j = 0; j < ringSize; j++) {
    const j1 = (j + 1) % ringSize
    indices.push(startCenterIdx, startBase + j1, startBase + j)
    indices.push(endCenterIdx, endBase + j, endBase + j1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(vertices), 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Build the key slot geometry — a rectangular pocket at the bottom endpoint
 */
export function buildKeySlotMesh(endpoint, slotWidthMm, slotDepthMm, slotLengthMm, wallThicknessMm) {
  // The slot housing is a box with a rectangular hole
  const outerW = slotWidthMm + wallThicknessMm * 2
  const outerD = slotDepthMm + wallThicknessMm * 2
  const outerH = slotLengthMm

  // Outer box
  const outerGeo = new THREE.BoxGeometry(outerD, outerW, outerH)

  // Inner slot (subtracted visually by making it a hole)
  // Since CSG is complex, we'll create the slot housing as a visible outer shell
  // and add the slot opening as a darker inset

  // Position at the endpoint, extending downward (negative Z)
  outerGeo.translate(
    endpoint[0] - outerD * 0.3, // slightly recessed
    endpoint[1],
    endpoint[2] - outerH * 0.5
  )

  return outerGeo
}

/**
 * Build the key slot opening (the visible slot hole)
 */
export function buildSlotOpeningMesh(endpoint, slotWidthMm, slotDepthMm, slotLengthMm) {
  const slotGeo = new THREE.BoxGeometry(
    slotDepthMm,
    slotWidthMm,
    slotLengthMm + 0.5 // slightly longer to punch through
  )

  slotGeo.translate(
    endpoint[0] - slotDepthMm * 0.3 + 0.1,
    endpoint[1],
    endpoint[2] - slotLengthMm * 0.5
  )

  return slotGeo
}

// ─── Strength Report ───

export function buildStrengthReport(design) {
  const r = (v) => Math.round(v * 100) / 100
  return {
    pass: design.minimumSf >= design.targetSafetyFactor,
    targetSafetyFactor: r(design.targetSafetyFactor),
    minimumSafetyFactor: r(design.minimumSf),
    structuralSafetyFactor: r(design.structuralSf),
    slotShearSafetyFactor: r(design.slotShearSf),
    bodyWidthMm: r(design.bodyWidthMm),
    bodyDepthMm: r(design.bodyDepthMm),
    slotWidthMm: r(design.slotWidthMm),
    slotDepthMm: r(design.slotDepthMm),
    slotLengthMm: r(design.slotLengthMm),
    wallThicknessMm: r(design.wallThicknessMm),
    handlePathLengthMm: r(design.pathLengthMm),
    leverArmMm: r(design.leverArmMm),
    endpointSpanMm: r(design.endpointSpanMm),
    appliedTorqueNm: r(design.torqueNm),
    gripForceN: r(design.gripForceN),
    bendingStressMPa: r(design.bendingStress / 1e6),
    shearStressMPa: r(design.shearStress / 1e6),
    notes: design.notes,
  }
}

// ─── Main Entry Point ───

/**
 * Generate a key turner handle from a drawn stroke.
 *
 * @param {Array} strokePoints - [{x, y}, ...] normalized 0-1
 * @param {Object} params
 * @returns {{ group: THREE.Group, strengthReport: Object, pathPoints: Array }}
 */
export function generateKeyHandle(strokePoints, params = {}) {
  const {
    imageWidthPx = 1000,
    imageHeightPx = 1000,
    handleHeightM = 0.08,
    handleWidthScale = 1.0,
    keyBowWidthMm = 22,
    keyBowThicknessMm = 2.5,
    keyTorqueNm = 1.5,
    slotClearanceMm = 0.3,
    gripLengthScale = 1.0,
    targetSafetyFactor = 3.0,
    smoothLevel = 3,
  } = params

  if (!strokePoints || strokePoints.length < 2) return null

  // 1. Smooth the stroke
  const smoothed = smoothPath(strokePoints, smoothLevel)
  if (smoothed.length < 2) return null

  // 2. Convert to [[x, y], ...] flat array format
  const rawPoints = smoothed.map(p => [p.x, p.y])

  // 3. Handle height in mm
  const handleHeightMm = Math.max(Number(handleHeightM) * 1000.0, MIN_ENDPOINT_SPAN_MM)

  // 4. Derive scale from endpoint pixel span
  const endpointSpan01 = Math.abs(rawPoints[rawPoints.length - 1][1] - rawPoints[0][1])
  const endpointSpanPx = endpointSpan01 * Math.max(imageHeightPx, 1)
  if (endpointSpanPx <= 1e-6) return null
  const derivedMmPerPixel = handleHeightMm / endpointSpanPx

  // 5. Auto-dimensions
  const baseDims = autoDimensions(handleHeightMm)

  // 6. Normalize to 3D path
  let pathPoints
  try {
    pathPoints = normalizePoints(rawPoints, imageWidthPx, imageHeightPx, derivedMmPerPixel)
    pathPoints = smoothCenterline3D(pathPoints, smoothLevel)
  } catch (e) {
    return null
  }

  // 7. Resample
  try {
    pathPoints = resamplePolyline3D(pathPoints, baseDims.resampleStepMm)
  } catch (e) {
    return null
  }

  // 8. Mechanical design
  const design = computeMechanicalDesign(
    pathPoints, rawPoints, handleHeightMm,
    keyBowWidthMm, keyBowThicknessMm, keyTorqueNm,
    targetSafetyFactor, baseDims,
    handleWidthScale, slotClearanceMm, gripLengthScale,
  )

  // 9. Build meshes
  const group = new THREE.Group()

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x4FC3F7, side: THREE.FrontSide, roughness: 0.32, metalness: 0.12,
  })
  const slotMat = new THREE.MeshStandardMaterial({
    color: 0x263238, side: THREE.FrontSide, roughness: 0.6, metalness: 0.05,
  })

  // Lever body
  const leverGeo = buildLeverMesh(
    pathPoints,
    design.profile.widths,
    design.profile.depths,
  )
  group.add(new THREE.Mesh(leverGeo, handleMat))

  // Key slot housing at the bottom endpoint
  const slotEndpoint = pathPoints[0]
  const slotHousingGeo = buildKeySlotMesh(
    slotEndpoint,
    design.slotWidthMm,
    design.slotDepthMm,
    design.slotLengthMm,
    design.wallThicknessMm,
  )
  group.add(new THREE.Mesh(slotHousingGeo, handleMat))

  // Slot opening (dark inset to show the hole)
  const slotOpeningGeo = buildSlotOpeningMesh(
    slotEndpoint,
    design.slotWidthMm,
    design.slotDepthMm,
    design.slotLengthMm,
  )
  group.add(new THREE.Mesh(slotOpeningGeo, slotMat))

  // Rotate to Y-up for Three.js scene
  group.rotation.x = -Math.PI / 2

  // 10. Strength report
  const strengthReport = buildStrengthReport(design)

  return { group, strengthReport, pathPoints }
}

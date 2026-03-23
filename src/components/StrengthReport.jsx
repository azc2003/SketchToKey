import { useMemo } from 'react'
import useStore from '../store'
import { generateKeyHandle } from '../utils/keyHandleGenerator'
import { sampleBezierSpline } from '../utils/bezierPath'

export default function StrengthReport() {
  const image = useStore(s => s.image)
  const curvePoints = useStore(s => s.curvePoints)

  const smoothLevel = useStore(s => s.smoothLevel)
  const handleHeightM = useStore(s => s.handleHeightM)
  const handleWidthScale = useStore(s => s.handleWidthScale)
  const keyBowWidthMm = useStore(s => s.keyBowWidthMm)
  const keyBowThicknessMm = useStore(s => s.keyBowThicknessMm)
  const keyTorqueNm = useStore(s => s.keyTorqueNm)
  const slotClearanceMm = useStore(s => s.slotClearanceMm)
  const gripLengthScale = useStore(s => s.gripLengthScale)
  const targetSafetyFactor = useStore(s => s.targetSafetyFactor)

  const inputStroke = useMemo(() => {
    if (curvePoints.length < 2) return null
    return sampleBezierSpline(curvePoints, 36)
  }, [curvePoints])

  const report = useMemo(() => {
    if (!inputStroke || inputStroke.length < 2) return null
    try {
      const result = generateKeyHandle(inputStroke, {
        imageWidthPx: image?.width || 1000,
        imageHeightPx: image?.height || 1000,
        handleHeightM,
        handleWidthScale,
        keyBowWidthMm,
        keyBowThicknessMm,
        keyTorqueNm,
        slotClearanceMm,
        gripLengthScale,
        targetSafetyFactor,
        smoothLevel,
      })
      return result?.strengthReport || null
    } catch {
      return null
    }
  }, [
    inputStroke,
    image,
    handleHeightM,
    handleWidthScale,
    keyBowWidthMm,
    keyBowThicknessMm,
    keyTorqueNm,
    slotClearanceMm,
    gripLengthScale,
    targetSafetyFactor,
    smoothLevel,
  ])

  if (!report) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#aaa',
          height: '100%',
          fontSize: 13,
          padding: 16,
          textAlign: 'center',
        }}
      >
        Draw a handle curve to see
        <br />
        the strength analysis
      </div>
    )
  }

  const pass = report.pass

  return (
    <div className="strength-report">
      <div className={`strength-banner ${pass ? 'pass' : 'fail'}`}>
        {pass ? 'PASS' : 'FAIL'} — Min SF: {report.minimumSafetyFactor}x (target: {report.targetSafetyFactor}x)
      </div>

      <h4>Safety Factors</h4>
      <table className="strength-table">
        <tbody>
          <Row
            label="Structural (bending)"
            value={`${report.structuralSafetyFactor}x`}
            warn={report.structuralSafetyFactor < report.targetSafetyFactor}
          />
          <Row
            label="Slot wall (shear)"
            value={`${report.slotShearSafetyFactor}x`}
            warn={report.slotShearSafetyFactor < report.targetSafetyFactor}
          />
          <Row label="Minimum" value={`${report.minimumSafetyFactor}x`} warn={!pass} />
        </tbody>
      </table>

      <h4>Lever Body</h4>
      <table className="strength-table">
        <tbody>
          <Row label="Body width" value={`${report.bodyWidthMm} mm`} />
          <Row label="Body depth" value={`${report.bodyDepthMm} mm`} />
          <Row label="Path length" value={`${report.handlePathLengthMm} mm`} />
          <Row label="Lever arm" value={`${report.leverArmMm} mm`} />
          <Row label="Endpoint span" value={`${report.endpointSpanMm} mm`} />
        </tbody>
      </table>

      <h4>Key Slot</h4>
      <table className="strength-table">
        <tbody>
          <Row label="Slot width" value={`${report.slotWidthMm} mm`} />
          <Row label="Slot depth" value={`${report.slotDepthMm} mm`} />
          <Row label="Slot length" value={`${report.slotLengthMm} mm`} />
          <Row label="Wall thickness" value={`${report.wallThicknessMm} mm`} />
        </tbody>
      </table>

      <h4>Loading</h4>
      <table className="strength-table">
        <tbody>
          <Row label="Applied torque" value={`${report.appliedTorqueNm} Nm`} />
          <Row label="Grip force" value={`${report.gripForceN} N`} />
          <Row label="Bending stress" value={`${report.bendingStressMPa} MPa`} />
          <Row label="Shear stress" value={`${report.shearStressMPa} MPa`} />
        </tbody>
      </table>

      {report.notes.length > 0 && (
        <>
          <h4>Notes</h4>
          <ul className="strength-notes">
            {report.notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function Row({ label, value, warn }) {
  return (
    <tr>
      <td>{label}</td>
      <td style={warn ? { color: '#C62828', fontWeight: 600 } : undefined}>{value}</td>
    </tr>
  )
}

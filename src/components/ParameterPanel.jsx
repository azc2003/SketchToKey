import useStore from '../store'

export default function ParameterPanel() {
  const handleHeightM = useStore(s => s.handleHeightM)
  const setHandleHeightM = useStore(s => s.setHandleHeightM)
  const handleWidthScale = useStore(s => s.handleWidthScale)
  const setHandleWidthScale = useStore(s => s.setHandleWidthScale)
  const keyBowWidthMm = useStore(s => s.keyBowWidthMm)
  const setKeyBowWidthMm = useStore(s => s.setKeyBowWidthMm)
  const keyBowThicknessMm = useStore(s => s.keyBowThicknessMm)
  const setKeyBowThicknessMm = useStore(s => s.setKeyBowThicknessMm)
  const keyTorqueNm = useStore(s => s.keyTorqueNm)
  const setKeyTorqueNm = useStore(s => s.setKeyTorqueNm)
  const slotClearanceMm = useStore(s => s.slotClearanceMm)
  const setSlotClearanceMm = useStore(s => s.setSlotClearanceMm)
  const gripLengthScale = useStore(s => s.gripLengthScale)
  const setGripLengthScale = useStore(s => s.setGripLengthScale)
  const targetSafetyFactor = useStore(s => s.targetSafetyFactor)
  const setTargetSafetyFactor = useStore(s => s.setTargetSafetyFactor)
  const smoothLevel = useStore(s => s.smoothLevel)
  const setSmoothLevel = useStore(s => s.setSmoothLevel)

  const sliders = [
    { label: 'Handle Height', value: handleHeightM, set: setHandleHeightM, min: 0.03, max: 0.2, step: 0.005, unit: ' m' },
    { label: 'Handle Width', value: handleWidthScale, set: setHandleWidthScale, min: 0.6, max: 2.0, step: 0.05, unit: 'x' },
    { label: 'Key Bow Width', value: keyBowWidthMm, set: setKeyBowWidthMm, min: 15, max: 35, step: 0.5, unit: ' mm' },
    { label: 'Key Thickness', value: keyBowThicknessMm, set: setKeyBowThicknessMm, min: 1, max: 5, step: 0.1, unit: ' mm' },
    { label: 'Turn Torque', value: keyTorqueNm, set: setKeyTorqueNm, min: 0.5, max: 5, step: 0.1, unit: ' Nm' },
    { label: 'Slot Clearance', value: slotClearanceMm, set: setSlotClearanceMm, min: 0.1, max: 1.0, step: 0.05, unit: ' mm' },
    { label: 'Grip Length', value: gripLengthScale, set: setGripLengthScale, min: 0.6, max: 2.0, step: 0.05, unit: 'x' },
    { label: 'Safety Factor', value: targetSafetyFactor, set: setTargetSafetyFactor, min: 1.5, max: 10, step: 0.5, unit: 'x' },
    { label: 'Smoothing', value: smoothLevel, set: setSmoothLevel, min: 1, max: 10, unit: '' },
  ]

  return (
    <div className="param-group">
      <h3>Parameters</h3>
      {sliders.map(s => (
        <div className="param-row" key={s.label}>
          <label>{s.label}</label>
          <input type="range" min={s.min} max={s.max} step={s.step || 1}
            value={s.value} onChange={e => s.set(Number(e.target.value))} />
          <span className="param-val">{s.value}{s.unit}</span>
        </div>
      ))}
    </div>
  )
}

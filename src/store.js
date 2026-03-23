import { create } from 'zustand'

const useStore = create((set) => ({
  // Image
  image: null,
  setImage: (img) => set({ image: img }),

  // Bezier anchor points (normalized 0-1)
  curvePoints: [],
  addCurvePoint: (pt) => set((s) => ({ curvePoints: [...s.curvePoints, pt] })),
  insertCurvePoint: (index, pt) => set((s) => {
    const i = Math.max(0, Math.min(index, s.curvePoints.length))
    const next = s.curvePoints.slice()
    next.splice(i, 0, pt)
    return { curvePoints: next }
  }),
  removeCurvePoint: (index) => set((s) => {
    if (index < 0 || index >= s.curvePoints.length) return {}
    const next = s.curvePoints.slice()
    next.splice(index, 1)
    return { curvePoints: next }
  }),
  updateCurvePoint: (index, pt) => set((s) => {
    if (index < 0 || index >= s.curvePoints.length) return {}
    const next = s.curvePoints.slice()
    next[index] = pt
    return { curvePoints: next }
  }),
  undoCurvePoint: () => set((s) => ({ curvePoints: s.curvePoints.slice(0, -1) })),
  clearCurvePoints: () => set({ curvePoints: [] }),

  // Path smoothing
  smoothLevel: 3,
  setSmoothLevel: (v) => set({ smoothLevel: v }),

  // Handle dimensions
  handleHeightM: 0.08,
  setHandleHeightM: (v) => set({ handleHeightM: v }),
  handleWidthScale: 1.0,
  setHandleWidthScale: (v) => set({ handleWidthScale: v }),

  // Key-specific parameters
  keyBowWidthMm: 22,
  setKeyBowWidthMm: (v) => set({ keyBowWidthMm: v }),
  keyBowThicknessMm: 2.5,
  setKeyBowThicknessMm: (v) => set({ keyBowThicknessMm: v }),
  keyTorqueNm: 1.5,
  setKeyTorqueNm: (v) => set({ keyTorqueNm: v }),
  slotClearanceMm: 0.3,
  setSlotClearanceMm: (v) => set({ slotClearanceMm: v }),
  gripLengthScale: 1.0,
  setGripLengthScale: (v) => set({ gripLengthScale: v }),

  // Safety
  targetSafetyFactor: 3.0,
  setTargetSafetyFactor: (v) => set({ targetSafetyFactor: v }),

  // STL export options
  stlBinary: true,
  setStlBinary: (v) => set({ stlBinary: v }),
}))

export default useStore

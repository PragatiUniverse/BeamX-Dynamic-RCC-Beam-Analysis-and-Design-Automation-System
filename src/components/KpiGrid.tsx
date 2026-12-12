import { BeamDesignOutput } from '../engine/types';

export function KpiGrid({ design }: { design: BeamDesignOutput }) {
  const { geometry, loads, diagrams, deflection, flexure, detailing, shear } = design;
  const maxShearAbs = Math.max(Math.abs(diagrams.maxPositiveShearKn), Math.abs(diagrams.maxNegativeShearKn));
  const maxMomentAbs = Math.max(Math.abs(diagrams.maxPositiveMomentKnm), Math.abs(diagrams.maxNegativeMomentKnm));

  const kpis = [
    {
      label: geometry.isContinuous ? `Total Length (${geometry.spanCount} Spans)` : 'Effective Span',
      value: `${geometry.effectiveSpanM.toFixed(3)} m`,
      sub: geometry.isContinuous
        ? `Governing span ${geometry.governingSpanM.toFixed(2)} m`
        : `Clear ${geometry.clearSpanM.toFixed(2)} m`,
    },
    { label: 'Beam Width (b)', value: `${geometry.beamWidthMm} mm`, sub: design.inputNormalized.sizingMode === 'auto' ? 'Auto-sized' : 'Manual' },
    { label: 'Beam Depth (D)', value: `${geometry.overallDepthMm} mm`, sub: `Effective d = ${geometry.effectiveDepthMm} mm` },
    { label: 'Self-Weight', value: `${loads.selfWeightKnM.toFixed(2)} kN/m`, sub: '25 kN/m³ RCC' },
    { label: 'Total Service Load', value: `${loads.totalServiceLoadKn.toFixed(1)} kN`, sub: `UDL ${loads.totalServiceUdlKnM.toFixed(2)} kN/m` },
    { label: 'Factored Load', value: `${loads.totalFactoredLoadKn.toFixed(1)} kN`, sub: `1.5(DL + LL)` },
    { label: 'Max Shear Force', value: `${maxShearAbs.toFixed(2)} kN`, sub: `Crit V_u = ${shear.criticalShearFactoredKn.toFixed(2)} kN` },
    { label: 'Max Bending Moment', value: `${maxMomentAbs.toFixed(2)} kN·m`, sub: `M_u,cap = ${flexure.governing.momentCapacityKnm.toFixed(1)} kN·m` },
    {
      label: 'Max Deflection',
      value: `${deflection.totalLongTermDeflectionMm.toFixed(2)} mm`,
      sub: `Limit ${deflection.permissibleTotalMm.toFixed(2)} mm (L/250)`,
      alert: deflection.totalLongTermDeflectionMm > deflection.permissibleTotalMm,
    },
    { label: 'Required Steel (A_st)', value: `${flexure.governing.astRequiredMm2.toFixed(0)} mm²`, sub: `Min ${flexure.governing.astMinMm2.toFixed(0)} mm²` },
    { label: 'Provided Steel (A_st)', value: `${flexure.governing.astProvidedMm2.toFixed(0)} mm²`, sub: `${flexure.governing.sectionClassification}` },
    { label: 'Main Bars', value: detailing.bottomBarLayout.label, sub: `Top: ${detailing.topBarLayout.label}` },
    { label: 'Shear Stirrups', value: shear.stirrupLabel, sub: `tau_v = ${shear.nominalShearStressMpa.toFixed(2)} / ${shear.tauCMaxMpa} MPa` },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
      {kpis.map((kpi) => (
        <div
          key={kpi.label}
          className={`bg-white border rounded-xl px-4 py-3.5 ${
            kpi.alert ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
          }`}
        >
          <div className="text-xs text-slate-500 font-medium truncate">{kpi.label}</div>
          <div
            className={`mt-1 font-mono-nums text-base font-semibold tracking-tight truncate ${
              kpi.alert ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {kpi.value}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate">{kpi.sub}</div>
        </div>
      ))}
    </div>
  );
}

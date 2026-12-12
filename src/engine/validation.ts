import { BeamInput, ConcreteGrade, SteelGrade } from './types';

export const CONCRETE_PROPERTIES: Record<ConcreteGrade, { fck: number; tauCMax: number; tauBdPlain: number }> = {
  M20: { fck: 20, tauCMax: 2.8, tauBdPlain: 1.2 },
  M25: { fck: 25, tauCMax: 3.1, tauBdPlain: 1.4 },
  M30: { fck: 30, tauCMax: 3.5, tauBdPlain: 1.5 },
  M35: { fck: 35, tauCMax: 3.7, tauBdPlain: 1.7 },
  M40: { fck: 40, tauCMax: 4.0, tauBdPlain: 1.9 },
};

export const STEEL_PROPERTIES: Record<SteelGrade, { fy: number; xuMaxByD: number; es: number }> = {
  Fe415: { fy: 415, xuMaxByD: 0.48, es: 200000 },
  Fe500: { fy: 500, xuMaxByD: 0.46, es: 200000 },
};

export function validateBeamInput(input: BeamInput): string[] {
  const errors: string[] = [];

  if (input.supportCondition === 'continuous') {
    const spans = input.continuousSpans ?? [];
    if (spans.length < 2 || spans.length > 6) {
      errors.push('Continuous beams require between 2 and 6 spans.');
    }
    spans.forEach((sp, idx) => {
      if (!Number.isFinite(sp.clearSpanM) || sp.clearSpanM <= 0.5 || sp.clearSpanM > 25) {
        errors.push(`Span #${idx + 1} clear span must be between 0.5 m and 25.0 m.`);
      }
      if (!Number.isFinite(sp.liveLoadKnM) || sp.liveLoadKnM < 0 || sp.liveLoadKnM > 500) {
        errors.push(`Span #${idx + 1} live load UDL must be between 0 and 500 kN/m.`);
      }
      if (!Number.isFinite(sp.additionalDeadLoadKnM) || sp.additionalDeadLoadKnM < 0 || sp.additionalDeadLoadKnM > 500) {
        errors.push(`Span #${idx + 1} additional dead load UDL must be between 0 and 500 kN/m.`);
      }
    });
    const intSupW = input.intermediateSupportWidthMm ?? 300;
    if (!Number.isFinite(intSupW) || intSupW < 100 || intSupW > 1500) {
      errors.push('Intermediate support width must be between 100 mm and 1500 mm.');
    }
    const redist = input.momentRedistributionPercent ?? 0;
    if (!Number.isFinite(redist) || redist < 0 || redist > 30) {
      errors.push('Moment redistribution percentage must be between 0% and 30% (IS 456:2000 Cl. 37.1.1).');
    }
  } else {
    if (!Number.isFinite(input.clearSpanM) || input.clearSpanM <= 0.3 || input.clearSpanM > 30) {
      errors.push('Clear span must be between 0.3 m and 30.0 m.');
    }
    if (!Number.isFinite(input.liveLoadKnM) || input.liveLoadKnM < 0 || input.liveLoadKnM > 500) {
      errors.push('Live load UDL must be between 0 and 500 kN/m.');
    }
    if (!Number.isFinite(input.additionalDeadLoadKnM) || input.additionalDeadLoadKnM < 0 || input.additionalDeadLoadKnM > 500) {
      errors.push('Additional dead load UDL must be between 0 and 500 kN/m.');
    }
  }

  if (!Number.isFinite(input.supportWidthLeftMm) || input.supportWidthLeftMm < 100 || input.supportWidthLeftMm > 1500) {
    errors.push('Left support width must be between 100 mm and 1500 mm.');
  }
  if (
    input.supportCondition !== 'cantilever' &&
    (!Number.isFinite(input.supportWidthRightMm) || input.supportWidthRightMm < 100 || input.supportWidthRightMm > 1500)
  ) {
    errors.push('Right support width must be between 100 mm and 1500 mm.');
  }
  if (!Number.isFinite(input.clearCoverMm) || input.clearCoverMm < 15 || input.clearCoverMm > 75) {
    errors.push('Clear cover must be between 15 mm and 75 mm (IS 456 Table 16 min nominal cover for beams >= 20 mm).');
  }
  if (!Number.isFinite(input.aggregateSizeMm) || input.aggregateSizeMm < 10 || input.aggregateSizeMm > 40) {
    errors.push('Nominal maximum aggregate size must be between 10 mm and 40 mm.');
  }

  if (input.sizingMode === 'manual') {
    if (!Number.isFinite(input.beamWidthMm) || input.beamWidthMm < 150 || input.beamWidthMm > 1500) {
      errors.push('Manual beam width must be between 150 mm and 1500 mm.');
    }
    if (!Number.isFinite(input.overallDepthMm) || input.overallDepthMm < 200 || input.overallDepthMm > 2500) {
      errors.push('Manual overall depth must be between 200 mm and 2500 mm.');
    }
    if (
      Number.isFinite(input.overallDepthMm) &&
      Number.isFinite(input.clearCoverMm) &&
      input.overallDepthMm - input.clearCoverMm - 30 <= 80
    ) {
      errors.push('Overall depth is too small relative to clear cover to accommodate reinforcement.');
    }
  }

  const maxSpanBound =
    input.supportCondition === 'continuous'
      ? (input.continuousSpans ?? []).reduce((s, sp) => s + (Number.isFinite(sp.clearSpanM) ? sp.clearSpanM : 0), 0) + 2.0
      : input.clearSpanM + 1.0;

  for (let i = 0; i < input.pointLoads.length; i++) {
    const pl = input.pointLoads[i];
    if (!Number.isFinite(pl.magnitudeKn) || pl.magnitudeKn < 0 || pl.magnitudeKn > 2000) {
      errors.push(`Point load #${i + 1} magnitude must be between 0 and 2000 kN.`);
    }
    if (!Number.isFinite(pl.positionM) || pl.positionM < 0 || pl.positionM > maxSpanBound) {
      errors.push(`Point load #${i + 1} position (${pl.positionM} m) must lie along the beam span.`);
    }
  }

  return errors;
}

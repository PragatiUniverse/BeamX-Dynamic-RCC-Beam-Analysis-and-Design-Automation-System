import { selectReinforcementBars } from './reinforcement';
import {
  BeamInput,
  EffectiveGeometry,
  EquationStep,
  FlexuralZoneResult,
  SteelGrade,
} from './types';

/**
 * IS 456:2000 Fig. 23B design stress-strain interpolation for HYSD bars in compression.
 */
export function getCompressionSteelStressMpa(steelGrade: SteelGrade, strainSc: number): number {
  const eps = Math.max(0, strainSc);
  const es = 200000;

  if (steelGrade === 'Fe415') {
    const pts: [number, number][] = [
      [0.00144, 288.7],
      [0.00163, 306.7],
      [0.00192, 324.8],
      [0.00241, 342.8],
      [0.00276, 351.8],
      [0.0038, 360.9],
    ];
    if (eps <= pts[0][0]) return Math.min(288.7, eps * es);
    for (let i = 1; i < pts.length; i++) {
      if (eps <= pts[i][0]) {
        const [e0, s0] = pts[i - 1];
        const [e1, s1] = pts[i];
        return s0 + ((eps - e0) / (e1 - e0)) * (s1 - s0);
      }
    }
    return 360.9;
  }

  // Fe500
  const pts: [number, number][] = [
    [0.00174, 347.8],
    [0.00195, 369.6],
    [0.00226, 391.3],
    [0.00277, 413.0],
    [0.00312, 423.9],
    [0.00417, 434.8],
  ];
  if (eps <= pts[0][0]) return Math.min(347.8, eps * es);
  for (let i = 1; i < pts.length; i++) {
    if (eps <= pts[i][0]) {
      const [e0, s0] = pts[i - 1];
      const [e1, s1] = pts[i];
      return s0 + ((eps - e0) / (e1 - e0)) * (s1 - s0);
    }
  }
  return 434.8;
}

export function designFlexuralZone(params: {
  zoneName: 'Positive (Sagging)' | 'Negative (Hogging)';
  designMomentKnm: number;
  geometry: EffectiveGeometry;
  fckMpa: number;
  fyMpa: number;
  xuMaxByD: number;
  steelGrade: SteelGrade;
  input: BeamInput;
  stirrupDiaMm: number;
}): FlexuralZoneResult {
  const {
    zoneName,
    designMomentKnm,
    geometry,
    fckMpa,
    fyMpa,
    xuMaxByD,
    steelGrade,
    input,
    stirrupDiaMm,
  } = params;

  const b = geometry.beamWidthMm;
  const D = geometry.overallDepthMm;
  const d = geometry.effectiveDepthMm;
  const dPrime = geometry.topEffectiveCoverMm;
  const xuMax = xuMaxByD * d;

  // IS 456 Annex G-1.1(c): Mu,lim = 0.36 * (xu,max/d) * (1 - 0.42 * xu,max/d) * fck * b * d^2
  const muLimNmm = 0.36 * xuMaxByD * (1 - 0.42 * xuMaxByD) * fckMpa * b * d * d;
  const muLimKnm = muLimNmm / 1e6;

  const muAbsKnm = Math.max(0, Math.abs(designMomentKnm));
  const muNmm = muAbsKnm * 1e6;

  // Minimum and Maximum tensile reinforcement (IS 456 Cl. 26.5.1.1)
  const astMinMm2 = (0.85 * b * d) / fyMpa;
  const astMaxMm2 = 0.04 * b * D;

  const requiresCompressionSteel = muAbsKnm > muLimKnm;
  const useDoubly =
    input.reinforcementPreference === 'doubly' ||
    (input.reinforcementPreference === 'auto' && requiresCompressionSteel);

  const equations: EquationStep[] = [
    {
      label: 'Limiting Neutral Axis Depth',
      formula: 'x_u,max = (x_u,max/d) * d',
      substitution: `${xuMaxByD.toFixed(2)} * ${d.toFixed(1)}`,
      result: xuMax.toFixed(1),
      unit: 'mm',
      clause: 'IS 456:2000 Cl. 38.1',
    },
    {
      label: 'Limiting Moment of Resistance',
      formula: 'M_u,lim = 0.36 * (x_u,max/d) * (1 - 0.42 * x_u,max/d) * f_ck * b * d^2',
      substitution: `0.36 * ${xuMaxByD.toFixed(2)} * ${(1 - 0.42 * xuMaxByD).toFixed(3)} * ${fckMpa} * ${b} * ${d.toFixed(1)}^2 / 10^6`,
      result: muLimKnm.toFixed(2),
      unit: 'kN·m',
      clause: 'IS 456:2000 Annex G-1.1',
    },
  ];

  let astRequiredMm2 = 0;
  let ascRequiredMm2 = 0;
  let fscMpa = 0;

  if (!requiresCompressionSteel) {
    // Singly reinforced quadratic solution (IS 456 Annex G-1.1b)
    const term = Math.max(0, 1 - (4.6 * muNmm) / (fckMpa * b * d * d));
    const astCalc = ((0.5 * fckMpa) / fyMpa) * (1 - Math.sqrt(term)) * b * d;
    astRequiredMm2 = Math.max(astCalc, astMinMm2);

    equations.push({
      label: 'Required Tensile Steel Area (Singly)',
      formula: 'A_st,req = (0.5 * f_ck / f_y) * [1 - sqrt(1 - 4.6*M_u/(f_ck*b*d^2))] * b * d',
      substitution: `calc = ${astCalc.toFixed(1)} mm², A_st,min = ${astMinMm2.toFixed(1)} mm²`,
      result: astRequiredMm2.toFixed(1),
      unit: 'mm²',
      clause: 'IS 456:2000 Annex G-1.1 / Cl. 26.5.1.1',
    });

    if (input.reinforcementPreference === 'doubly') {
      ascRequiredMm2 = astMinMm2 * 0.5;
    }
  } else {
    // Doubly reinforced design (IS 456 Annex G-1.2)
    const mu2Nmm = muNmm - muLimNmm;
    const ast1 = (0.36 * fckMpa * b * xuMax) / (0.87 * fyMpa);
    const strainSc = 0.0035 * (1 - dPrime / xuMax);
    fscMpa = getCompressionSteelStressMpa(steelGrade, strainSc);
    const netFsc = Math.max(50, fscMpa - 0.447 * fckMpa);
    ascRequiredMm2 = mu2Nmm / (netFsc * Math.max(40, d - dPrime));
    const ast2 = (ascRequiredMm2 * netFsc) / (0.87 * fyMpa);
    astRequiredMm2 = Math.max(ast1 + ast2, astMinMm2);

    equations.push({
      label: 'Compression Steel Strain & Stress',
      formula: 'eps_sc = 0.0035 * (1 - d\' / x_u,max)',
      substitution: `0.0035 * (1 - ${dPrime.toFixed(1)} / ${xuMax.toFixed(1)}) = ${strainSc.toFixed(5)} => f_sc = ${fscMpa.toFixed(1)} MPa`,
      result: fscMpa.toFixed(1),
      unit: 'MPa',
      clause: 'IS 456:2000 Cl. 38.1 / Fig. 23B',
    });
    equations.push({
      label: 'Required Compression Steel Area',
      formula: 'A_sc,req = (M_u - M_u,lim) / [(f_sc - 0.447*f_ck) * (d - d\')]',
      substitution: `${(mu2Nmm / 1e6).toFixed(2)}*10^6 / [(${fscMpa.toFixed(1)} - ${(0.447 * fckMpa).toFixed(2)}) * ${(d - dPrime).toFixed(1)}]`,
      result: ascRequiredMm2.toFixed(1),
      unit: 'mm²',
      clause: 'IS 456:2000 Annex G-1.2',
    });
    equations.push({
      label: 'Required Tensile Steel Area (Doubly)',
      formula: 'A_st,req = A_st1 + A_st2',
      substitution: `${ast1.toFixed(1)} + ${ast2.toFixed(1)}`,
      result: astRequiredMm2.toFixed(1),
      unit: 'mm²',
      clause: 'IS 456:2000 Annex G-1.2',
    });
  }

  // Select practical bars
  const mainBars = selectReinforcementBars({
    requiredAreaMm2: astRequiredMm2,
    beamWidthMm: b,
    clearCoverMm: input.clearCoverMm,
    stirrupDiaMm,
    aggregateSizeMm: input.aggregateSizeMm,
    minBars: 2,
    isHanger: false,
  });

  const compBars =
    ascRequiredMm2 > 0 && useDoubly
      ? selectReinforcementBars({
          requiredAreaMm2: ascRequiredMm2,
          beamWidthMm: b,
          clearCoverMm: input.clearCoverMm,
          stirrupDiaMm,
          aggregateSizeMm: input.aggregateSizeMm,
          minBars: 2,
          isHanger: false,
        })
      : selectReinforcementBars({
          requiredAreaMm2: 0,
          beamWidthMm: b,
          clearCoverMm: input.clearCoverMm,
          stirrupDiaMm,
          aggregateSizeMm: input.aggregateSizeMm,
          minBars: 2,
          isHanger: true,
        });

  const astProvidedMm2 = mainBars.areaProvidedMm2;
  const ascProvidedMm2 = ascRequiredMm2 > 0 && useDoubly ? compBars.areaProvidedMm2 : 0;

  // Actual neutral axis depth & moment capacity with provided steel
  let xuMm = 0;
  let momentCapacityKnm = 0;
  let sectionClassification: FlexuralZoneResult['sectionClassification'] = 'Under-Reinforced';

  if (ascProvidedMm2 === 0) {
    xuMm = (0.87 * fyMpa * astProvidedMm2) / (0.36 * fckMpa * b);
    if (xuMm > xuMax + 0.5) {
      sectionClassification = 'Over-Reinforced';
      // IS 456 limits capacity to Mu,lim to prevent brittle failure
      momentCapacityKnm = muLimKnm;
    } else if (Math.abs(xuMm - xuMax) <= 0.5) {
      sectionClassification = 'Balanced';
      momentCapacityKnm = (0.87 * fyMpa * astProvidedMm2 * (d - 0.42 * xuMm)) / 1e6;
    } else {
      sectionClassification = 'Under-Reinforced';
      momentCapacityKnm = (0.87 * fyMpa * astProvidedMm2 * (d - 0.42 * xuMm)) / 1e6;
    }
  } else {
    const netFsc = Math.max(50, fscMpa - 0.447 * fckMpa);
    const fNet = 0.87 * fyMpa * astProvidedMm2 - ascProvidedMm2 * netFsc;
    xuMm = Math.max(dPrime, fNet / (0.36 * fckMpa * b));
    if (xuMm > xuMax + 0.5) {
      sectionClassification = 'Over-Reinforced';
      momentCapacityKnm =
        (0.36 * fckMpa * b * xuMax * (d - 0.42 * xuMax) + ascProvidedMm2 * netFsc * (d - dPrime)) / 1e6;
    } else {
      sectionClassification = Math.abs(xuMm - xuMax) <= 0.5 ? 'Balanced' : 'Under-Reinforced';
      momentCapacityKnm =
        (0.36 * fckMpa * b * xuMm * (d - 0.42 * xuMm) + ascProvidedMm2 * netFsc * (d - dPrime)) / 1e6;
    }
  }

  // If user forced Singly Reinforced when Mu > Mu,lim, fail flexure check!
  const singlyViolation = requiresCompressionSteel && input.reinforcementPreference === 'singly';
  const limitsOk = astProvidedMm2 >= astMinMm2 && astProvidedMm2 <= astMaxMm2 && ascProvidedMm2 <= astMaxMm2;
  const capacityOk = momentCapacityKnm >= muAbsKnm - 0.05;
  const ductilityOk = sectionClassification !== 'Over-Reinforced';
  const flexureOk = !singlyViolation && limitsOk && capacityOk && ductilityOk;

  equations.push({
    label: 'Actual Neutral Axis Depth (Provided Steel)',
    formula: 'x_u = (0.87*f_y*A_st,prov - A_sc*(f_sc - 0.447*f_ck)) / (0.36*f_ck*b)',
    substitution: `x_u = ${xuMm.toFixed(1)} mm vs x_u,max = ${xuMax.toFixed(1)} mm`,
    result: xuMm.toFixed(1),
    unit: 'mm',
    clause: 'IS 456:2000 Annex G-1.1',
  });
  equations.push({
    label: 'Design Moment Capacity',
    formula: 'M_u,cap >= M_u',
    substitution: `${momentCapacityKnm.toFixed(2)} kN·m vs ${muAbsKnm.toFixed(2)} kN·m`,
    result: momentCapacityKnm.toFixed(2),
    unit: 'kN·m',
    clause: 'IS 456:2000 Cl. 38.1',
  });

  return {
    zoneName,
    designMomentKnm: Number(muAbsKnm.toFixed(2)),
    muLimKnm: Number(muLimKnm.toFixed(2)),
    requiresCompressionSteel,
    isDoublyReinforced: ascProvidedMm2 > 0,
    sectionClassification,
    xuMm: Number(xuMm.toFixed(1)),
    xuMaxMm: Number(xuMax.toFixed(1)),
    astRequiredMm2: Number(astRequiredMm2.toFixed(1)),
    ascRequiredMm2: Number(ascRequiredMm2.toFixed(1)),
    astMinMm2: Number(astMinMm2.toFixed(1)),
    astMaxMm2: Number(astMaxMm2.toFixed(1)),
    astProvidedMm2: Number(astProvidedMm2.toFixed(1)),
    ascProvidedMm2: Number(ascProvidedMm2.toFixed(1)),
    momentCapacityKnm: Number(momentCapacityKnm.toFixed(2)),
    utilizationRatio: momentCapacityKnm > 0 ? Number((muAbsKnm / momentCapacityKnm).toFixed(3)) : 9.99,
    mainBars,
    compBars,
    flexureOk,
    equations,
  };
}

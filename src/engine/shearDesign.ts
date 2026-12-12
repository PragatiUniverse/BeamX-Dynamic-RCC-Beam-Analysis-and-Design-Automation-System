import { barAreaMm2 } from './reinforcement';
import {
  BeamInput,
  DesignStatus,
  DiagramSeries,
  EffectiveGeometry,
  EquationStep,
  LoadSummary,
  ShearResult,
} from './types';

/**
 * IS 456:2000 Table 19 continuous formula (SP 24) for design shear strength of concrete tau_c (MPa).
 */
export function computeDesignConcreteShearStrengthMpa(fckMpa: number, ptPercent: number): number {
  const pt = Math.min(3.0, Math.max(0.15, ptPercent));
  const beta = Math.max(1.0, (0.8 * fckMpa) / (6.89 * pt));
  const tauC = (0.85 * Math.sqrt(0.8 * fckMpa) * (Math.sqrt(1 + 5 * beta) - 1)) / (6 * beta);
  return Number(tauC.toFixed(3));
}

export function designShear(params: {
  input: BeamInput;
  geometry: EffectiveGeometry;
  loads: LoadSummary;
  diagrams: Omit<DiagramSeries, 'deflectionImmediateMm' | 'deflectionTotalMm'>;
  astProvidedMm2: number;
  fckMpa: number;
  fyMpa: number;
  tauCMaxMpa: number;
}): ShearResult {
  const { input, geometry, loads, diagrams, astProvidedMm2, fckMpa, fyMpa, tauCMaxMpa } = params;
  const b = geometry.beamWidthMm;
  const d = geometry.effectiveDepthMm;
  const L = geometry.effectiveSpanM;

  const maxShearFactoredKn = Math.max(
    Math.abs(diagrams.maxPositiveShearKn),
    Math.abs(diagrams.maxNegativeShearKn)
  );

  // Critical section at distance d from face of support (IS 456 Cl. 22.6.2)
  // For cantilever, critical section is at face of support (x = 0)
  const dM = d / 1000;
  let criticalShearFactoredKn = maxShearFactoredKn;
  let criticalSectionFromSupportM = 0;

  const interpShearAt = (xTarget: number): number => {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < diagrams.xM.length; i++) {
      const dist = Math.abs(diagrams.xM[i] - xTarget);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return Math.abs(diagrams.shearFactoredKn[bestIdx]);
  };

  if (geometry.isContinuous) {
    const intSupW = input.intermediateSupportWidthMm ?? 300;
    let bestCrit = 0;
    let bestOffset = 0;
    for (const sp of geometry.spans) {
      const bsL = sp.index === 0 ? input.supportWidthLeftMm : intSupW;
      const bsR = sp.index === geometry.spanCount - 1 ? input.supportWidthRightMm : intSupW;
      const faceL = sp.startXM + Math.min(sp.effectiveSpanM * 0.25, bsL / 2000);
      const critL = Math.min(sp.startXM + sp.effectiveSpanM * 0.4, faceL + dM);
      const faceR = sp.endXM - Math.min(sp.effectiveSpanM * 0.25, bsR / 2000);
      const critR = Math.max(sp.endXM - sp.effectiveSpanM * 0.4, faceR - dM);

      const plNearL = loads.pointLoadsNormalized.some(
        (pl) => pl.clampedPositionM >= sp.startXM - 0.01 && pl.clampedPositionM <= critL + 0.01
      );
      const plNearR = loads.pointLoadsNormalized.some(
        (pl) => pl.clampedPositionM <= sp.endXM + 0.01 && pl.clampedPositionM >= critR - 0.01
      );

      const vL = plNearL ? interpShearAt(sp.startXM + 0.002) : interpShearAt(critL);
      const vR = plNearR ? interpShearAt(sp.endXM - 0.002) : interpShearAt(critR);

      if (vL > bestCrit) {
        bestCrit = vL;
        bestOffset = plNearL ? 0 : critL - sp.startXM;
      }
      if (vR > bestCrit) {
        bestCrit = vR;
        bestOffset = plNearR ? 0 : sp.endXM - critR;
      }
    }
    criticalShearFactoredKn = bestCrit;
    criticalSectionFromSupportM = bestOffset;
  } else if (input.supportCondition !== 'cantilever') {
    const faceLeftM = Math.min(L * 0.25, input.supportWidthLeftMm / 2000);
    const critLeftM = Math.min(L * 0.4, faceLeftM + dM);
    const faceRightM = Math.max(L * 0.75, L - input.supportWidthRightMm / 2000);
    const critRightM = Math.max(L * 0.6, faceRightM - dM);

    const hasPointLoadNearLeft = loads.pointLoadsNormalized.some(
      (pl) => pl.clampedPositionM <= critLeftM + 0.01
    );
    const hasPointLoadNearRight = loads.pointLoadsNormalized.some(
      (pl) => pl.clampedPositionM >= critRightM - 0.01
    );

    const vLeft = hasPointLoadNearLeft ? Math.abs(diagrams.shearFactoredKn[0]) : interpShearAt(critLeftM);
    const vRight = hasPointLoadNearRight
      ? Math.abs(diagrams.shearFactoredKn[diagrams.shearFactoredKn.length - 1])
      : interpShearAt(critRightM);

    if (vLeft >= vRight) {
      criticalShearFactoredKn = vLeft;
      criticalSectionFromSupportM = hasPointLoadNearLeft ? 0 : critLeftM;
    } else {
      criticalShearFactoredKn = vRight;
      criticalSectionFromSupportM = hasPointLoadNearRight ? 0 : L - critRightM;
    }
  }

  const nominalShearStressMpa = (criticalShearFactoredKn * 1000) / (b * d);
  const ptPercent = (100 * astProvidedMm2) / (b * d);
  const tauCMpa = computeDesignConcreteShearStrengthMpa(fckMpa, ptPercent);

  // IS 456 Cl. 40.4 Note: fy for shear reinforcement shall not be taken > 415 MPa
  const fyShear = Math.min(fyMpa, 415);

  const vcKn = (tauCMpa * b * d) / 1000;
  const vusKn = Math.max(0, criticalShearFactoredKn - vcKn);

  const codeMaxSpacingMm = Math.min(0.75 * d, 300);

  // Determine stirrup diameter and legs
  const diaCandidates: (8 | 10 | 12)[] =
    input.stirrupDiaPreference === 'auto' ? [8, 10, 12] : [input.stirrupDiaPreference];

  let chosenDia: number = diaCandidates[0];
  let chosenLegs = b >= 450 ? 4 : 2;
  let calculatedSpacingMm = codeMaxSpacingMm;
  let minReinfMaxSpacingMm = codeMaxSpacingMm;
  let providedSpacingMm = 150;

  for (const legs of b >= 450 ? [4, 2] : [2, 4]) {
    let foundPractical = false;
    for (const dia of diaCandidates) {
      const asv = legs * barAreaMm2(dia);
      const svMinReinf = (0.87 * fyShear * asv) / (0.4 * b); // Cl. 26.5.1.6
      const svCalc = vusKn > 0.01 ? (0.87 * fyShear * asv * d) / (vusKn * 1000) : codeMaxSpacingMm;
      const governing = Math.min(svCalc, svMinReinf, codeMaxSpacingMm);
      const rounded = Math.floor(governing / 10) * 10;

      chosenDia = dia;
      chosenLegs = legs;
      calculatedSpacingMm = svCalc;
      minReinfMaxSpacingMm = svMinReinf;
      providedSpacingMm = Math.max(50, rounded);

      if (rounded >= 100) {
        foundPractical = true;
        break;
      }
    }
    if (foundPractical) break;
  }

  let shearStatus: DesignStatus = 'SAFE';
  if (nominalShearStressMpa > tauCMaxMpa) {
    shearStatus = 'UNSAFE';
  } else if (providedSpacingMm < 75) {
    shearStatus = 'REQUIRES REVISION';
  }

  const equations: EquationStep[] = [
    {
      label: 'Nominal Shear Stress',
      formula: 'tau_v = V_u,crit * 1000 / (b * d)',
      substitution: `${criticalShearFactoredKn.toFixed(2)} * 1000 / (${b} * ${d.toFixed(1)})`,
      result: nominalShearStressMpa.toFixed(3),
      unit: 'MPa',
      clause: 'IS 456:2000 Cl. 40.1',
    },
    {
      label: 'Percentage Tensile Reinforcement',
      formula: 'p_t = 100 * A_st,prov / (b * d)',
      substitution: `100 * ${astProvidedMm2.toFixed(1)} / (${b} * ${d.toFixed(1)})`,
      result: ptPercent.toFixed(3),
      unit: '%',
      clause: 'IS 456:2000 Table 19',
    },
    {
      label: 'Design Shear Strength of Concrete',
      formula: 'tau_c = f(f_ck, p_t) per Table 19',
      substitution: `f_ck = ${fckMpa} MPa, p_t = ${ptPercent.toFixed(2)}% (tau_c,max = ${tauCMaxMpa} MPa)`,
      result: tauCMpa.toFixed(3),
      unit: 'MPa',
      clause: 'IS 456:2000 Table 19 & 20',
    },
    {
      label: 'Balance Shear Carried by Stirrups',
      formula: 'V_us = max(0, V_u,crit - tau_c * b * d / 1000)',
      substitution: `${criticalShearFactoredKn.toFixed(2)} - ${vcKn.toFixed(2)}`,
      result: vusKn.toFixed(2),
      unit: 'kN',
      clause: 'IS 456:2000 Cl. 40.4',
    },
    {
      label: 'Stirrup Spacing',
      formula: 's_v = min(0.87*f_y*A_sv*d/V_us, 0.87*f_y*A_sv/(0.4*b), 0.75*d, 300)',
      substitution: `${chosenLegs}-legged Ø${chosenDia}mm => min(${calculatedSpacingMm.toFixed(0)}, ${minReinfMaxSpacingMm.toFixed(0)}, ${codeMaxSpacingMm.toFixed(0)})`,
      result: providedSpacingMm.toString(),
      unit: 'mm c/c',
      clause: 'IS 456:2000 Cl. 26.5.1.5 / 26.5.1.6',
    },
  ];

  return {
    maxShearFactoredKn: Number(maxShearFactoredKn.toFixed(2)),
    criticalShearFactoredKn: Number(criticalShearFactoredKn.toFixed(2)),
    criticalSectionFromSupportM: Number(criticalSectionFromSupportM.toFixed(3)),
    nominalShearStressMpa: Number(nominalShearStressMpa.toFixed(3)),
    tauCMaxMpa,
    ptPercent: Number(ptPercent.toFixed(3)),
    tauCMpa,
    vusKn: Number(vusKn.toFixed(2)),
    stirrupDiaMm: chosenDia,
    stirrupLegs: chosenLegs,
    calculatedSpacingMm: Number(calculatedSpacingMm.toFixed(1)),
    minReinfMaxSpacingMm: Number(minReinfMaxSpacingMm.toFixed(1)),
    codeMaxSpacingMm: Number(codeMaxSpacingMm.toFixed(1)),
    providedSpacingMm,
    stirrupLabel: `${chosenLegs}L - Ø${chosenDia} mm @ ${providedSpacingMm} mm c/c`,
    shearStatus,
    equations,
  };
}

import {
  ContinuousSolution,
  evaluateContinuousElasticEIDeflectionAtX,
  evaluateElasticEIDeflectionAtX,
  solveContinuousBeam,
} from './loadAnalysis';
import {
  BeamInput,
  DeflectionResult,
  DesignStatus,
  DiagramSeries,
  EffectiveGeometry,
  EquationStep,
  LoadSummary,
  SupportReactions,
} from './types';

export function computeDeflectionAnalysis(params: {
  input: BeamInput;
  geometry: EffectiveGeometry;
  loads: LoadSummary;
  reactions: SupportReactions;
  diagramsBase: Omit<DiagramSeries, 'deflectionImmediateMm' | 'deflectionTotalMm'>;
  astProvidedMm2: number;
  astRequiredMm2: number;
  ascProvidedMm2: number;
  fckMpa: number;
  fyMpa: number;
  ecMpa: number;
  esMpa: number;
  fcrMpa: number;
}): {
  deflection: DeflectionResult;
  deflectionImmediateMm: number[];
  deflectionTotalMm: number[];
} {
  const {
    input,
    geometry,
    loads,
    reactions,
    diagramsBase,
    astProvidedMm2,
    astRequiredMm2,
    ascProvidedMm2,
    fckMpa,
    fyMpa,
    ecMpa,
    esMpa,
    fcrMpa,
  } = params;

  const b = geometry.beamWidthMm;
  const D = geometry.overallDepthMm;
  const d = geometry.effectiveDepthMm;
  const dPrime = geometry.topEffectiveCoverMm;
  const L = geometry.effectiveSpanM;
  const govL = geometry.governingSpanM;
  const lMm = govL * 1000;

  // Gross Moment of Inertia I_gr (mm^4)
  const grossInertiaMm4 = (b * Math.pow(D, 3)) / 12;

  // Cracking Moment M_r (kN·m) per IS 456 Cl. 6.2.2 & Annex C
  const crackingMomentKnm = (fcrMpa * grossInertiaMm4) / ((D / 2) * 1e6);

  // Max service moment (kN·m)
  const maxServiceMomentKnm = diagramsBase.momentServiceKnm.reduce(
    (maxV, v) => Math.max(maxV, Math.abs(v)),
    0
  );

  // Modular ratio m = Es / Ec (IS 456 Annex C)
  const m = esMpa / ecMpa;

  // Solve quadratic for elastic cracked neutral axis x_c:
  // 0.5*b*x^2 + ((m-1)*Asc + m*Ast)*x - ((m-1)*Asc*d' + m*Ast*d) = 0
  const A = 0.5 * b;
  const B = (m - 1) * ascProvidedMm2 + m * astProvidedMm2;
  const C = -((m - 1) * ascProvidedMm2 * dPrime + m * astProvidedMm2 * d);
  const crackedNeutralAxisMm = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);

  const crackedInertiaMm4 =
    (b * Math.pow(crackedNeutralAxisMm, 3)) / 3 +
    m * astProvidedMm2 * Math.pow(d - crackedNeutralAxisMm, 2) +
    (m - 1) * ascProvidedMm2 * Math.pow(Math.max(0, crackedNeutralAxisMm - dPrime), 2);

  // Effective Moment of Inertia I_eff (IS 456:2000 Annex C, Cl. C-2.1)
  let effectiveInertiaMm4 = grossInertiaMm4;
  if (maxServiceMomentKnm > crackingMomentKnm && maxServiceMomentKnm > 0.01) {
    const z = d - crackedNeutralAxisMm / 3;
    const denom = 1.2 - (crackingMomentKnm / maxServiceMomentKnm) * (z / d) * (1 - crackedNeutralAxisMm / d);
    const rawIeff = crackedInertiaMm4 / Math.max(0.15, denom);
    effectiveInertiaMm4 = Math.min(grossInertiaMm4, Math.max(crackedInertiaMm4, rawIeff));
  }

  // Compute immediate deflection curve delta_i(x) in mm
  // Note: evaluateElasticEIDeflectionAtX returns kN*m^3; multiplying by 1e12 converts to N*mm^3
  const ecIeffNmm2 = ecMpa * effectiveInertiaMm4;
  const serPts = loads.pointLoadsNormalized.map((pl) => ({ p: pl.serviceKn, a: pl.clampedPositionM }));

  const deflectionImmediateMm: number[] = [];
  let maxImmediateMm = 0;
  let maxDeflectionLocationM = 0;
  let maxLiveOnlyImmediateMm = 0;

  let serContSol: ContinuousSolution | null = null;
  let llContSol: ContinuousSolution | null = null;

  if (geometry.isContinuous) {
    serContSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.serviceUdlKnM),
      pointLoads: loads.pointLoadsNormalized.map((p) => ({ p: p.serviceKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: 0,
    });
    llContSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.liveLoadKnM),
      pointLoads: loads.pointLoadsNormalized
        .filter((p) => p.loadType === 'live')
        .map((p) => ({ p: p.serviceKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: 0,
    });

    for (const x of diagramsBase.xM) {
      const eiDelta = evaluateContinuousElasticEIDeflectionAtX(serContSol, x);
      const deltaMm = (eiDelta * 1e12) / ecIeffNmm2;
      deflectionImmediateMm.push(Number(deltaMm.toFixed(3)));
      if (deltaMm > maxImmediateMm) {
        maxImmediateMm = deltaMm;
        maxDeflectionLocationM = x;
      }

      const eiDeltaLL = evaluateContinuousElasticEIDeflectionAtX(llContSol, x);
      const deltaLLMm = (eiDeltaLL * 1e12) / ecIeffNmm2;
      if (deltaLLMm > maxLiveOnlyImmediateMm) {
        maxLiveOnlyImmediateMm = deltaLLMm;
      }
    }
  } else {
    const llPts = loads.pointLoadsNormalized
      .filter((pl) => pl.loadType === 'live')
      .map((pl) => ({ p: pl.serviceKn, a: pl.clampedPositionM }));
    const serFull = reactions;
    let raLL = (loads.liveLoadUdlKnM * L) / 2;
    let maLL = 0;
    if (input.supportCondition === 'cantilever') {
      raLL = loads.liveLoadUdlKnM * L + llPts.reduce((s, p) => s + p.p, 0);
      maLL = -(loads.liveLoadUdlKnM * L * L) / 2 - llPts.reduce((s, p) => s + p.p * p.a, 0);
    } else if (input.supportCondition === 'fixed_ended') {
      maLL = -(loads.liveLoadUdlKnM * L * L) / 12;
      let mbLL = maLL;
      let sumPb = 0;
      for (const pl of llPts) {
        const bLen = L - pl.a;
        maLL -= (pl.p * pl.a * bLen * bLen) / (L * L);
        mbLL -= (pl.p * pl.a * pl.a * bLen) / (L * L);
        sumPb += (pl.p * bLen) / L;
      }
      raLL = (loads.liveLoadUdlKnM * L) / 2 + sumPb + (mbLL - maLL) / L;
    } else {
      for (const pl of llPts) {
        raLL += (pl.p * (L - pl.a)) / L;
      }
    }

    for (const x of diagramsBase.xM) {
      const eiDelta = evaluateElasticEIDeflectionAtX(
        input.supportCondition,
        L,
        x,
        loads.totalServiceUdlKnM,
        serPts,
        serFull.reactionLeftServiceKn,
        serFull.fixedMomentLeftServiceKnm
      );
      const deltaMm = (eiDelta * 1e12) / ecIeffNmm2;
      deflectionImmediateMm.push(Number(deltaMm.toFixed(3)));
      if (deltaMm > maxImmediateMm) {
        maxImmediateMm = deltaMm;
        maxDeflectionLocationM = x;
      }

      const eiDeltaLL = evaluateElasticEIDeflectionAtX(
        input.supportCondition,
        L,
        x,
        loads.liveLoadUdlKnM,
        llPts,
        raLL,
        maLL
      );
      const deltaLLMm = (eiDeltaLL * 1e12) / ecIeffNmm2;
      if (deltaLLMm > maxLiveOnlyImmediateMm) {
        maxLiveOnlyImmediateMm = deltaLLMm;
      }
    }
  }

  // Long-term shrinkage deflection (IS 456 Annex C, C-3)
  const pt = (100 * astProvidedMm2) / (b * d);
  const pc = (100 * ascProvidedMm2) / (b * d);
  const ptMinusPc = Math.max(0.25, pt - pc);
  const k4 =
    ptMinusPc <= 1.0
      ? (0.72 * ptMinusPc) / Math.sqrt(Math.max(0.15, pt))
      : (0.65 * ptMinusPc) / Math.sqrt(Math.max(0.15, pt));
  const epsCs = 0.0003; // IS 456 Cl. 6.2.4.1 ultimate shrinkage strain
  const psiCs = (k4 * epsCs) / D;
  const k3 =
    input.supportCondition === 'cantilever'
      ? 0.5
      : input.supportCondition === 'fixed_ended'
        ? 0.065
        : input.supportCondition === 'continuous'
          ? 0.086
          : 0.125;
  const shrinkageDeflectionMm = k3 * psiCs * lMm * lMm;

  // Long-term creep deflection (IS 456 Annex C, C-4)
  const theta = 1.6;
  const sustainedRatio =
    loads.totalServiceLoadKn > 0
      ? Math.min(
          1,
          (geometry.spans.reduce((s, sp) => s + (loads.selfWeightKnM + sp.additionalDeadLoadKnM + 0.25 * sp.liveLoadKnM) * sp.effectiveSpanM, 0) +
            loads.pointLoadsNormalized.reduce((s, p) => s + (p.loadType === 'dead' ? p.serviceKn : 0.25 * p.serviceKn), 0)) /
            loads.totalServiceLoadKn
        )
      : 0.7;

  const immediateSustainedMm = maxImmediateMm * sustainedRatio;
  const mCreep = esMpa / (ecMpa / (1 + theta));
  const Ac = 0.5 * b;
  const Bc = (mCreep - 1) * ascProvidedMm2 + mCreep * astProvidedMm2;
  const Cc = -((mCreep - 1) * ascProvidedMm2 * dPrime + mCreep * astProvidedMm2 * d);
  const xcCreep = (-Bc + Math.sqrt(Math.max(0, Bc * Bc - 4 * Ac * Cc))) / (2 * Ac);
  const icrCreep =
    (b * Math.pow(xcCreep, 3)) / 3 +
    mCreep * astProvidedMm2 * Math.pow(d - xcCreep, 2) +
    (mCreep - 1) * ascProvidedMm2 * Math.pow(Math.max(0, xcCreep - dPrime), 2);
  let ieffCreep = grossInertiaMm4;
  if (maxServiceMomentKnm * sustainedRatio > crackingMomentKnm && maxServiceMomentKnm > 0.01) {
    const zc = d - xcCreep / 3;
    const denomC =
      1.2 -
      (crackingMomentKnm / (maxServiceMomentKnm * sustainedRatio)) * (zc / d) * (1 - xcCreep / d);
    ieffCreep = Math.min(grossInertiaMm4, Math.max(icrCreep, icrCreep / Math.max(0.15, denomC)));
  }
  const eceIeffCreep = (ecMpa / (1 + theta)) * ieffCreep;
  const eiSustainedAtPeak = geometry.isContinuous && serContSol
    ? evaluateContinuousElasticEIDeflectionAtX(serContSol, maxDeflectionLocationM)
    : evaluateElasticEIDeflectionAtX(
        input.supportCondition,
        L,
        maxDeflectionLocationM,
        loads.totalServiceUdlKnM,
        serPts,
        reactions.reactionLeftServiceKn,
        reactions.fixedMomentLeftServiceKnm
      );
  const aIccPermMm = (eiSustainedAtPeak * sustainedRatio * 1e12) / eceIeffCreep;
  const creepDeflectionMm = Math.max(0, aIccPermMm - immediateSustainedMm);

  const totalLongTermDeflectionMm = maxImmediateMm + shrinkageDeflectionMm + creepDeflectionMm;
  const postConstructionDeflectionMm = shrinkageDeflectionMm + creepDeflectionMm + maxLiveOnlyImmediateMm;

  const deflectionScale = maxImmediateMm > 1e-6 ? totalLongTermDeflectionMm / maxImmediateMm : 1;
  const deflectionTotalMm = deflectionImmediateMm.map((v) => Number((v * deflectionScale).toFixed(3)));

  // Permissible limits (IS 456 Cl. 23.2)
  const permissibleTotalMm = lMm / 250;
  const permissiblePostConstructionMm = Math.min(lMm / 350, 20);

  // Span / effective depth check (IS 456 Cl. 23.2.1, Fig. 4 & Fig. 5)
  const basicSpanDepth =
    input.supportCondition === 'cantilever'
      ? 7
      : input.supportCondition === 'fixed_ended' || input.supportCondition === 'continuous'
        ? 26
        : 20;
  const fs = 0.58 * fyMpa * (astRequiredMm2 / Math.max(1, astProvidedMm2));
  // Fig. 4 approximation for kt
  const logPt = Math.log10(Math.max(0.15, pt));
  const kt = Math.min(2.0, Math.max(0.7, 1 / (0.225 + 0.00322 * fs - 0.625 * logPt)));
  // Fig. 5 approximation for kc
  const kc = Math.min(1.5, 1 + pc / (pc + 3.0));
  const allowableSpanDepthRatio = basicSpanDepth * kt * kc;
  const actualSpanDepthRatio = lMm / d;

  let deflectionStatus: DesignStatus = 'SAFE';
  if (
    totalLongTermDeflectionMm > permissibleTotalMm ||
    postConstructionDeflectionMm > permissiblePostConstructionMm
  ) {
    deflectionStatus = 'UNSAFE';
  } else if (actualSpanDepthRatio > allowableSpanDepthRatio) {
    deflectionStatus = 'REQUIRES REVISION';
  }

  const equations: EquationStep[] = [
    {
      label: 'Gross & Cracked Moment of Inertia',
      formula: 'I_gr = b*D^3/12 ; I_cr = b*x_c^3/3 + m*A_st*(d-x_c)^2',
      substitution: `I_gr = ${(grossInertiaMm4 / 1e6).toFixed(1)}×10^6 mm^4, x_c = ${crackedNeutralAxisMm.toFixed(1)} mm`,
      result: (crackedInertiaMm4 / 1e6).toFixed(2),
      unit: '×10⁶ mm⁴',
      clause: 'IS 456:2000 Annex C',
    },
    {
      label: 'Effective Moment of Inertia',
      formula: 'I_eff = I_cr / [1.2 - (M_r/M)*(z/d)*(1 - x/d)]',
      substitution: `M_r = ${crackingMomentKnm.toFixed(2)} kN·m vs M_ser = ${maxServiceMomentKnm.toFixed(2)} kN·m`,
      result: (effectiveInertiaMm4 / 1e6).toFixed(2),
      unit: '×10⁶ mm⁴',
      clause: 'IS 456:2000 Annex C-2.1',
    },
    {
      label: 'Immediate Service Deflection',
      formula: 'delta_i = max(EI_eff * delta_elastic) / (E_c * I_eff)',
      substitution: `E_c = ${ecMpa.toFixed(0)} MPa at x = ${maxDeflectionLocationM.toFixed(2)} m`,
      result: maxImmediateMm.toFixed(2),
      unit: 'mm',
      clause: 'IS 456:2000 Annex C-2',
    },
    {
      label: 'Long-Term Shrinkage + Creep Deflection',
      formula: 'delta_lt = delta_cs + delta_cc',
      substitution: `${shrinkageDeflectionMm.toFixed(2)} (shrinkage) + ${creepDeflectionMm.toFixed(2)} (creep, theta=1.6)`,
      result: (shrinkageDeflectionMm + creepDeflectionMm).toFixed(2),
      unit: 'mm',
      clause: 'IS 456:2000 Annex C-3 & C-4',
    },
    {
      label: 'Total Deflection vs Permissible Limit',
      formula: 'delta_total = delta_i + delta_cs + delta_cc <= L_eff / 250',
      substitution: `${totalLongTermDeflectionMm.toFixed(2)} mm vs ${permissibleTotalMm.toFixed(2)} mm`,
      result: totalLongTermDeflectionMm.toFixed(2),
      unit: 'mm',
      clause: 'IS 456:2000 Cl. 23.2',
    },
  ];

  return {
    deflection: {
      grossInertiaMm4,
      crackedInertiaMm4,
      effectiveInertiaMm4,
      crackingMomentKnm: Number(crackingMomentKnm.toFixed(2)),
      maxServiceMomentKnm: Number(maxServiceMomentKnm.toFixed(2)),
      crackedNeutralAxisMm: Number(crackedNeutralAxisMm.toFixed(1)),
      immediateDeflectionMm: Number(maxImmediateMm.toFixed(2)),
      maxDeflectionLocationM: Number(maxDeflectionLocationM.toFixed(3)),
      shrinkageDeflectionMm: Number(shrinkageDeflectionMm.toFixed(2)),
      creepDeflectionMm: Number(creepDeflectionMm.toFixed(2)),
      totalLongTermDeflectionMm: Number(totalLongTermDeflectionMm.toFixed(2)),
      permissibleTotalMm: Number(permissibleTotalMm.toFixed(2)),
      postConstructionDeflectionMm: Number(postConstructionDeflectionMm.toFixed(2)),
      permissiblePostConstructionMm: Number(permissiblePostConstructionMm.toFixed(2)),
      actualSpanDepthRatio: Number(actualSpanDepthRatio.toFixed(2)),
      allowableSpanDepthRatio: Number(allowableSpanDepthRatio.toFixed(2)),
      deflectionStatus,
      equations,
    },
    deflectionImmediateMm,
    deflectionTotalMm,
  };
}

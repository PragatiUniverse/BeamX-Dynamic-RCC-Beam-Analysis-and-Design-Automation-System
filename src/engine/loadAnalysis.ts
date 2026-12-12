import {
  BeamInput,
  DiagramCriticalPoint,
  DiagramSeries,
  EffectiveGeometry,
  EquationStep,
  LoadSummary,
  NormalizedPointLoad,
  SpanGeometrySegment,
  SupportNodeReaction,
  SupportReactions,
} from './types';

function computeSingleSpanEffectiveLength(
  L0: number,
  dM: number,
  bsLeftMm: number,
  bsRightMm: number,
  condition: BeamInput['supportCondition']
): { effectiveSpanM: number; clause: string; note: string } {
  const bsAvgM = (bsLeftMm + bsRightMm) / 2000;
  if (condition === 'simply_supported') {
    const eff = Math.min(L0 + dM, L0 + bsAvgM);
    return {
      effectiveSpanM: eff,
      clause: 'IS 456:2000 Cl. 22.2(a)',
      note: `min(L0 + d = ${(L0 + dM).toFixed(3)} m, c/c = ${(L0 + bsAvgM).toFixed(3)} m)`,
    };
  }
  if (condition === 'cantilever') {
    const eff = L0 + dM / 2;
    return {
      effectiveSpanM: eff,
      clause: 'IS 456:2000 Cl. 22.2(c)',
      note: `L0 + d/2 = ${L0.toFixed(3)} + ${(dM / 2).toFixed(3)} = ${eff.toFixed(3)} m`,
    };
  }
  const minSupportWidthMm = Math.min(bsLeftMm, bsRightMm);
  const clause = condition === 'continuous' ? 'IS 456:2000 Cl. 22.2(b)' : 'IS 456:2000 Cl. 22.2(b)';
  if (minSupportWidthMm > (L0 * 1000) / 12) {
    return {
      effectiveSpanM: L0,
      clause,
      note: `Clear span L0 = ${L0.toFixed(3)} m (support width > L0/12)`,
    };
  }
  const eff = Math.min(L0 + dM, L0 + bsAvgM);
  return {
    effectiveSpanM: eff,
    clause,
    note: `min(L0 + d = ${(L0 + dM).toFixed(3)} m, c/c = ${(L0 + bsAvgM).toFixed(3)} m)`,
  };
}

export function computeEffectiveGeometry(
  input: BeamInput,
  beamWidthMm: number,
  overallDepthMm: number,
  assumedStirrupDiaMm: number = 8,
  assumedMainDiaMm: number = 16
): EffectiveGeometry {
  const effectiveDepthMm = overallDepthMm - input.clearCoverMm - assumedStirrupDiaMm - assumedMainDiaMm / 2;
  const topEffectiveCoverMm = input.clearCoverMm + assumedStirrupDiaMm + assumedMainDiaMm / 2;
  const dM = effectiveDepthMm / 1000;
  const selfWeightKnM = 25 * (beamWidthMm / 1000) * (overallDepthMm / 1000);

  if (input.supportCondition === 'continuous' && (input.continuousSpans?.length ?? 0) >= 2) {
    const rawSpans = input.continuousSpans!;
    const intSupW = input.intermediateSupportWidthMm ?? 300;
    const spans: SpanGeometrySegment[] = [];
    const supportPositionsM: number[] = [0];
    let cursorX = 0;
    let totalClear = 0;
    let maxSpan = 0;

    for (let i = 0; i < rawSpans.length; i++) {
      const sp = rawSpans[i];
      const bsL = i === 0 ? input.supportWidthLeftMm : intSupW;
      const bsR = i === rawSpans.length - 1 ? input.supportWidthRightMm : intSupW;
      const effInfo = computeSingleSpanEffectiveLength(sp.clearSpanM, dM, bsL, bsR, 'continuous');
      const effLen = Number(effInfo.effectiveSpanM.toFixed(4));
      const serviceUdlKnM = selfWeightKnM + sp.additionalDeadLoadKnM + sp.liveLoadKnM;
      const factoredUdlKnM = 1.5 * serviceUdlKnM;
      const startXM = Number(cursorX.toFixed(4));
      cursorX += effLen;
      const endXM = Number(cursorX.toFixed(4));

      spans.push({
        index: i,
        clearSpanM: sp.clearSpanM,
        effectiveSpanM: effLen,
        startXM,
        endXM,
        liveLoadKnM: sp.liveLoadKnM,
        additionalDeadLoadKnM: sp.additionalDeadLoadKnM,
        serviceUdlKnM,
        factoredUdlKnM,
      });
      supportPositionsM.push(endXM);
      totalClear += sp.clearSpanM;
      if (effLen > maxSpan) maxSpan = effLen;
    }

    const totalLen = Number(cursorX.toFixed(4));
    return {
      clearSpanM: Number(totalClear.toFixed(3)),
      effectiveSpanM: totalLen,
      governingSpanM: maxSpan,
      totalEffectiveLengthM: totalLen,
      isContinuous: true,
      spanCount: spans.length,
      spans,
      supportPositionsM,
      beamWidthMm,
      overallDepthMm,
      effectiveDepthMm: Number(effectiveDepthMm.toFixed(1)),
      topEffectiveCoverMm: Number(topEffectiveCoverMm.toFixed(1)),
      clearCoverMm: input.clearCoverMm,
      aggregateSizeMm: input.aggregateSizeMm,
      effectiveSpanClause: 'IS 456:2000 Cl. 22.2(b)',
      effectiveSpanNote: `${spans.length} continuous spans (${spans.map((s) => `${s.effectiveSpanM.toFixed(2)}m`).join(' + ')}) = ${totalLen.toFixed(3)} m`,
    };
  }

  const L0 = input.clearSpanM;
  const eff = computeSingleSpanEffectiveLength(
    L0,
    dM,
    input.supportWidthLeftMm,
    input.supportWidthRightMm,
    input.supportCondition
  );
  const effRounded = Number(eff.effectiveSpanM.toFixed(4));
  const serviceUdl = selfWeightKnM + input.additionalDeadLoadKnM + input.liveLoadKnM;

  return {
    clearSpanM: L0,
    effectiveSpanM: effRounded,
    governingSpanM: effRounded,
    totalEffectiveLengthM: effRounded,
    isContinuous: false,
    spanCount: 1,
    spans: [
      {
        index: 0,
        clearSpanM: L0,
        effectiveSpanM: effRounded,
        startXM: 0,
        endXM: effRounded,
        liveLoadKnM: input.liveLoadKnM,
        additionalDeadLoadKnM: input.additionalDeadLoadKnM,
        serviceUdlKnM: serviceUdl,
        factoredUdlKnM: 1.5 * serviceUdl,
      },
    ],
    supportPositionsM: input.supportCondition === 'cantilever' ? [0] : [0, effRounded],
    beamWidthMm,
    overallDepthMm,
    effectiveDepthMm: Number(effectiveDepthMm.toFixed(1)),
    topEffectiveCoverMm: Number(topEffectiveCoverMm.toFixed(1)),
    clearCoverMm: input.clearCoverMm,
    aggregateSizeMm: input.aggregateSizeMm,
    effectiveSpanClause: eff.clause,
    effectiveSpanNote: eff.note,
  };
}

export function computeLoadSummary(input: BeamInput, geometry: EffectiveGeometry): LoadSummary {
  const bM = geometry.beamWidthMm / 1000;
  const dM = geometry.overallDepthMm / 1000;
  const selfWeightKnM = 25 * bM * dM;

  const avgAdl = geometry.isContinuous
    ? geometry.spans.reduce((s, sp) => s + sp.additionalDeadLoadKnM * sp.effectiveSpanM, 0) /
      Math.max(1e-6, geometry.totalEffectiveLengthM)
    : input.additionalDeadLoadKnM;

  const avgLl = geometry.isContinuous
    ? geometry.spans.reduce((s, sp) => s + sp.liveLoadKnM * sp.effectiveSpanM, 0) /
      Math.max(1e-6, geometry.totalEffectiveLengthM)
    : input.liveLoadKnM;

  const deadLoadUdlKnM = selfWeightKnM + avgAdl;
  const liveLoadUdlKnM = avgLl;
  const totalServiceUdlKnM = deadLoadUdlKnM + liveLoadUdlKnM;
  const factoredUdlKnM = 1.5 * totalServiceUdlKnM;

  const pointLoadsNormalized: NormalizedPointLoad[] = input.pointLoads
    .filter((pl) => pl.magnitudeKn > 0)
    .map((pl) => {
      const clampedPos = Math.max(0, Math.min(geometry.totalEffectiveLengthM, pl.positionM));
      return {
        ...pl,
        serviceKn: pl.magnitudeKn,
        factoredKn: 1.5 * pl.magnitudeKn,
        clampedPositionM: clampedPos,
      };
    })
    .sort((a, b) => a.clampedPositionM - b.clampedPositionM);

  const totalServicePointLoadKn = pointLoadsNormalized.reduce((sum, p) => sum + p.serviceKn, 0);
  const totalFactoredPointLoadKn = pointLoadsNormalized.reduce((sum, p) => sum + p.factoredKn, 0);

  const totalServiceUdlLoad = geometry.spans.reduce((s, sp) => s + sp.serviceUdlKnM * sp.effectiveSpanM, 0);
  const totalFactoredUdlLoad = geometry.spans.reduce((s, sp) => s + sp.factoredUdlKnM * sp.effectiveSpanM, 0);

  const totalServiceLoadKn = totalServiceUdlLoad + totalServicePointLoadKn;
  const totalFactoredLoadKn = totalFactoredUdlLoad + totalFactoredPointLoadKn;

  const equations: EquationStep[] = [
    {
      label: 'Beam Self-Weight',
      formula: 'w_sw = 25 * (b / 1000) * (D / 1000)',
      substitution: `25 * (${geometry.beamWidthMm} / 1000) * (${geometry.overallDepthMm} / 1000)`,
      result: selfWeightKnM.toFixed(3),
      unit: 'kN/m',
      clause: 'IS 875 Part 1',
    },
    {
      label: geometry.isContinuous ? 'Length-Weighted Dead Load UDL' : 'Total Dead Load UDL',
      formula: 'w_DL = w_sw + w_ADL',
      substitution: `${selfWeightKnM.toFixed(3)} + ${avgAdl.toFixed(3)}`,
      result: deadLoadUdlKnM.toFixed(3),
      unit: 'kN/m',
    },
    {
      label: geometry.isContinuous ? 'Length-Weighted Service UDL' : 'Total Service UDL',
      formula: 'w_ser = w_DL + w_LL',
      substitution: `${deadLoadUdlKnM.toFixed(3)} + ${liveLoadUdlKnM.toFixed(3)}`,
      result: totalServiceUdlKnM.toFixed(3),
      unit: 'kN/m',
    },
    {
      label: 'Factored Design UDL',
      formula: 'w_u = 1.5 * (w_DL + w_LL)',
      substitution: `1.5 * (${deadLoadUdlKnM.toFixed(3)} + ${liveLoadUdlKnM.toFixed(3)})`,
      result: factoredUdlKnM.toFixed(3),
      unit: 'kN/m',
      clause: 'IS 456:2000 Table 18',
    },
  ];

  return {
    selfWeightKnM,
    deadLoadUdlKnM,
    liveLoadUdlKnM,
    totalServiceUdlKnM,
    factoredUdlKnM,
    totalServicePointLoadKn,
    totalFactoredPointLoadKn,
    totalServiceLoadKn,
    totalFactoredLoadKn,
    loadCombinationFormula: '1.5 (DL + LL) — Limit State of Collapse (IS 456:2000 Table 18)',
    pointLoadsNormalized,
    equations,
  };
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > maxAbs) {
        maxAbs = Math.abs(M[r][col]);
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }
  return x;
}

export interface ContinuousSolvedSpan {
  index: number;
  startXM: number;
  endXM: number;
  L: number;
  w: number;
  pointLoadsLocal: { p: number; a: number }[];
  mLeftElastic: number;
  mRightElastic: number;
  mLeftRedist: number;
  mRightRedist: number;
  vLeftElastic: number;
  vRightElastic: number;
  vLeftRedist: number;
  vRightRedist: number;
  eiThetaLeft: number;
}

export interface ContinuousSolution {
  spans: ContinuousSolvedSpan[];
  nodeReactions: number[];
  nodeElasticMoments: number[];
  nodeRedistMoments: number[];
  eiThetas: number[];
}

export function solveContinuousBeam(params: {
  geometry: EffectiveGeometry;
  spanUdls: number[];
  pointLoads: { p: number; xGlobal: number }[];
  leftEndFixed: boolean;
  rightEndFixed: boolean;
  redistributionFraction: number; // 0 to 0.30
}): ContinuousSolution {
  const { geometry, spanUdls, pointLoads, leftEndFixed, rightEndFixed, redistributionFraction } = params;
  const N = geometry.spans.length;
  const numNodes = N + 1;

  // Map global point loads into local span coordinates
  const spanPoints: { p: number; a: number }[][] = Array.from({ length: N }, () => []);
  for (const pl of pointLoads) {
    let assigned = N - 1;
    for (let j = 0; j < N; j++) {
      if (pl.xGlobal <= geometry.spans[j].endXM + 1e-6) {
        assigned = j;
        break;
      }
    }
    const localA = Math.max(0, Math.min(geometry.spans[assigned].effectiveSpanM, pl.xGlobal - geometry.spans[assigned].startXM));
    spanPoints[assigned].push({ p: pl.p, a: localA });
  }

  const K: number[][] = Array.from({ length: numNodes }, () => new Array(numNodes).fill(0));
  const F: number[] = new Array(numNodes).fill(0);
  const femL: number[] = new Array(N).fill(0);
  const femR: number[] = new Array(N).fill(0);

  for (let j = 0; j < N; j++) {
    const L = geometry.spans[j].effectiveSpanM;
    const w = spanUdls[j];
    K[j][j] += 4 / L;
    K[j][j + 1] += 2 / L;
    K[j + 1][j] += 2 / L;
    K[j + 1][j + 1] += 4 / L;

    let mFemL = -(w * L * L) / 12;
    let mFemR = -(w * L * L) / 12;
    for (const pt of spanPoints[j]) {
      const a = pt.a;
      const b = L - a;
      mFemL -= (pt.p * a * b * b) / (L * L);
      mFemR -= (pt.p * a * a * b) / (L * L);
    }
    femL[j] = mFemL;
    femR[j] = mFemR;

    // Equivalent nodal loads (CCW positive)
    F[j] += mFemL;
    F[j + 1] -= mFemR;
  }

  if (leftEndFixed) {
    for (let c = 0; c < numNodes; c++) K[0][c] = 0;
    for (let r = 0; r < numNodes; r++) K[r][0] = 0;
    K[0][0] = 1;
    F[0] = 0;
  }
  if (rightEndFixed) {
    const last = numNodes - 1;
    for (let c = 0; c < numNodes; c++) K[last][c] = 0;
    for (let r = 0; r < numNodes; r++) K[r][last] = 0;
    K[last][last] = 1;
    F[last] = 0;
  }

  const eiThetas = solveLinearSystem(K, F);

  const nodeElasticMoments = new Array(numNodes).fill(0);
  const nodeRedistMoments = new Array(numNodes).fill(0);

  // Compute elastic nodal moments (sagging positive)
  for (let j = 0; j < N; j++) {
    const L = geometry.spans[j].effectiveSpanM;
    const mL = femL[j] - (4 * eiThetas[j] + 2 * eiThetas[j + 1]) / L;
    const mR = femR[j] + (2 * eiThetas[j] + 4 * eiThetas[j + 1]) / L;
    if (j === 0) nodeElasticMoments[0] = Math.abs(mL) < 1e-7 ? 0 : mL;
    nodeElasticMoments[j + 1] = Math.abs(mR) < 1e-7 ? 0 : mR;
  }

  // Apply IS 456:2000 Cl. 37.1.1 Moment Redistribution to hogging support moments
  for (let i = 0; i < numNodes; i++) {
    const mEl = nodeElasticMoments[i];
    if (mEl < -1e-6 && redistributionFraction > 0) {
      nodeRedistMoments[i] = mEl * (1 - redistributionFraction);
    } else {
      nodeRedistMoments[i] = mEl;
    }
  }

  const solvedSpans: ContinuousSolvedSpan[] = [];
  const nodeReactions = new Array(numNodes).fill(0);

  for (let j = 0; j < N; j++) {
    const sp = geometry.spans[j];
    const L = sp.effectiveSpanM;
    const w = spanUdls[j];
    const pts = spanPoints[j];

    const mLEl = nodeElasticMoments[j];
    const mREl = nodeElasticMoments[j + 1];
    const mLRed = nodeRedistMoments[j];
    const mRRed = nodeRedistMoments[j + 1];

    const sumP = pts.reduce((s, p) => s + p.p, 0);
    const sumPbOverL = pts.reduce((s, p) => s + (p.p * (L - p.a)) / L, 0);

    const vLEl = (w * L) / 2 + sumPbOverL + (mREl - mLEl) / L;
    const vREl = vLEl - w * L - sumP;

    const vLRed = (w * L) / 2 + sumPbOverL + (mRRed - mLRed) / L;
    const vRRed = vLRed - w * L - sumP;

    nodeReactions[j] += vLRed;
    nodeReactions[j + 1] += -vRRed;

    solvedSpans.push({
      index: j,
      startXM: sp.startXM,
      endXM: sp.endXM,
      L,
      w,
      pointLoadsLocal: pts,
      mLeftElastic: mLEl,
      mRightElastic: mREl,
      mLeftRedist: mLRed,
      mRightRedist: mRRed,
      vLeftElastic: vLEl,
      vRightElastic: vREl,
      vLeftRedist: vLRed,
      vRightRedist: vRRed,
      eiThetaLeft: eiThetas[j],
    });
  }

  return {
    spans: solvedSpans,
    nodeReactions,
    nodeElasticMoments,
    nodeRedistMoments,
    eiThetas,
  };
}

function solveReactionsForSingleSpan(
  supportCondition: BeamInput['supportCondition'],
  L: number,
  w: number,
  pointLoads: { p: number; a: number }[]
): { ra: number; rb: number; ma: number; mb: number } {
  if (supportCondition === 'simply_supported') {
    let ra = (w * L) / 2;
    let totalP = 0;
    for (const pl of pointLoads) {
      ra += (pl.p * (L - pl.a)) / L;
      totalP += pl.p;
    }
    const rb = w * L + totalP - ra;
    return { ra, rb, ma: 0, mb: 0 };
  }

  if (supportCondition === 'cantilever') {
    let ra = w * L;
    let ma = -(w * L * L) / 2;
    for (const pl of pointLoads) {
      ra += pl.p;
      ma -= pl.p * pl.a;
    }
    return { ra, rb: 0, ma, mb: 0 };
  }

  let ma = -(w * L * L) / 12;
  let mb = -(w * L * L) / 12;
  let totalP = 0;
  let sumPbOverL = 0;
  for (const pl of pointLoads) {
    const a = pl.a;
    const b = L - a;
    ma -= (pl.p * a * b * b) / (L * L);
    mb -= (pl.p * a * a * b) / (L * L);
    totalP += pl.p;
    sumPbOverL += (pl.p * b) / L;
  }
  const ra = (w * L) / 2 + sumPbOverL + (mb - ma) / L;
  const rb = w * L + totalP - ra;
  return { ra, rb, ma, mb };
}

export function computeSupportReactions(
  input: BeamInput,
  geometry: EffectiveGeometry,
  loads: LoadSummary
): SupportReactions {
  if (geometry.isContinuous) {
    const redistFrac = Math.min(0.3, Math.max(0, (input.momentRedistributionPercent ?? 0) / 100));
    const serSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.serviceUdlKnM),
      pointLoads: loads.pointLoadsNormalized.map((p) => ({ p: p.serviceKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: 0, // Serviceability uses unredistributed elastic moments
    });
    const facSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.factoredUdlKnM),
      pointLoads: loads.pointLoadsNormalized.map((p) => ({ p: p.factoredKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: redistFrac,
    });

    const N = geometry.spanCount;
    const supportReactionsList: SupportNodeReaction[] = geometry.supportPositionsM.map((xM, idx) => ({
      index: idx,
      label: idx === 0 ? 'Support A (Left)' : idx === N ? `Support ${String.fromCharCode(65 + idx)} (Right)` : `Support ${String.fromCharCode(65 + idx)} (Interior)`,
      xM,
      isInterior: idx > 0 && idx < N,
      serviceKn: Number(serSol.nodeReactions[idx].toFixed(2)),
      factoredKn: Number(facSol.nodeReactions[idx].toFixed(2)),
      elasticMomentFactoredKnm: Number(facSol.nodeElasticMoments[idx].toFixed(2)),
      redistributedMomentFactoredKnm: Number(facSol.nodeRedistMoments[idx].toFixed(2)),
      elasticMomentServiceKnm: Number(serSol.nodeElasticMoments[idx].toFixed(2)),
    }));

    const equations: EquationStep[] = supportReactionsList.map((sr) => ({
      label: `${sr.label} at x = ${sr.xM.toFixed(2)} m`,
      formula: sr.isInterior ? 'R_i = |V_i,left| + |V_i,right|' : 'R_end = V_end',
      substitution:
        Math.abs(sr.elasticMomentFactoredKnm) > 0.05
          ? `M_el = ${sr.elasticMomentFactoredKnm.toFixed(2)} kN·m -> M_red = ${sr.redistributedMomentFactoredKnm.toFixed(2)} kN·m (${(redistFrac * 100).toFixed(0)}% redist.)`
          : `Service reaction = ${sr.serviceKn.toFixed(2)} kN`,
      result: sr.factoredKn.toFixed(2),
      unit: 'kN',
      clause: redistFrac > 0 ? 'IS 456:2000 Cl. 37.1.1' : 'Clapeyron / Stiffness Method',
    }));

    return {
      reactionLeftServiceKn: serSol.nodeReactions[0],
      reactionRightServiceKn: serSol.nodeReactions[N],
      reactionLeftFactoredKn: facSol.nodeReactions[0],
      reactionRightFactoredKn: facSol.nodeReactions[N],
      fixedMomentLeftFactoredKnm: facSol.nodeRedistMoments[0],
      fixedMomentRightFactoredKnm: facSol.nodeRedistMoments[N],
      fixedMomentLeftServiceKnm: serSol.nodeElasticMoments[0],
      fixedMomentRightServiceKnm: serSol.nodeElasticMoments[N],
      supportReactionsList,
      equations,
    };
  }

  const L = geometry.effectiveSpanM;
  const servicePoints = loads.pointLoadsNormalized.map((pl) => ({ p: pl.serviceKn, a: pl.clampedPositionM }));
  const factoredPoints = loads.pointLoadsNormalized.map((pl) => ({ p: pl.factoredKn, a: pl.clampedPositionM }));

  const ser = solveReactionsForSingleSpan(input.supportCondition, L, loads.totalServiceUdlKnM, servicePoints);
  const fac = solveReactionsForSingleSpan(input.supportCondition, L, loads.factoredUdlKnM, factoredPoints);

  const supportReactionsList: SupportNodeReaction[] = [
    {
      index: 0,
      label: input.supportCondition === 'cantilever' ? 'Support A (Fixed)' : 'Support A (Left)',
      xM: 0,
      isInterior: false,
      serviceKn: Number(ser.ra.toFixed(2)),
      factoredKn: Number(fac.ra.toFixed(2)),
      elasticMomentFactoredKnm: Number(fac.ma.toFixed(2)),
      redistributedMomentFactoredKnm: Number(fac.ma.toFixed(2)),
      elasticMomentServiceKnm: Number(ser.ma.toFixed(2)),
    },
  ];

  if (input.supportCondition !== 'cantilever') {
    supportReactionsList.push({
      index: 1,
      label: 'Support B (Right)',
      xM: L,
      isInterior: false,
      serviceKn: Number(ser.rb.toFixed(2)),
      factoredKn: Number(fac.rb.toFixed(2)),
      elasticMomentFactoredKnm: Number(fac.mb.toFixed(2)),
      redistributedMomentFactoredKnm: Number(fac.mb.toFixed(2)),
      elasticMomentServiceKnm: Number(ser.mb.toFixed(2)),
    });
  }

  const equations: EquationStep[] = [
    {
      label: 'Left Support Vertical Reaction (Factored)',
      formula:
        input.supportCondition === 'simply_supported'
          ? 'R_A,u = w_u*L/2 + sum(P_u*(L - a)/L)'
          : input.supportCondition === 'cantilever'
            ? 'R_A,u = w_u*L + sum(P_u)'
            : 'R_A,u = w_u*L/2 + sum(P_u*(L-a)/L) + (M_B - M_A)/L',
      substitution: `L_eff = ${L.toFixed(3)} m, w_u = ${loads.factoredUdlKnM.toFixed(2)} kN/m`,
      result: fac.ra.toFixed(2),
      unit: 'kN',
    },
  ];

  if (input.supportCondition !== 'cantilever') {
    equations.push({
      label: 'Right Support Vertical Reaction (Factored)',
      formula: 'R_B,u = w_u*L + sum(P_u) - R_A,u',
      substitution: `${loads.totalFactoredLoadKn.toFixed(2)} - ${fac.ra.toFixed(2)}`,
      result: fac.rb.toFixed(2),
      unit: 'kN',
    });
  }

  if (input.supportCondition === 'cantilever' || input.supportCondition === 'fixed_ended') {
    equations.push({
      label: 'Left Support Fixed-End Moment (Factored)',
      formula:
        input.supportCondition === 'cantilever'
          ? 'M_A,u = -(w_u*L^2/2 + sum(P_u*a))'
          : 'M_A,u = -(w_u*L^2/12 + sum(P_u*a*b^2/L^2))',
      substitution: `Hogging moment at left support face`,
      result: fac.ma.toFixed(2),
      unit: 'kN·m',
    });
  }

  if (input.supportCondition === 'fixed_ended') {
    equations.push({
      label: 'Right Support Fixed-End Moment (Factored)',
      formula: 'M_B,u = -(w_u*L^2/12 + sum(P_u*a^2*b/L^2))',
      substitution: `Hogging moment at right support face`,
      result: fac.mb.toFixed(2),
      unit: 'kN·m',
    });
  }

  return {
    reactionLeftServiceKn: ser.ra,
    reactionRightServiceKn: ser.rb,
    reactionLeftFactoredKn: fac.ra,
    reactionRightFactoredKn: fac.rb,
    fixedMomentLeftFactoredKnm: fac.ma,
    fixedMomentRightFactoredKnm: fac.mb,
    fixedMomentLeftServiceKnm: ser.ma,
    fixedMomentRightServiceKnm: ser.mb,
    supportReactionsList,
    equations,
  };
}

function evaluateShearAndMomentAtX(
  x: number,
  ra: number,
  ma: number,
  w: number,
  pointLoads: { p: number; a: number }[],
  includeLoadAtX: boolean
): { v: number; m: number } {
  let v = ra - w * x;
  let m = ma + ra * x - 0.5 * w * x * x;

  for (const pl of pointLoads) {
    const active = includeLoadAtX ? x >= pl.a - 1e-9 : x > pl.a + 1e-9;
    if (active) {
      v -= pl.p;
      m -= pl.p * Math.max(0, x - pl.a);
    }
  }
  return { v, m };
}

export function evaluateContinuousElasticEIDeflectionAtX(
  sol: ContinuousSolution,
  xGlobal: number
): number {
  let spanIdx = sol.spans.length - 1;
  for (let j = 0; j < sol.spans.length; j++) {
    if (xGlobal <= sol.spans[j].endXM + 1e-6) {
      spanIdx = j;
      break;
    }
  }
  const sp = sol.spans[spanIdx];
  const u = Math.max(0, Math.min(sp.L, xGlobal - sp.startXM));
  // EI * delta(u) = -M_L * u^2 / 2 - V_L * u^3 / 6 + w * u^4 / 24 + sum P*(u-a)^3/6 - EI*theta_L * u
  let eiDelta =
    (-sp.mLeftElastic * u * u) / 2 -
    (sp.vLeftElastic * u * u * u) / 6 +
    (sp.w * Math.pow(u, 4)) / 24 -
    sp.eiThetaLeft * u;

  for (const pt of sp.pointLoadsLocal) {
    if (u > pt.a) {
      eiDelta += (pt.p * Math.pow(u - pt.a, 3)) / 6;
    }
  }
  return Math.max(0, eiDelta);
}

/**
 * Exact elastic EI * delta(x) (downward positive, in kN*m^3) via closed-form superposition.
 */
export function evaluateElasticEIDeflectionAtX(
  supportCondition: BeamInput['supportCondition'],
  L: number,
  x: number,
  w: number,
  pointLoads: { p: number; a: number }[],
  ra: number,
  ma: number
): number {
  if (supportCondition === 'simply_supported') {
    let eiDelta = (w * x * (L * L * L - 2 * L * x * x + x * x * x)) / 24;
    for (const pl of pointLoads) {
      const a = pl.a;
      const b = L - a;
      let term = (pl.p * b * x * (L * L - b * b - x * x)) / (6 * L);
      if (x > a) {
        term += (pl.p * Math.pow(x - a, 3)) / 6;
      }
      eiDelta += term;
    }
    return eiDelta;
  }

  if (supportCondition === 'cantilever') {
    let eiDelta = (w * x * x * (6 * L * L - 4 * L * x + x * x)) / 24;
    for (const pl of pointLoads) {
      const a = pl.a;
      if (x <= a) {
        eiDelta += (pl.p * x * x * (3 * a - x)) / 6;
      } else {
        eiDelta += (pl.p * a * a * (3 * x - a)) / 6;
      }
    }
    return eiDelta;
  }

  let eiDelta = (-ma * x * x) / 2 - (ra * x * x * x) / 6 + (w * Math.pow(x, 4)) / 24;
  for (const pl of pointLoads) {
    if (x > pl.a) {
      eiDelta += (pl.p * Math.pow(x - pl.a, 3)) / 6;
    }
  }
  return Math.max(0, eiDelta);
}

export function buildSfdBmdSeries(
  input: BeamInput,
  geometry: EffectiveGeometry,
  loads: LoadSummary,
  reactions: SupportReactions
): Omit<DiagramSeries, 'deflectionImmediateMm' | 'deflectionTotalMm'> {
  const L = geometry.totalEffectiveLengthM;
  const xSet = new Set<number>();
  const samplesPerSpan = geometry.isContinuous ? 70 : 180;

  for (const sp of geometry.spans) {
    for (let i = 0; i <= samplesPerSpan; i++) {
      xSet.add(Number((sp.startXM + (sp.effectiveSpanM * i) / samplesPerSpan).toFixed(6)));
    }
    // Add crisp step boundaries at interior supports
    if (geometry.isContinuous && sp.index > 0) {
      xSet.add(Number((sp.startXM - 1e-5).toFixed(6)));
      xSet.add(Number((sp.startXM + 1e-5).toFixed(6)));
    }
  }

  const facPts = loads.pointLoadsNormalized.map((pl) => ({ p: pl.factoredKn, a: pl.clampedPositionM }));
  const serPts = loads.pointLoadsNormalized.map((pl) => ({ p: pl.serviceKn, a: pl.clampedPositionM }));

  for (const pl of facPts) {
    if (pl.a > 1e-5 && pl.a < L - 1e-5) {
      xSet.add(Number((pl.a - 1e-5).toFixed(6)));
      xSet.add(Number(pl.a.toFixed(6)));
      xSet.add(Number((pl.a + 1e-5).toFixed(6)));
    }
  }

  const xM = Array.from(xSet).sort((a, b) => a - b);
  const shearFactoredKn: number[] = [];
  const shearElasticFactoredKn: number[] = [];
  const shearServiceKn: number[] = [];
  const momentFactoredKnm: number[] = [];
  const momentElasticFactoredKnm: number[] = [];
  const momentServiceKnm: number[] = [];

  const redistPercent = geometry.isContinuous ? Math.min(30, Math.max(0, input.momentRedistributionPercent ?? 0)) : 0;

  if (geometry.isContinuous) {
    const redistFrac = redistPercent / 100;
    const facSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.factoredUdlKnM),
      pointLoads: loads.pointLoadsNormalized.map((p) => ({ p: p.factoredKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: redistFrac,
    });
    const serSol = solveContinuousBeam({
      geometry,
      spanUdls: geometry.spans.map((s) => s.serviceUdlKnM),
      pointLoads: loads.pointLoadsNormalized.map((p) => ({ p: p.serviceKn, xGlobal: p.clampedPositionM })),
      leftEndFixed: Boolean(input.leftEndFixed),
      rightEndFixed: Boolean(input.rightEndFixed),
      redistributionFraction: 0,
    });

    for (let i = 0; i < xM.length; i++) {
      const x = xM[i];
      const isLeftStep = i + 1 < xM.length && Math.abs(xM[i + 1] - x) < 2e-5;
      const includeAtX = !isLeftStep;

      // Determine span index carefully across support discontinuities
      let spanIdx = facSol.spans.length - 1;
      for (let j = 0; j < facSol.spans.length; j++) {
        const sp = facSol.spans[j];
        if (x < sp.endXM - 1e-7 || (x <= sp.endXM + 1e-7 && isLeftStep) || j === facSol.spans.length - 1) {
          spanIdx = j;
          break;
        }
      }

      const fSp = facSol.spans[spanIdx];
      const sSp = serSol.spans[spanIdx];
      const u = Math.max(0, Math.min(fSp.L, x - fSp.startXM));

      const fRed = evaluateShearAndMomentAtX(u, fSp.vLeftRedist, fSp.mLeftRedist, fSp.w, fSp.pointLoadsLocal, includeAtX);
      const fEl = evaluateShearAndMomentAtX(u, fSp.vLeftElastic, fSp.mLeftElastic, fSp.w, fSp.pointLoadsLocal, includeAtX);
      const sEl = evaluateShearAndMomentAtX(u, sSp.vLeftElastic, sSp.mLeftElastic, sSp.w, sSp.pointLoadsLocal, includeAtX);

      shearFactoredKn.push(Number(fRed.v.toFixed(3)));
      shearElasticFactoredKn.push(Number(fEl.v.toFixed(3)));
      momentFactoredKnm.push(Number(fRed.m.toFixed(3)));
      momentElasticFactoredKnm.push(Number(fEl.m.toFixed(3)));
      shearServiceKn.push(Number(sEl.v.toFixed(3)));
      momentServiceKnm.push(Number(sEl.m.toFixed(3)));
    }
  } else {
    for (let i = 0; i < xM.length; i++) {
      const x = xM[i];
      const isLeftSideStep = i + 1 < xM.length && Math.abs(xM[i + 1] - x) < 2e-5;
      const includeAtX = !isLeftSideStep;

      const facRes = evaluateShearAndMomentAtX(
        x,
        reactions.reactionLeftFactoredKn,
        reactions.fixedMomentLeftFactoredKnm,
        loads.factoredUdlKnM,
        facPts,
        includeAtX
      );
      const serRes = evaluateShearAndMomentAtX(
        x,
        reactions.reactionLeftServiceKn,
        reactions.fixedMomentLeftServiceKnm,
        loads.totalServiceUdlKnM,
        serPts,
        includeAtX
      );

      shearFactoredKn.push(Number(facRes.v.toFixed(3)));
      shearServiceKn.push(Number(serRes.v.toFixed(3)));
      momentFactoredKnm.push(Number(facRes.m.toFixed(3)));
      momentServiceKnm.push(Number(serRes.m.toFixed(3)));
    }
  }

  let maxPositiveShearKn = -Infinity;
  let maxPositiveShearXM = 0;
  let maxNegativeShearKn = Infinity;
  let maxNegativeShearXM = 0;

  let maxPositiveMomentKnm = -Infinity;
  let maxPositiveMomentXM = 0;
  let maxNegativeMomentKnm = Infinity;
  let maxNegativeMomentXM = 0;

  const zeroShearLocationsM: number[] = [];

  for (let i = 0; i < xM.length; i++) {
    const v = shearFactoredKn[i];
    const m = momentFactoredKnm[i];
    const x = xM[i];

    if (v > maxPositiveShearKn) {
      maxPositiveShearKn = v;
      maxPositiveShearXM = x;
    }
    if (v < maxNegativeShearKn) {
      maxNegativeShearKn = v;
      maxNegativeShearXM = x;
    }
    if (m > maxPositiveMomentKnm) {
      maxPositiveMomentKnm = m;
      maxPositiveMomentXM = x;
    }
    if (m < maxNegativeMomentKnm) {
      maxNegativeMomentKnm = m;
      maxNegativeMomentXM = x;
    }

    if (i > 0) {
      const vPrev = shearFactoredKn[i - 1];
      const nearSupport = geometry.supportPositionsM.some((sx) => Math.abs(sx - x) < 0.02);
      if (!nearSupport && ((vPrev > 0 && v < 0) || (vPrev < 0 && v > 0))) {
        const dx = x - xM[i - 1];
        const t = Math.abs(vPrev) / (Math.abs(vPrev) + Math.abs(v));
        const xZero = Number((xM[i - 1] + t * dx).toFixed(3));
        if (!zeroShearLocationsM.some((z) => Math.abs(z - xZero) < 0.02)) {
          zeroShearLocationsM.push(xZero);
        }
      }
    }
  }

  if (maxPositiveShearKn < 0) maxPositiveShearKn = Math.max(0, maxPositiveShearKn);
  if (maxNegativeShearKn > 0) maxNegativeShearKn = Math.min(0, maxNegativeShearKn);
  if (maxPositiveMomentKnm < 0) maxPositiveMomentKnm = Math.max(0, maxPositiveMomentKnm);
  if (maxNegativeMomentKnm > 0) maxNegativeMomentKnm = Math.min(0, maxNegativeMomentKnm);

  const criticalShearPoints: DiagramCriticalPoint[] = [
    {
      label: `Max +V (${maxPositiveShearKn.toFixed(2)} kN)`,
      xM: maxPositiveShearXM,
      value: maxPositiveShearKn,
      unit: 'kN',
      kind: 'max_pos',
    },
  ];
  if (maxNegativeShearKn < -0.01) {
    criticalShearPoints.push({
      label: `Max -V (${maxNegativeShearKn.toFixed(2)} kN)`,
      xM: maxNegativeShearXM,
      value: maxNegativeShearKn,
      unit: 'kN',
      kind: 'max_neg',
    });
  }
  for (const zx of zeroShearLocationsM) {
    criticalShearPoints.push({
      label: `Zero V (${zx.toFixed(2)}m)`,
      xM: zx,
      value: 0,
      unit: 'kN',
      kind: 'zero',
    });
  }

  const criticalMomentPoints: DiagramCriticalPoint[] = [];
  if (maxPositiveMomentKnm > 0.01) {
    criticalMomentPoints.push({
      label: `Max +M (${maxPositiveMomentKnm.toFixed(2)} kN·m)`,
      xM: maxPositiveMomentXM,
      value: maxPositiveMomentKnm,
      unit: 'kN·m',
      kind: 'max_pos',
    });
  }
  if (maxNegativeMomentKnm < -0.01) {
    criticalMomentPoints.push({
      label: `Max -M (${maxNegativeMomentKnm.toFixed(2)} kN·m)`,
      xM: maxNegativeMomentXM,
      value: maxNegativeMomentKnm,
      unit: 'kN·m',
      kind: 'max_neg',
    });
  }

  return {
    xM,
    shearFactoredKn,
    shearElasticFactoredKn: geometry.isContinuous && redistPercent > 0 ? shearElasticFactoredKn : undefined,
    shearServiceKn,
    momentFactoredKnm,
    momentElasticFactoredKnm: geometry.isContinuous && redistPercent > 0 ? momentElasticFactoredKnm : undefined,
    momentServiceKnm,
    momentRedistributionAppliedPercent: redistPercent,
    maxPositiveShearKn,
    maxPositiveShearXM,
    maxNegativeShearKn,
    maxNegativeShearXM,
    maxPositiveMomentKnm,
    maxPositiveMomentXM,
    maxNegativeMomentKnm,
    maxNegativeMomentXM,
    zeroShearLocationsM,
    criticalShearPoints,
    criticalMomentPoints,
  };
}

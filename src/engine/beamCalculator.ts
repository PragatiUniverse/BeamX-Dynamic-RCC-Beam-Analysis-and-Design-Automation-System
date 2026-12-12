import { computeDeflectionAnalysis } from './deflection';
import { designFlexuralZone } from './flexuralDesign';
import {
  buildSfdBmdSeries,
  computeEffectiveGeometry,
  computeLoadSummary,
  computeSupportReactions,
} from './loadAnalysis';
import { selectReinforcementBars } from './reinforcement';
import { designShear } from './shearDesign';
import {
  BeamDesignOutput,
  BeamInput,
  DesignStatus,
  EquationStep,
  FlexuralZoneResult,
  SafetyCheckItem,
} from './types';
import { CONCRETE_PROPERTIES, STEEL_PROPERTIES, validateBeamInput } from './validation';

function evaluateDesignOnce(
  input: BeamInput,
  beamWidthMm: number,
  overallDepthMm: number
): Omit<BeamDesignOutput, 'autoSizingLog'> {
  const concrete = CONCRETE_PROPERTIES[input.concreteGrade];
  const steel = STEEL_PROPERTIES[input.steelGrade];
  const fckMpa = concrete.fck;
  const fyMpa = steel.fy;
  const ecMpa = 5000 * Math.sqrt(fckMpa);
  const fcrMpa = 0.7 * Math.sqrt(fckMpa);
  const tauBdDeformedMpa = Number((concrete.tauBdPlain * 1.6).toFixed(3));

  const stirrupGuessDia = input.stirrupDiaPreference === 'auto' ? 8 : input.stirrupDiaPreference;
  const geometry = computeEffectiveGeometry(input, beamWidthMm, overallDepthMm, stirrupGuessDia, 16);
  const loads = computeLoadSummary(input, geometry);
  const reactions = computeSupportReactions(input, geometry, loads);
  const diagramsBase = buildSfdBmdSeries(input, geometry, loads, reactions);

  // Design sagging (positive) and hogging (negative) flexural zones
  const maxPosM = Math.max(0, diagramsBase.maxPositiveMomentKnm);
  const maxNegM = Math.max(0, Math.abs(diagramsBase.maxNegativeMomentKnm));

  let sagging: FlexuralZoneResult | null = null;
  let hogging: FlexuralZoneResult | null = null;

  if (maxPosM > 0.01 || input.supportCondition === 'simply_supported') {
    sagging = designFlexuralZone({
      zoneName: 'Positive (Sagging)',
      designMomentKnm: maxPosM,
      geometry,
      fckMpa,
      fyMpa,
      xuMaxByD: steel.xuMaxByD,
      steelGrade: input.steelGrade,
      input,
      stirrupDiaMm: stirrupGuessDia,
    });
  }

  if (
    maxNegM > 0.01 ||
    input.supportCondition === 'cantilever' ||
    input.supportCondition === 'fixed_ended' ||
    input.supportCondition === 'continuous'
  ) {
    hogging = designFlexuralZone({
      zoneName: 'Negative (Hogging)',
      designMomentKnm: maxNegM,
      geometry,
      fckMpa,
      fyMpa,
      xuMaxByD: steel.xuMaxByD,
      steelGrade: input.steelGrade,
      input,
      stirrupDiaMm: stirrupGuessDia,
    });
  }

  const governing: FlexuralZoneResult =
    sagging && hogging
      ? hogging.designMomentKnm > sagging.designMomentKnm
        ? hogging
        : sagging
      : (hogging ?? sagging)!;

  // Map top and bottom reinforcement layouts clearly based on support condition
  let bottomBarLayout = governing.mainBars;
  let topBarLayout = governing.compBars;
  let topSteelRole = 'Hanger / Compression Steel';
  let bottomSteelRole = 'Primary Tension Steel (Sagging)';

  if (input.supportCondition === 'cantilever') {
    // Hogging governs: main tension is at TOP, compression/hanger at BOTTOM
    topBarLayout = hogging!.mainBars;
    bottomBarLayout = hogging!.compBars;
    topSteelRole = 'Primary Tension Steel (Hogging)';
    bottomSteelRole = hogging!.isDoublyReinforced ? 'Compression Steel' : 'Nominal Bottom Hanger Bars';
  } else if (input.supportCondition === 'fixed_ended' || input.supportCondition === 'continuous') {
    // Bottom gets sagging main steel (or comp steel from hogging if larger), Top gets hogging main steel
    const reqBottom = Math.max(sagging?.astProvidedMm2 ?? 0, hogging?.ascProvidedMm2 ?? 0);
    const reqTop = Math.max(hogging?.astProvidedMm2 ?? 0, sagging?.ascProvidedMm2 ?? 0);
    bottomBarLayout =
      sagging && sagging.astProvidedMm2 >= reqBottom
        ? sagging.mainBars
        : selectReinforcementBars({
            requiredAreaMm2: reqBottom,
            beamWidthMm,
            clearCoverMm: input.clearCoverMm,
            stirrupDiaMm: stirrupGuessDia,
            aggregateSizeMm: input.aggregateSizeMm,
          });
    topBarLayout =
      hogging && hogging.astProvidedMm2 >= reqTop
        ? hogging.mainBars
        : selectReinforcementBars({
            requiredAreaMm2: reqTop,
            beamWidthMm,
            clearCoverMm: input.clearCoverMm,
            stirrupDiaMm: stirrupGuessDia,
            aggregateSizeMm: input.aggregateSizeMm,
          });
    topSteelRole = 'Support Tension Steel (Hogging)';
    bottomSteelRole = 'Midspan Tension Steel (Sagging)';
  } else {
    // Simply supported
    bottomBarLayout = sagging!.mainBars;
    topBarLayout = sagging!.compBars;
    topSteelRole = sagging!.isDoublyReinforced ? 'Compression Steel' : 'Hanger Bars';
    bottomSteelRole = 'Primary Tension Steel (Sagging)';
  }

  // Refine shear with actual governing tensile steel
  const shear = designShear({
    input,
    geometry,
    loads,
    diagrams: diagramsBase,
    astProvidedMm2: governing.astProvidedMm2,
    fckMpa,
    fyMpa,
    tauCMaxMpa: concrete.tauCMax,
  });

  // Deflection analysis (IS 456 Annex C) using governing cracked section
  const deflectionOut = computeDeflectionAnalysis({
    input,
    geometry,
    loads,
    reactions,
    diagramsBase,
    astProvidedMm2: governing.astProvidedMm2,
    astRequiredMm2: governing.astRequiredMm2,
    ascProvidedMm2: governing.ascProvidedMm2,
    fckMpa,
    fyMpa,
    ecMpa,
    esMpa: steel.es,
    fcrMpa,
  });

  const diagrams = {
    ...diagramsBase,
    deflectionImmediateMm: deflectionOut.deflectionImmediateMm,
    deflectionTotalMm: deflectionOut.deflectionTotalMm,
  };

  // Development length & anchorage (IS 456 Cl. 26.2.1 & 26.2.3.3)
  const mainDia = governing.mainBars.barDiaMm;
  const sigmaS = 0.87 * fyMpa;
  const developmentLengthMm = Math.ceil((mainDia * sigmaS) / (4 * tauBdDeformedMpa));
  // Standard 90-deg bend anchorage = support width - clear cover + 8*dia hook/bend allowance (IS 456 Cl. 26.2.2.1)
  const supportWidthMin =
    input.supportCondition === 'cantilever'
      ? input.supportWidthLeftMm
      : Math.min(input.supportWidthLeftMm, input.supportWidthRightMm);
  const anchorageEquivalentMm = Math.max(0, supportWidthMin - input.clearCoverMm) + 12 * mainDia;
  const ldRequiredAtSupportMm = Math.ceil(developmentLengthMm / 3); // Cl. 26.2.3.3(a): at simple support >= Ld/3 (or Ld for cantilever/fixed)
  const requiresFullEndLd =
    input.supportCondition === 'cantilever' ||
    input.supportCondition === 'fixed_ended' ||
    (input.supportCondition === 'continuous' && (Boolean(input.leftEndFixed) || Boolean(input.rightEndFixed)));
  const anchorageTargetMm = requiresFullEndLd ? developmentLengthMm : ldRequiredAtSupportMm;
  const anchorageOk = anchorageEquivalentMm >= anchorageTargetMm;

  const detailingEquations: EquationStep[] = [
    {
      label: 'Design Bond Stress (Deformed HYSD)',
      formula: 'tau_bd = 1.6 * tau_bd,plain',
      substitution: `1.6 * ${concrete.tauBdPlain.toFixed(2)}`,
      result: tauBdDeformedMpa.toFixed(2),
      unit: 'MPa',
      clause: 'IS 456:2000 Cl. 26.2.1.1',
    },
    {
      label: 'Development Length (Tension)',
      formula: 'L_d = (phi * 0.87 * f_y) / (4 * tau_bd)',
      substitution: `(${mainDia} * 0.87 * ${fyMpa}) / (4 * ${tauBdDeformedMpa.toFixed(2)})`,
      result: developmentLengthMm.toString(),
      unit: 'mm',
      clause: 'IS 456:2000 Cl. 26.2.1',
    },
  ];

  // Compile all mandatory safety checks
  const safetyChecks: SafetyCheckItem[] = [];

  // 1. Geometry & Cover
  const minCoverOk = input.clearCoverMm >= 20;
  safetyChecks.push({
    id: 'cover',
    category: 'Geometry',
    title: 'Minimum Nominal Clear Cover',
    codeClause: 'IS 456:2000 Table 16',
    actualValue: `${input.clearCoverMm} mm`,
    limitValue: '>= 20 mm (Mild exposure)',
    status: minCoverOk ? 'PASS' : 'FAIL',
    notes: minCoverOk ? 'Nominal cover satisfies mild exposure minimum.' : 'Increase clear cover to at least 20 mm.',
  });

  // 2. Flexure checks
  const allZones = [sagging, hogging].filter((z): z is FlexuralZoneResult => z !== null);
  const flexureCapacityOk = allZones.every((z) => z.momentCapacityKnm >= z.designMomentKnm - 0.05);
  const singlyPrefViolated = allZones.some(
    (z) => z.requiresCompressionSteel && input.reinforcementPreference === 'singly'
  );
  const overReinforced = allZones.some((z) => z.sectionClassification === 'Over-Reinforced');

  safetyChecks.push({
    id: 'flexure_capacity',
    category: 'Flexure',
    title: 'Flexural Moment Capacity (M_u,cap >= M_u)',
    codeClause: 'IS 456:2000 Cl. 38.1 & Annex G',
    actualValue: `${governing.momentCapacityKnm.toFixed(2)} kN·m`,
    limitValue: `>= ${governing.designMomentKnm.toFixed(2)} kN·m`,
    status: flexureCapacityOk && !singlyPrefViolated ? 'PASS' : 'FAIL',
    notes: singlyPrefViolated
      ? 'Mu exceeds Mu,lim while Singly Reinforced preference is locked. Increase depth or allow doubly reinforced.'
      : flexureCapacityOk
        ? `Utilization ${(governing.utilizationRatio * 100).toFixed(1)}% (${governing.zoneName}).`
        : 'Moment capacity is below factored design moment.',
  });

  const redistPercent = diagrams.momentRedistributionAppliedPercent;
  const redistRatio = redistPercent / 100;
  const redistXuByDLimit = Number(Math.min(steel.xuMaxByD, 0.6 - redistRatio).toFixed(3));
  const actualXuByD = governing.xuMm / geometry.effectiveDepthMm;
  const redistDuctilityOk = redistPercent <= 0 || actualXuByD <= redistXuByDLimit + 0.005;

  safetyChecks.push({
    id: 'ductility',
    category: 'Flexure',
    title: redistPercent > 0 ? 'Section & Redistribution Ductility (Cl. 37.1.1)' : 'Section Ductility (x_u <= x_u,max)',
    codeClause: redistPercent > 0 ? 'IS 456:2000 Cl. 37.1.1(d) & 38.1' : 'IS 456:2000 Cl. 38.1',
    actualValue: `x_u/d = ${actualXuByD.toFixed(3)} (${governing.sectionClassification})`,
    limitValue: redistPercent > 0 ? `<= ${redistXuByDLimit.toFixed(3)} (0.6 - ${redistRatio.toFixed(2)})` : `<= ${steel.xuMaxByD.toFixed(2)}`,
    status: !overReinforced && redistDuctilityOk ? 'PASS' : 'FAIL',
    notes: !overReinforced && redistDuctilityOk
      ? 'Ductile under-reinforced mode satisfies rotation capacity for redistribution.'
      : !redistDuctilityOk
        ? `With ${redistPercent}% moment redistribution, IS 456 Cl. 37.1.1(d) limits x_u/d <= ${redistXuByDLimit.toFixed(2)}. Increase depth or reduce redistribution %.`
        : 'Over-reinforced section risks brittle concrete crushing.',
  });

  // 3. Reinforcement limits
  const minMaxSteelOk = allZones.every(
    (z) => z.astProvidedMm2 >= z.astMinMm2 && z.astProvidedMm2 <= z.astMaxMm2 && z.ascProvidedMm2 <= z.astMaxMm2
  );
  safetyChecks.push({
    id: 'steel_limits',
    category: 'Detailing',
    title: 'Minimum & Maximum Tensile Steel',
    codeClause: 'IS 456:2000 Cl. 26.5.1.1',
    actualValue: `${governing.astProvidedMm2.toFixed(0)} mm²`,
    limitValue: `${governing.astMinMm2.toFixed(0)} – ${governing.astMaxMm2.toFixed(0)} mm²`,
    status: minMaxSteelOk ? 'PASS' : 'FAIL',
    notes: minMaxSteelOk ? 'Provided steel falls within code min/max bounds.' : 'Steel area violates min/max limits.',
  });

  // 4. Bar clear spacing
  const spacingOk = topBarLayout.spacingOk && bottomBarLayout.spacingOk;
  safetyChecks.push({
    id: 'bar_spacing',
    category: 'Detailing',
    title: 'Horizontal Clear Bar Spacing',
    codeClause: 'IS 456:2000 Cl. 26.3.2',
    actualValue: `${Math.min(topBarLayout.clearSpacingMm, bottomBarLayout.clearSpacingMm).toFixed(1)} mm`,
    limitValue: `>= ${Math.max(topBarLayout.minRequiredSpacingMm, bottomBarLayout.minRequiredSpacingMm).toFixed(0)} mm`,
    status: spacingOk ? 'PASS' : 'REVIEW',
    notes: spacingOk
      ? 'Adequate clear spacing for aggregate passage and vibrator compaction.'
      : 'Bars are congested horizontally; widen beam or increase bar diameter.',
  });

  // 5. Shear crushing & stirrups
  const shearCrushingOk = shear.nominalShearStressMpa <= shear.tauCMaxMpa;
  safetyChecks.push({
    id: 'shear_stress',
    category: 'Shear',
    title: 'Maximum Shear Stress (tau_v <= tau_c,max)',
    codeClause: 'IS 456:2000 Cl. 40.2.3 & Table 20',
    actualValue: `${shear.nominalShearStressMpa.toFixed(3)} MPa`,
    limitValue: `<= ${shear.tauCMaxMpa.toFixed(2)} MPa`,
    status: shearCrushingOk ? 'PASS' : 'FAIL',
    notes: shearCrushingOk
      ? 'Concrete diagonal compression strut is safe.'
      : 'Beam section too small for shear; increase depth, width, or concrete grade.',
  });

  const stirrupOk = shear.providedSpacingMm >= 75 && shear.providedSpacingMm <= shear.codeMaxSpacingMm;
  safetyChecks.push({
    id: 'stirrup_spacing',
    category: 'Shear',
    title: 'Shear Stirrup Spacing & Min Steel',
    codeClause: 'IS 456:2000 Cl. 26.5.1.5 & 26.5.1.6',
    actualValue: `${shear.providedSpacingMm} mm c/c`,
    limitValue: `75 – ${shear.codeMaxSpacingMm.toFixed(0)} mm`,
    status: stirrupOk ? 'PASS' : 'REVIEW',
    notes: `${shear.stirrupLabel} satisfies minimum & maximum spacing limits.`,
  });

  // 6. Deflection checks
  const totalDeflOk = deflectionOut.deflection.totalLongTermDeflectionMm <= deflectionOut.deflection.permissibleTotalMm;
  safetyChecks.push({
    id: 'deflection_total',
    category: 'Deflection',
    title: 'Total Long-Term Deflection (Annex C)',
    codeClause: 'IS 456:2000 Cl. 23.2(a) & Annex C',
    actualValue: `${deflectionOut.deflection.totalLongTermDeflectionMm.toFixed(2)} mm`,
    limitValue: `<= ${deflectionOut.deflection.permissibleTotalMm.toFixed(2)} mm (L/250)`,
    status: totalDeflOk ? 'PASS' : 'FAIL',
    notes: totalDeflOk
      ? 'Includes cracked stiffness I_eff, shrinkage, and creep (theta=1.6).'
      : 'Long-term deflection exceeds L/250 limit; increase overall depth.',
  });

  const postDeflOk =
    deflectionOut.deflection.postConstructionDeflectionMm <=
    deflectionOut.deflection.permissiblePostConstructionMm;
  safetyChecks.push({
    id: 'deflection_post',
    category: 'Deflection',
    title: 'Post-Construction Partition Deflection',
    codeClause: 'IS 456:2000 Cl. 23.2(b)',
    actualValue: `${deflectionOut.deflection.postConstructionDeflectionMm.toFixed(2)} mm`,
    limitValue: `<= ${deflectionOut.deflection.permissiblePostConstructionMm.toFixed(2)} mm (min(L/350, 20mm))`,
    status: postDeflOk ? 'PASS' : 'FAIL',
    notes: 'Protects finishes and non-structural partitions from cracking.',
  });

  const ldRatioOk =
    deflectionOut.deflection.actualSpanDepthRatio <= deflectionOut.deflection.allowableSpanDepthRatio;
  safetyChecks.push({
    id: 'span_depth',
    category: 'Deflection',
    title: 'Span-to-Effective-Depth Ratio (L/d)',
    codeClause: 'IS 456:2000 Cl. 23.2.1 & Fig. 4/5',
    actualValue: `${deflectionOut.deflection.actualSpanDepthRatio.toFixed(2)}`,
    limitValue: `<= ${deflectionOut.deflection.allowableSpanDepthRatio.toFixed(2)}`,
    status: ldRatioOk ? 'PASS' : 'REVIEW',
    notes: ldRatioOk
      ? 'Satisfies basic L/d modified for tension & compression steel.'
      : 'Exceeds modified L/d ratio; verify detailed Annex C deflection closely.',
  });

  // 7. Anchorage & Development Length
  safetyChecks.push({
    id: 'anchorage',
    category: 'Detailing',
    title: 'Support Anchorage & Development Length',
    codeClause: 'IS 456:2000 Cl. 26.2.1 & 26.2.3.3',
    actualValue: `${anchorageEquivalentMm.toFixed(0)} mm available`,
    limitValue: `>= ${anchorageTargetMm} mm required (L_d = ${developmentLengthMm} mm)`,
    status: anchorageOk ? 'PASS' : 'REVIEW',
    notes: anchorageOk
      ? 'Support width + standard 90° bend satisfies anchorage requirement.'
      : 'Extend bars into support with standard 90°/180° U-hook or widen support.',
  });

  // Overall Design Status (NEVER return SAFE if any check failed or requires revision!)
  const hasFail = safetyChecks.some((c) => c.status === 'FAIL');
  const hasReview = safetyChecks.some((c) => c.status === 'REVIEW');
  const hasNotVerified = safetyChecks.some((c) => c.status === 'NOT VERIFIED');

  let overallStatus: DesignStatus = 'SAFE';
  if (hasNotVerified) {
    overallStatus = 'NOT VERIFIED';
  } else if (hasFail) {
    overallStatus = 'UNSAFE';
  } else if (hasReview) {
    overallStatus = 'REQUIRES REVISION';
  }

  const reviewFlags: string[] = [];
  for (const c of safetyChecks) {
    if (c.status === 'FAIL' || c.status === 'REVIEW') {
      reviewFlags.push(`${c.title} (${c.codeClause}): ${c.notes}`);
    }
  }
  if (input.supportCondition === 'fixed_ended') {
    reviewFlags.push(
      'Fixed-ended support assumes fully rigid end rotational restraint; verify column/wall stiffness at supports.'
    );
  }
  if (input.clearSpanM > 10) {
    reviewFlags.push(
      'Long span (> 10 m) detected: verify lateral stability per IS 456 Cl. 23.3 and consider flanged/prestressed section.'
    );
  }

  return {
    status: overallStatus,
    calculatedAt: new Date().toISOString(),
    validationErrors: [],
    inputNormalized: input,
    materialProps: {
      fckMpa,
      fyMpa,
      ecMpa: Number(ecMpa.toFixed(1)),
      esMpa: steel.es,
      fcrMpa: Number(fcrMpa.toFixed(3)),
      xuMaxByD: steel.xuMaxByD,
      tauCMaxMpa: concrete.tauCMax,
      tauBdPlainMpa: concrete.tauBdPlain,
      tauBdDeformedMpa,
    },
    geometry,
    loads,
    reactions,
    diagrams,
    flexure: {
      governing,
      sagging,
      hogging,
    },
    shear,
    deflection: deflectionOut.deflection,
    detailing: {
      developmentLengthMm,
      anchorageAvailableMm: Number(anchorageEquivalentMm.toFixed(0)),
      anchorageOk,
      topBarLayout,
      bottomBarLayout,
      stirrupSummary: shear.stirrupLabel,
      topSteelRole,
      bottomSteelRole,
      equations: detailingEquations,
    },
    safetyChecks,
    assumptionsAndNotices: {
      assumptions: [
        'Rectangular reinforced concrete beam cross-section (b × D) under single-span planar bending and shear.',
        'Reinforced concrete unit weight taken as 25 kN/m³ (IS 875 Part 1).',
        'Limit State of Collapse primary load combination: 1.5 (DL + LL) per IS 456:2000 Table 18.',
        'Long-term creep deflection evaluated using 28-day creep coefficient theta = 1.6 (IS 456 Cl. 6.2.5.1) under sustained load (DL + 0.25 LL) and ultimate shrinkage strain 0.0003 (Cl. 6.2.4.1).',
        'Exposure condition assumed Mild (minimum nominal cover >= 20 mm per IS 456 Table 16); verify durability exposure for external/marine environments.',
      ],
      reviewFlags,
      codeReferences: [
        'IS 456:2000 Cl. 22.2 — Effective span definitions',
        'IS 456:2000 Cl. 23.2 & Annex C — Short-term cracked & long-term deflection',
        'IS 456:2000 Cl. 26.2, 26.3, 26.5 — Development length, bar spacing, min/max steel',
        'IS 456:2000 Cl. 38.1 & Annex G — Limit state of collapse in flexure',
        'IS 456:2000 Cl. 40, Table 19 & 20 — Limit state of collapse in shear',
      ],
      disclaimer:
        'Preliminary design output generated per IS 456:2000 Limit State Method. All structural calculations, drawings, and site conditions must be independently verified and signed off by a qualified structural engineer before construction.',
    },
  };
}

export function calculateBeamDesign(input: BeamInput): BeamDesignOutput {
  const validationErrors = validateBeamInput(input);

  if (validationErrors.length > 0) {
    // Run safe fallback geometry so structural output object exists, but force NOT VERIFIED status
    const safeInput: BeamInput = {
      ...input,
      clearSpanM: Number.isFinite(input.clearSpanM) && input.clearSpanM > 0.3 ? Math.min(30, input.clearSpanM) : 5.0,
      supportWidthLeftMm:
        Number.isFinite(input.supportWidthLeftMm) && input.supportWidthLeftMm >= 100 ? input.supportWidthLeftMm : 230,
      supportWidthRightMm:
        Number.isFinite(input.supportWidthRightMm) && input.supportWidthRightMm >= 100 ? input.supportWidthRightMm : 230,
      clearCoverMm: Number.isFinite(input.clearCoverMm) && input.clearCoverMm >= 15 ? input.clearCoverMm : 25,
      aggregateSizeMm: Number.isFinite(input.aggregateSizeMm) && input.aggregateSizeMm >= 10 ? input.aggregateSizeMm : 20,
      liveLoadKnM: Number.isFinite(input.liveLoadKnM) && input.liveLoadKnM >= 0 ? input.liveLoadKnM : 10,
      additionalDeadLoadKnM:
        Number.isFinite(input.additionalDeadLoadKnM) && input.additionalDeadLoadKnM >= 0
          ? input.additionalDeadLoadKnM
          : 5,
      beamWidthMm: Number.isFinite(input.beamWidthMm) && input.beamWidthMm >= 150 ? input.beamWidthMm : 250,
      overallDepthMm: Number.isFinite(input.overallDepthMm) && input.overallDepthMm >= 200 ? input.overallDepthMm : 450,
      pointLoads: [],
    };
    const base = evaluateDesignOnce(safeInput, safeInput.beamWidthMm, safeInput.overallDepthMm);
    return {
      ...base,
      status: 'NOT VERIFIED',
      validationErrors,
      autoSizingLog: ['Calculation blocked from verification due to invalid user input parameters.'],
    };
  }

  if (input.sizingMode === 'manual') {
    const res = evaluateDesignOnce(input, input.beamWidthMm, input.overallDepthMm);
    return {
      ...res,
      autoSizingLog: [
        `Manual section specified: ${input.beamWidthMm} mm × ${input.overallDepthMm} mm. Overall status: ${res.status}.`,
      ],
    };
  }

  // Automatic beam sizing loop
  const autoSizingLog: string[] = [];
  const maxSpanM =
    input.supportCondition === 'continuous' && (input.continuousSpans?.length ?? 0) >= 2
      ? Math.max(...input.continuousSpans!.map((s) => s.clearSpanM))
      : input.clearSpanM;
  const spanMm = maxSpanM * 1000;
  const depthDivisor =
    input.supportCondition === 'cantilever'
      ? 7.5
      : input.supportCondition === 'fixed_ended' || input.supportCondition === 'continuous'
        ? 13.5
        : 11.5;

  let width = Math.max(230, Math.ceil(spanMm / 24 / 25) * 25);
  width = Math.min(600, Math.max(230, width));
  let depth = Math.max(300, Math.ceil(spanMm / depthDivisor / 25) * 25);

  // Respect practical depth/width ratio (1.4 <= D/b <= 2.5)
  if (depth / width > 2.6) {
    width = Math.ceil(depth / 2.4 / 25) * 25;
  }

  autoSizingLog.push(`Initial heuristic trial section: ${width} mm × ${depth} mm.`);

  let bestResult = evaluateDesignOnce(input, width, depth);
  const maxIterations = 35;

  for (let iter = 1; iter <= maxIterations; iter++) {
    const failedChecks = bestResult.safetyChecks.filter((c) => c.status === 'FAIL' || c.status === 'REVIEW');
    // Ignore anchorage review flag when sizing beam cross-section (anchorage depends primarily on support width)
    const sectionFailures = failedChecks.filter((c) => c.id !== 'anchorage');

    if (sectionFailures.length === 0) {
      autoSizingLog.push(
        `Converged at iteration ${iter}: ${width} mm × ${depth} mm satisfies flexure, shear, deflection, and bar spacing.`
      );
      break;
    }

    const needSpacingOrWidth = sectionFailures.some(
      (c) => c.id === 'bar_spacing' || c.id === 'shear_stress'
    );
    const needDepth = sectionFailures.some(
      (c) =>
        c.id === 'flexure_capacity' ||
        c.id === 'ductility' ||
        c.id === 'deflection_total' ||
        c.id === 'deflection_post' ||
        c.id === 'span_depth' ||
        c.id === 'stirrup_spacing'
    );

    if (needSpacingOrWidth && width < 550 && (width < depth * 0.6 || !needDepth)) {
      width += 25;
    } else if (needDepth && depth < 1800) {
      depth += 25;
      if (depth / width > 2.75 && width < 600) {
        width += 25;
      }
    } else if (width < 750) {
      width += 25;
    } else {
      autoSizingLog.push(
        `Reached maximum auto-sizing bounds (${width} × ${depth} mm); manual engineer review required.`
      );
      break;
    }

    bestResult = evaluateDesignOnce(input, width, depth);
  }

  return {
    ...bestResult,
    autoSizingLog,
  };
}

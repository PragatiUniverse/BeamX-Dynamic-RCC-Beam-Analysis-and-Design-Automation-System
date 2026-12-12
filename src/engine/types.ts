export type SupportCondition = 'simply_supported' | 'cantilever' | 'fixed_ended' | 'continuous';
export type ConcreteGrade = 'M20' | 'M25' | 'M30' | 'M35' | 'M40';
export type SteelGrade = 'Fe415' | 'Fe500';
export type ReinforcementPreference = 'auto' | 'singly' | 'doubly';
export type SizingMode = 'auto' | 'manual';
export type DesignStatus = 'SAFE' | 'UNSAFE' | 'REQUIRES REVISION' | 'NOT VERIFIED';

export interface PointLoad {
  id: string;
  magnitudeKn: number;
  positionM: number;
  loadType: 'dead' | 'live';
}

export interface ContinuousSpanInput {
  id: string;
  clearSpanM: number;
  liveLoadKnM: number;
  additionalDeadLoadKnM: number;
}

export interface BeamInput {
  id?: string;
  projectName: string;
  beamLabel: string;
  engineerName: string;
  notes: string;
  clearSpanM: number;
  supportWidthLeftMm: number;
  supportWidthRightMm: number;
  sizingMode: SizingMode;
  beamWidthMm: number;
  overallDepthMm: number;
  clearCoverMm: number;
  aggregateSizeMm: number;
  supportCondition: SupportCondition;
  liveLoadKnM: number;
  additionalDeadLoadKnM: number;
  pointLoads: PointLoad[];
  concreteGrade: ConcreteGrade;
  steelGrade: SteelGrade;
  reinforcementPreference: ReinforcementPreference;
  stirrupDiaPreference: 'auto' | 8 | 10 | 12;
  // Continuous beam fields
  continuousSpans?: ContinuousSpanInput[];
  intermediateSupportWidthMm?: number;
  leftEndFixed?: boolean;
  rightEndFixed?: boolean;
  momentRedistributionPercent?: number;
}

export interface EquationStep {
  label: string;
  formula: string;
  substitution: string;
  result: string;
  unit: string;
  clause?: string;
}

export interface SpanGeometrySegment {
  index: number;
  clearSpanM: number;
  effectiveSpanM: number;
  startXM: number;
  endXM: number;
  liveLoadKnM: number;
  additionalDeadLoadKnM: number;
  serviceUdlKnM: number;
  factoredUdlKnM: number;
}

export interface EffectiveGeometry {
  clearSpanM: number;
  effectiveSpanM: number;
  governingSpanM: number;
  totalEffectiveLengthM: number;
  isContinuous: boolean;
  spanCount: number;
  spans: SpanGeometrySegment[];
  supportPositionsM: number[];
  beamWidthMm: number;
  overallDepthMm: number;
  effectiveDepthMm: number;
  topEffectiveCoverMm: number;
  clearCoverMm: number;
  aggregateSizeMm: number;
  effectiveSpanClause: string;
  effectiveSpanNote: string;
}

export interface NormalizedPointLoad extends PointLoad {
  serviceKn: number;
  factoredKn: number;
  clampedPositionM: number;
}

export interface LoadSummary {
  selfWeightKnM: number;
  deadLoadUdlKnM: number;
  liveLoadUdlKnM: number;
  totalServiceUdlKnM: number;
  factoredUdlKnM: number;
  totalServicePointLoadKn: number;
  totalFactoredPointLoadKn: number;
  totalServiceLoadKn: number;
  totalFactoredLoadKn: number;
  loadCombinationFormula: string;
  pointLoadsNormalized: NormalizedPointLoad[];
  equations: EquationStep[];
}

export interface SupportNodeReaction {
  index: number;
  label: string;
  xM: number;
  isInterior: boolean;
  serviceKn: number;
  factoredKn: number;
  elasticMomentFactoredKnm: number;
  redistributedMomentFactoredKnm: number;
  elasticMomentServiceKnm: number;
}

export interface SupportReactions {
  reactionLeftServiceKn: number;
  reactionRightServiceKn: number;
  reactionLeftFactoredKn: number;
  reactionRightFactoredKn: number;
  fixedMomentLeftFactoredKnm: number;
  fixedMomentRightFactoredKnm: number;
  fixedMomentLeftServiceKnm: number;
  fixedMomentRightServiceKnm: number;
  supportReactionsList: SupportNodeReaction[];
  equations: EquationStep[];
}

export interface DiagramCriticalPoint {
  label: string;
  xM: number;
  value: number;
  unit: string;
  kind: 'max_pos' | 'max_neg' | 'zero' | 'critical';
}

export interface DiagramSeries {
  xM: number[];
  shearFactoredKn: number[];
  shearElasticFactoredKn?: number[];
  shearServiceKn: number[];
  momentFactoredKnm: number[];
  momentElasticFactoredKnm?: number[];
  momentServiceKnm: number[];
  deflectionImmediateMm: number[];
  deflectionTotalMm: number[];
  momentRedistributionAppliedPercent: number;
  maxPositiveShearKn: number;
  maxPositiveShearXM: number;
  maxNegativeShearKn: number;
  maxNegativeShearXM: number;
  maxPositiveMomentKnm: number;
  maxPositiveMomentXM: number;
  maxNegativeMomentKnm: number;
  maxNegativeMomentXM: number;
  zeroShearLocationsM: number[];
  criticalShearPoints: DiagramCriticalPoint[];
  criticalMomentPoints: DiagramCriticalPoint[];
}

export interface BarLayout {
  barDiaMm: number;
  barCount: number;
  layers: number;
  barsPerLayer: number[];
  areaProvidedMm2: number;
  clearSpacingMm: number;
  minRequiredSpacingMm: number;
  spacingOk: boolean;
  label: string;
  isHanger?: boolean;
}

export interface FlexuralZoneResult {
  zoneName: 'Positive (Sagging)' | 'Negative (Hogging)';
  designMomentKnm: number;
  muLimKnm: number;
  requiresCompressionSteel: boolean;
  isDoublyReinforced: boolean;
  sectionClassification: 'Under-Reinforced' | 'Balanced' | 'Over-Reinforced';
  xuMm: number;
  xuMaxMm: number;
  astRequiredMm2: number;
  ascRequiredMm2: number;
  astMinMm2: number;
  astMaxMm2: number;
  astProvidedMm2: number;
  ascProvidedMm2: number;
  momentCapacityKnm: number;
  utilizationRatio: number;
  mainBars: BarLayout;
  compBars: BarLayout;
  flexureOk: boolean;
  equations: EquationStep[];
}

export interface ShearResult {
  maxShearFactoredKn: number;
  criticalShearFactoredKn: number;
  criticalSectionFromSupportM: number;
  nominalShearStressMpa: number;
  tauCMaxMpa: number;
  ptPercent: number;
  tauCMpa: number;
  vusKn: number;
  stirrupDiaMm: number;
  stirrupLegs: number;
  calculatedSpacingMm: number;
  minReinfMaxSpacingMm: number;
  codeMaxSpacingMm: number;
  providedSpacingMm: number;
  stirrupLabel: string;
  shearStatus: DesignStatus;
  equations: EquationStep[];
}

export interface DeflectionResult {
  grossInertiaMm4: number;
  crackedInertiaMm4: number;
  effectiveInertiaMm4: number;
  crackingMomentKnm: number;
  maxServiceMomentKnm: number;
  crackedNeutralAxisMm: number;
  immediateDeflectionMm: number;
  maxDeflectionLocationM: number;
  shrinkageDeflectionMm: number;
  creepDeflectionMm: number;
  totalLongTermDeflectionMm: number;
  permissibleTotalMm: number;
  postConstructionDeflectionMm: number;
  permissiblePostConstructionMm: number;
  actualSpanDepthRatio: number;
  allowableSpanDepthRatio: number;
  deflectionStatus: DesignStatus;
  equations: EquationStep[];
}

export interface SafetyCheckItem {
  id: string;
  category: 'Geometry' | 'Flexure' | 'Shear' | 'Deflection' | 'Detailing';
  title: string;
  codeClause: string;
  actualValue: string;
  limitValue: string;
  status: 'PASS' | 'FAIL' | 'REVIEW' | 'NOT VERIFIED';
  notes: string;
}

export interface DetailingResult {
  developmentLengthMm: number;
  anchorageAvailableMm: number;
  anchorageOk: boolean;
  topBarLayout: BarLayout;
  bottomBarLayout: BarLayout;
  stirrupSummary: string;
  topSteelRole: string;
  bottomSteelRole: string;
  equations: EquationStep[];
}

export interface AssumptionsAndNotices {
  assumptions: string[];
  reviewFlags: string[];
  codeReferences: string[];
  disclaimer: string;
}

export interface BeamDesignOutput {
  status: DesignStatus;
  calculatedAt: string;
  validationErrors: string[];
  inputNormalized: BeamInput;
  materialProps: {
    fckMpa: number;
    fyMpa: number;
    ecMpa: number;
    esMpa: number;
    fcrMpa: number;
    xuMaxByD: number;
    tauCMaxMpa: number;
    tauBdPlainMpa: number;
    tauBdDeformedMpa: number;
  };
  geometry: EffectiveGeometry;
  loads: LoadSummary;
  reactions: SupportReactions;
  diagrams: DiagramSeries;
  flexure: {
    governing: FlexuralZoneResult;
    sagging: FlexuralZoneResult | null;
    hogging: FlexuralZoneResult | null;
  };
  shear: ShearResult;
  deflection: DeflectionResult;
  detailing: DetailingResult;
  safetyChecks: SafetyCheckItem[];
  assumptionsAndNotices: AssumptionsAndNotices;
  autoSizingLog: string[];
}

export interface SavedBeamDesign {
  id: string;
  projectName: string;
  beamLabel: string;
  engineerName: string;
  status: DesignStatus;
  input: BeamInput;
  output: BeamDesignOutput;
  createdAt: string;
  updatedAt: string;
}

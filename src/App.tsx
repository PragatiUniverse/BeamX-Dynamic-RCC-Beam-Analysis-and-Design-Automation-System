import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileDown,
  HelpCircle,
  PlusCircle,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BeamInputForm } from './components/BeamInputForm';
import { CalculationBreakdown } from './components/CalculationBreakdown';
import { DesignHistoryView } from './components/DesignHistoryView';
import { KpiGrid } from './components/KpiGrid';
import {
  BmdPlotlyChart,
  CrossSectionPlotly,
  DeflectionPlotlyChart,
  ReinforcementLayoutPlotly,
  SfdPlotlyChart,
} from './components/PlotlyDiagrams';
import { ReinforcementSvgDrawings } from './components/ReinforcementSvg';
import { NavPageId, Sidebar } from './components/Sidebar';
import { StatusIndicator } from './components/StatusBadge';
import { TopBar } from './components/TopBar';
import { calculateBeamDesign } from './engine/beamCalculator';
import { BeamInput, SavedBeamDesign } from './engine/types';
import { generateBeamPdfReport } from './utils/pdfReport';

const INITIAL_BEAM_INPUT: BeamInput = {
  projectName: 'Commercial Building — Level 2',
  beamLabel: 'FB-201',
  engineerName: '',
  notes: '',
  clearSpanM: 6.0,
  supportWidthLeftMm: 300,
  supportWidthRightMm: 300,
  sizingMode: 'auto',
  beamWidthMm: 250,
  overallDepthMm: 500,
  clearCoverMm: 25,
  aggregateSizeMm: 20,
  supportCondition: 'simply_supported',
  liveLoadKnM: 12.0,
  additionalDeadLoadKnM: 10.0,
  pointLoads: [
    {
      id: 'pl-initial-1',
      magnitudeKn: 25,
      positionM: 3.0,
      loadType: 'live',
    },
  ],
  concreteGrade: 'M25',
  steelGrade: 'Fe500',
  reinforcementPreference: 'auto',
  stirrupDiaPreference: 'auto',
};

const STARTING_CONFIGS: {
  id: string;
  title: string;
  subtitle: string;
  input: BeamInput;
}[] = [
  {
    id: 'ss-floor',
    title: 'Simply Supported Floor Beam',
    subtitle: '6.0 m span · 12 kN/m LL · 10 kN/m ADL · 25 kN midspan point load · M25 / Fe500',
    input: INITIAL_BEAM_INPUT,
  },
  {
    id: 'cantilever-balcony',
    title: 'Cantilever Canopy / Balcony Beam',
    subtitle: '2.8 m overhang · 8 kN/m LL · 6 kN/m ADL · 18 kN tip point load · M25 / Fe500',
    input: {
      projectName: 'Residential Tower — Podium',
      beamLabel: 'CB-104',
      engineerName: '',
      notes: 'Cantilever overhang supporting fascia glazing',
      clearSpanM: 2.8,
      supportWidthLeftMm: 400,
      supportWidthRightMm: 300,
      sizingMode: 'auto',
      beamWidthMm: 250,
      overallDepthMm: 450,
      clearCoverMm: 30,
      aggregateSizeMm: 20,
      supportCondition: 'cantilever',
      liveLoadKnM: 8.0,
      additionalDeadLoadKnM: 6.0,
      pointLoads: [{ id: 'pl-cant-1', magnitudeKn: 18, positionM: 2.8, loadType: 'dead' }],
      concreteGrade: 'M25',
      steelGrade: 'Fe500',
      reinforcementPreference: 'auto',
      stirrupDiaPreference: 'auto',
    },
  },
  {
    id: 'fixed-transfer',
    title: 'Fixed-Ended Transfer Beam',
    subtitle: '7.5 m span · 20 kN/m LL · 15 kN/m ADL · Dual point loads · M30 / Fe500',
    input: {
      projectName: 'Mixed-Use Core Frame',
      beamLabel: 'TB-01',
      engineerName: '',
      notes: 'Rigidly framed into shear walls at both ends',
      clearSpanM: 7.5,
      supportWidthLeftMm: 450,
      supportWidthRightMm: 450,
      sizingMode: 'auto',
      beamWidthMm: 300,
      overallDepthMm: 600,
      clearCoverMm: 25,
      aggregateSizeMm: 20,
      supportCondition: 'fixed_ended',
      liveLoadKnM: 20.0,
      additionalDeadLoadKnM: 15.0,
      pointLoads: [
        { id: 'pl-fix-1', magnitudeKn: 45, positionM: 2.5, loadType: 'dead' },
        { id: 'pl-fix-2', magnitudeKn: 45, positionM: 5.0, loadType: 'live' },
      ],
      concreteGrade: 'M30',
      steelGrade: 'Fe500',
      reinforcementPreference: 'auto',
      stirrupDiaPreference: 'auto',
    },
  },
  {
    id: 'continuous-3span',
    title: '3-Span Continuous Beam (15% Redistribution)',
    subtitle: '5.0 m + 6.5 m + 5.0 m spans · Variable LL/ADL · 15% IS 456 Cl. 37.1.1 redistribution · M25 / Fe500',
    input: {
      projectName: 'Commercial Podium Grid B',
      beamLabel: 'CB-301',
      engineerName: '',
      notes: '3-span continuous beam with 15% negative moment redistribution per IS 456 Cl. 37.1.1',
      clearSpanM: 5.0,
      supportWidthLeftMm: 300,
      supportWidthRightMm: 300,
      intermediateSupportWidthMm: 300,
      leftEndFixed: false,
      rightEndFixed: false,
      momentRedistributionPercent: 15,
      continuousSpans: [
        { id: 'cspan-1', clearSpanM: 5.0, liveLoadKnM: 12.0, additionalDeadLoadKnM: 10.0 },
        { id: 'cspan-2', clearSpanM: 6.5, liveLoadKnM: 15.0, additionalDeadLoadKnM: 12.0 },
        { id: 'cspan-3', clearSpanM: 5.0, liveLoadKnM: 12.0, additionalDeadLoadKnM: 10.0 },
      ],
      sizingMode: 'auto',
      beamWidthMm: 250,
      overallDepthMm: 500,
      clearCoverMm: 25,
      aggregateSizeMm: 20,
      supportCondition: 'continuous',
      liveLoadKnM: 12.0,
      additionalDeadLoadKnM: 10.0,
      pointLoads: [
        { id: 'pl-cont-1', magnitudeKn: 30, positionM: 8.25, loadType: 'live' },
      ],
      concreteGrade: 'M25',
      steelGrade: 'Fe500',
      reinforcementPreference: 'auto',
      stirrupDiaPreference: 'auto',
    },
  },
  {
    id: 'blank-custom',
    title: 'Custom Blank Beam',
    subtitle: '4.5 m simply supported · 5 kN/m LL · 5 kN/m ADL · No point loads · M20 / Fe415',
    input: {
      projectName: 'New Structural Project',
      beamLabel: 'B1',
      engineerName: '',
      notes: '',
      clearSpanM: 4.5,
      supportWidthLeftMm: 230,
      supportWidthRightMm: 230,
      sizingMode: 'auto',
      beamWidthMm: 230,
      overallDepthMm: 400,
      clearCoverMm: 25,
      aggregateSizeMm: 20,
      supportCondition: 'simply_supported',
      liveLoadKnM: 5.0,
      additionalDeadLoadKnM: 5.0,
      pointLoads: [],
      concreteGrade: 'M20',
      steelGrade: 'Fe415',
      reinforcementPreference: 'auto',
      stirrupDiaPreference: 'auto',
    },
  },
];

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [beamInput, setBeamInput] = useState<BeamInput>(INITIAL_BEAM_INPUT);
  const [savedDesigns, setSavedDesigns] = useState<SavedBeamDesign[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Real-time structural calculation updated instantaneously on any input change
  const design = useMemo(() => calculateBeamDesign(beamInput), [beamInput]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/designs');
      if (res.ok) {
        const data = (await res.json()) as SavedBeamDesign[];
        setSavedDesigns(data);
      }
    } catch {
      // Keep quiet on initial network hiccup
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleSaveDesign = async () => {
    setIsSaving(true);
    try {
      const hasExistingId = Boolean(beamInput.id && savedDesigns.some((d) => d.id === beamInput.id));
      const url = hasExistingId ? `/api/designs/${beamInput.id}` : '/api/designs';
      const method = hasExistingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(beamInput),
      });

      if (!res.ok) {
        throw new Error('Failed to save design.');
      }
      const saved = (await res.json()) as SavedBeamDesign;
      setBeamInput(saved.input);
      await fetchHistory();
      showToast(hasExistingId ? `Updated ${saved.beamLabel} in SQLite.` : `Saved ${saved.beamLabel} to SQLite.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save design.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadSaved = (saved: SavedBeamDesign) => {
    setBeamInput(saved.input);
    setActivePage('inputs');
    showToast(`Loaded ${saved.beamLabel} for editing.`);
  };

  const handleRecalculateSaved = async (id: string) => {
    try {
      const res = await fetch(`/api/designs/${id}/recalculate`, { method: 'POST' });
      if (res.ok) {
        await fetchHistory();
        showToast('Recalculated saved design using latest IS 456 engine.');
      }
    } catch {
      showToast('Recalculation failed.');
    }
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      const res = await fetch(`/api/designs/${id}`, { method: 'DELETE' });
      if (res.ok) {
        if (beamInput.id === id) {
          setBeamInput((prev) => ({ ...prev, id: undefined }));
        }
        await fetchHistory();
        showToast('Design deleted from history.');
      }
    } catch {
      showToast('Delete failed.');
    }
  };

  const renderCheckIcon = (st: 'PASS' | 'FAIL' | 'REVIEW' | 'NOT VERIFIED') => {
    if (st === 'PASS') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    if (st === 'FAIL') return <XCircle className="w-4 h-4 text-red-600 shrink-0" />;
    if (st === 'REVIEW') return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
    return <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />;
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        beamLabel={beamInput.beamLabel}
        projectName={beamInput.projectName}
        status={design.status}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          projectName={beamInput.projectName}
          beamLabel={beamInput.beamLabel}
          status={design.status}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSaveDesign={handleSaveDesign}
          onGoToPdf={() => setActivePage('pdf-report')}
          isSaving={isSaving}
        />

        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-slate-700">
            {toastMessage}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* 1. HOME DASHBOARD */}
          {activePage === 'dashboard' && (
            <div className="space-y-6">
              {/* Hero Summary Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="font-display font-bold text-lg text-slate-900">
                      {beamInput.projectName || 'Active Structural Beam'} — {beamInput.beamLabel || 'B1'}
                    </h2>
                    <StatusIndicator status={design.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {design.geometry.isContinuous
                      ? `Continuous (${design.geometry.spanCount} spans · Total ${design.geometry.totalEffectiveLengthM.toFixed(2)} m · ${design.diagrams.momentRedistributionAppliedPercent}% moment redistribution)`
                      : `${beamInput.supportCondition.replace('_', ' ')} · Clear Span ${beamInput.clearSpanM.toFixed(2)} m`}{' '}
                    · {beamInput.concreteGrade} Concrete · {beamInput.steelGrade} Steel · IS 456:2000 Limit State Design
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActivePage('inputs')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                    <span>Edit Parameters</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('new-design')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>New Beam Design</span>
                  </button>
                </div>
              </div>

              <KpiGrid design={design} />

              {/* Dual Live Diagrams */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display font-semibold text-sm text-slate-900">
                      Shear Force Diagram (SFD)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActivePage('sfd')}
                      className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Expand</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <SfdPlotlyChart design={design} height={310} />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display font-semibold text-sm text-slate-900">
                      Bending Moment Diagram (BMD)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActivePage('bmd')}
                      className="text-xs font-medium text-purple-700 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Expand</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <BmdPlotlyChart design={design} height={310} />
                </div>
              </div>

              {/* Dynamic SVG Drawings Preview */}
              <ReinforcementSvgDrawings design={design} showExportButtons={false} />

              {/* Safety Check Quick Audit */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    IS 456:2000 Design Compliance Checklist
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActivePage('results')}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Full Equations & Results
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200">
                  {design.safetyChecks.map((chk) => (
                    <div key={chk.id} className="bg-white p-4 flex items-start gap-3">
                      {renderCheckIcon(chk.status)}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">{chk.title}</div>
                        <div className="text-[11px] font-mono-nums text-slate-600 mt-0.5">
                          {chk.actualValue} · Limit: {chk.limitValue}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{chk.codeClause}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. NEW BEAM DESIGN */}
          {activePage === 'new-design' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h2 className="font-display font-bold text-base text-slate-900">
                  Start a New Reinforced Concrete Beam Design
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                  Select a structural configuration below to load its engineering inputs into the live IS 456:2000 solver, or start from clean custom parameters. All analysis diagrams and reinforcement details compute dynamically.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                  {STARTING_CONFIGS.map((cfg) => (
                    <div
                      key={cfg.id}
                      className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-blue-400 transition-colors bg-slate-50/40"
                    >
                      <div>
                        <h3 className="font-display font-semibold text-sm text-slate-900">{cfg.title}</h3>
                        <p className="text-xs text-slate-600 mt-1">{cfg.subtitle}</p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setBeamInput({ ...cfg.input, id: undefined });
                            setActivePage('inputs');
                            showToast(`Loaded "${cfg.title}" parameters.`);
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                        >
                          Configure Inputs
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBeamInput({ ...cfg.input, id: undefined });
                            setActivePage('results');
                            showToast(`Calculated "${cfg.title}" design.`);
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          Run & View Results
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. BEAM INPUT PARAMETERS */}
          {activePage === 'inputs' && (
            <BeamInputForm
              input={beamInput}
              design={design}
              onChange={setBeamInput}
              onViewResults={() => setActivePage('results')}
            />
          )}

          {/* 4. STRUCTURAL ANALYSIS */}
          {activePage === 'analysis' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">
                    {design.geometry.isContinuous ? 'Total Continuous Length' : `Effective Span (${design.geometry.effectiveSpanClause})`}
                  </div>
                  <div className="font-mono-nums text-lg font-bold text-slate-900 mt-1">
                    {design.geometry.effectiveSpanM.toFixed(3)} m
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{design.geometry.effectiveSpanNote}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Total Service Load / Factored Load</div>
                  <div className="font-mono-nums text-lg font-bold text-slate-900 mt-1">
                    {design.loads.totalServiceLoadKn.toFixed(1)} / {design.loads.totalFactoredLoadKn.toFixed(1)} kN
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{design.loads.loadCombinationFormula}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">
                    {design.geometry.isContinuous ? 'Max Support Reaction (Factored)' : 'Left Support Reaction (R_A,u)'}
                  </div>
                  <div className="font-mono-nums text-lg font-bold text-blue-700 mt-1">
                    {design.geometry.isContinuous
                      ? `${Math.max(...(design.reactions.supportReactionsList ?? []).map((r) => r.factoredKn), 0).toFixed(2)} kN`
                      : `${design.reactions.reactionLeftFactoredKn.toFixed(2)} kN`}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-nums mt-1">
                    {design.geometry.isContinuous
                      ? `${design.reactions.supportReactionsList?.length ?? 0} supports (A–${String.fromCharCode(64 + (design.reactions.supportReactionsList?.length ?? 2))})`
                      : `Service: ${design.reactions.reactionLeftServiceKn.toFixed(2)} kN`}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">
                    {design.geometry.isContinuous
                      ? 'Peak Hogging Moment (Redist.)'
                      : beamInput.supportCondition === 'cantilever'
                        ? 'Fixed-End Moment (M_A,u)'
                        : 'Right Support Reaction (R_B,u)'}
                  </div>
                  <div className="font-mono-nums text-lg font-bold text-purple-700 mt-1">
                    {design.geometry.isContinuous
                      ? `${design.diagrams.maxNegativeMomentKnm.toFixed(2)} kN·m`
                      : beamInput.supportCondition === 'cantilever'
                        ? `${design.reactions.fixedMomentLeftFactoredKnm.toFixed(2)} kN·m`
                        : `${design.reactions.reactionRightFactoredKn.toFixed(2)} kN`}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-nums mt-1">
                    {design.geometry.isContinuous
                      ? `Redistribution applied: ${design.diagrams.momentRedistributionAppliedPercent}% (Cl. 37.1.1)`
                      : beamInput.supportCondition === 'cantilever'
                        ? `Service: ${design.reactions.fixedMomentLeftServiceKnm.toFixed(2)} kN·m`
                        : `Service: ${design.reactions.reactionRightServiceKn.toFixed(2)} kN`}
                  </div>
                </div>
              </div>

              {design.geometry.isContinuous && (design.reactions.supportReactionsList?.length ?? 0) > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm text-slate-900">
                      Multi-Span Support Reactions & Moment Redistribution (IS 456:2000 Cl. 37.1.1)
                    </h3>
                    <span className="text-xs font-mono-nums text-purple-700 font-medium">
                      Redistribution: {design.diagrams.momentRedistributionAppliedPercent}% · {design.geometry.spanCount} Spans
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                          <th className="py-2.5 px-4 font-medium">Support</th>
                          <th className="py-2.5 px-4 font-medium text-right">Position x (m)</th>
                          <th className="py-2.5 px-4 font-medium text-right">Service R (kN)</th>
                          <th className="py-2.5 px-4 font-medium text-right">Factored R_u (kN)</th>
                          <th className="py-2.5 px-4 font-medium text-right">Elastic M_u,el (kN·m)</th>
                          <th className="py-2.5 px-4 font-medium text-right">Redistributed M_u (kN·m)</th>
                          <th className="py-2.5 px-4 font-medium text-right">% Shift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {design.reactions.supportReactionsList.map((sr) => {
                          const pctShift =
                            Math.abs(sr.elasticMomentFactoredKnm) > 0.05
                              ? ((sr.redistributedMomentFactoredKnm - sr.elasticMomentFactoredKnm) /
                                  Math.abs(sr.elasticMomentFactoredKnm)) *
                                100
                              : 0;
                          return (
                            <tr key={sr.index} className="hover:bg-slate-50/50">
                              <td className="py-2.5 px-4 font-medium text-slate-900">{sr.label}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right text-slate-600">{sr.xM.toFixed(3)}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right text-slate-700">{sr.serviceKn.toFixed(2)}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right font-semibold text-blue-700">{sr.factoredKn.toFixed(2)}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right text-slate-600">{sr.elasticMomentFactoredKnm.toFixed(2)}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right font-semibold text-purple-700">{sr.redistributedMomentFactoredKnm.toFixed(2)}</td>
                              <td className="py-2.5 px-4 font-mono-nums text-right text-slate-600">
                                {Math.abs(pctShift) > 0.1 ? `${pctShift > 0 ? '+' : ''}${pctShift.toFixed(1)}%` : '0.0%'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <CalculationBreakdown
                title="Load Calculations (Service & Factored Limit State)"
                equations={design.loads.equations}
              />
              <CalculationBreakdown
                title="Support Reactions & Fixed-End Moments"
                equations={design.reactions.equations}
              />
            </div>
          )}

          {/* 5. SHEAR FORCE DIAGRAM */}
          {activePage === 'sfd' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="font-display font-semibold text-base text-slate-900 mb-1">
                  Interactive Shear Force Diagram (SFD)
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Sign convention: upward left reaction induces positive shear (+V). Hover for exact coordinates and critical section markers.
                </p>
                <SfdPlotlyChart design={design} height={460} />
              </div>
              <CalculationBreakdown title="Shear Analysis & Critical Section Summary" equations={design.shear.equations} />
            </div>
          )}

          {/* 6. BENDING MOMENT DIAGRAM */}
          {activePage === 'bmd' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="font-display font-semibold text-base text-slate-900 mb-1">
                  Interactive Bending Moment Diagram (BMD)
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Sign convention: sagging tension at bottom is positive (+M); hogging tension at top is negative (-M).
                </p>
                <BmdPlotlyChart design={design} height={460} />
              </div>
              <CalculationBreakdown
                title={`Governing Flexural Design (${design.flexure.governing.zoneName})`}
                equations={design.flexure.governing.equations}
              />
            </div>
          )}

          {/* 7. DEFLECTION ANALYSIS */}
          {activePage === 'deflection' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Immediate Deflection</div>
                  <div className="font-mono-nums text-lg font-bold text-cyan-700 mt-1">
                    {design.deflection.immediateDeflectionMm.toFixed(2)} mm
                  </div>
                  <div className="text-[11px] text-slate-500">
                    at x = {design.deflection.maxDeflectionLocationM.toFixed(2)} m (Cracked I_eff)
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Shrinkage + Creep Deflection</div>
                  <div className="font-mono-nums text-lg font-bold text-slate-900 mt-1">
                    {(design.deflection.shrinkageDeflectionMm + design.deflection.creepDeflectionMm).toFixed(2)} mm
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Shrink {design.deflection.shrinkageDeflectionMm.toFixed(2)} + Creep {design.deflection.creepDeflectionMm.toFixed(2)} mm
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Total Long-Term Deflection</div>
                  <div
                    className={`font-mono-nums text-lg font-bold mt-1 ${
                      design.deflection.totalLongTermDeflectionMm > design.deflection.permissibleTotalMm
                        ? 'text-red-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {design.deflection.totalLongTermDeflectionMm.toFixed(2)} mm
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Limit L/250 = {design.deflection.permissibleTotalMm.toFixed(2)} mm
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Span / Effective Depth (L/d)</div>
                  <div className="font-mono-nums text-lg font-bold text-slate-900 mt-1">
                    {design.deflection.actualSpanDepthRatio.toFixed(2)} / {design.deflection.allowableSpanDepthRatio.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-500">IS 456 Cl. 23.2.1 modified</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="font-display font-semibold text-base text-slate-900 mb-1">
                  Deflection Curve (Immediate & Long-Term vs IS 456 Permissible Limit)
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Computed using cracked-section effective moment of inertia I_eff (IS 456 Annex C-2.1), shrinkage (C-3), and creep (C-4).
                </p>
                <DeflectionPlotlyChart design={design} height={420} />
              </div>

              <CalculationBreakdown
                title="Cracked-Section & Long-Term Deflection Equations (IS 456:2000 Annex C)"
                equations={design.deflection.equations}
              />
            </div>
          )}

          {/* 8. RCC BEAM DESIGN RESULTS */}
          {activePage === 'results' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">Overall Engineering Verdict</div>
                  <div className="flex items-center gap-3 mt-1">
                    <h2 className="font-display font-bold text-lg text-slate-900">
                      {beamInput.beamLabel} · {design.geometry.beamWidthMm} × {design.geometry.overallDepthMm} mm
                    </h2>
                    <StatusIndicator status={design.status} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => generateBeamPdfReport(design)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download Full PDF Report</span>
                </button>
              </div>

              <KpiGrid design={design} />

              {design.autoSizingLog.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <h3 className="font-display font-semibold text-xs text-slate-800 mb-2">
                    Section Sizing Convergence Log
                  </h3>
                  <ul className="text-xs font-mono-nums text-slate-600 space-y-1">
                    {design.autoSizingLog.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {design.flexure.sagging && (
                <CalculationBreakdown
                  title={`Flexural Design — Positive (Sagging) Zone · M_u = ${design.flexure.sagging.designMomentKnm.toFixed(2)} kN·m`}
                  equations={design.flexure.sagging.equations}
                />
              )}

              {design.flexure.hogging && (
                <CalculationBreakdown
                  title={`Flexural Design — Negative (Hogging) Zone · M_u = ${design.flexure.hogging.designMomentKnm.toFixed(2)} kN·m`}
                  equations={design.flexure.hogging.equations}
                />
              )}

              <CalculationBreakdown title="Shear Design (IS 456:2000 Cl. 40)" equations={design.shear.equations} />

              {/* Full Safety Checks Matrix */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    Mandatory Safety & Code Compliance Audit
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                        <th className="py-2.5 px-4 font-medium">Check</th>
                        <th className="py-2.5 px-4 font-medium">Code Clause</th>
                        <th className="py-2.5 px-4 font-medium">Actual</th>
                        <th className="py-2.5 px-4 font-medium">Permissible Limit</th>
                        <th className="py-2.5 px-4 font-medium">Result</th>
                        <th className="py-2.5 px-4 font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {design.safetyChecks.map((chk) => (
                        <tr key={chk.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{chk.title}</td>
                          <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{chk.codeClause}</td>
                          <td className="py-2.5 px-4 font-mono-nums text-slate-800 whitespace-nowrap">{chk.actualValue}</td>
                          <td className="py-2.5 px-4 font-mono-nums text-slate-600 whitespace-nowrap">{chk.limitValue}</td>
                          <td className="py-2.5 px-4">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              {renderCheckIcon(chk.status)}
                              <span>{chk.status}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{chk.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Assumptions, Flags & Disclaimer */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-900 mb-2">
                    Engineering Assumptions & Code References
                  </h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-1">
                    {design.assumptionsAndNotices.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                {design.assumptionsAndNotices.reviewFlags.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200">
                    <div className="font-semibold text-amber-900 mb-1">Engineering Review Flags</div>
                    <ul className="list-disc list-inside text-amber-800 space-y-0.5">
                      {design.assumptionsAndNotices.reviewFlags.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 text-slate-500">
                  <strong>Engineering Notice:</strong> {design.assumptionsAndNotices.disclaimer}
                </div>
              </div>
            </div>
          )}

          {/* 9. REINFORCEMENT DETAILING */}
          {activePage === 'detailing' && (
            <div className="space-y-6">
              <ReinforcementSvgDrawings design={design} showExportButtons />

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="font-display font-semibold text-sm text-slate-900 mb-1">
                    Interactive Plotly Reinforcement Layout
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Hover over bars, stirrups, and point loads for exact coordinates and areas.
                  </p>
                  <ReinforcementLayoutPlotly design={design} />
                </div>

                <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="font-display font-semibold text-sm text-slate-900 mb-1">
                    Interactive Cross-Sectional Coordinates
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Equal-aspect section showing bar placement and clear spacing.
                  </p>
                  <CrossSectionPlotly design={design} />
                </div>
              </div>

              {/* Detailing Schedule Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    Reinforcement Schedule & Spacing Verification
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/40">
                        <th className="py-2.5 px-4 font-medium">Zone / Layer</th>
                        <th className="py-2.5 px-4 font-medium">Role</th>
                        <th className="py-2.5 px-4 font-medium">Bar Arrangement</th>
                        <th className="py-2.5 px-4 font-medium text-right">Area Provided</th>
                        <th className="py-2.5 px-4 font-medium text-right">Clear Spacing</th>
                        <th className="py-2.5 px-4 font-medium">Min Spacing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-purple-700">Top Reinforcement</td>
                        <td className="py-2.5 px-4 text-slate-700">{design.detailing.topSteelRole}</td>
                        <td className="py-2.5 px-4 font-mono-nums font-medium">{design.detailing.topBarLayout.label}</td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.detailing.topBarLayout.areaProvidedMm2.toFixed(1)} mm²
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.detailing.topBarLayout.clearSpacingMm.toFixed(1)} mm
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums">
                          {design.detailing.topBarLayout.minRequiredSpacingMm} mm ({design.detailing.topBarLayout.spacingOk ? 'OK' : 'Tight'})
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-blue-700">Bottom Reinforcement</td>
                        <td className="py-2.5 px-4 text-slate-700">{design.detailing.bottomSteelRole}</td>
                        <td className="py-2.5 px-4 font-mono-nums font-medium">{design.detailing.bottomBarLayout.label}</td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.detailing.bottomBarLayout.areaProvidedMm2.toFixed(1)} mm²
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.detailing.bottomBarLayout.clearSpacingMm.toFixed(1)} mm
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums">
                          {design.detailing.bottomBarLayout.minRequiredSpacingMm} mm ({design.detailing.bottomBarLayout.spacingOk ? 'OK' : 'Tight'})
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-cyan-700">Transverse Shear</td>
                        <td className="py-2.5 px-4 text-slate-700">Closed Vertical Stirrups</td>
                        <td className="py-2.5 px-4 font-mono-nums font-medium">{design.shear.stirrupLabel}</td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.shear.stirrupLegs} legs · Ø{design.shear.stirrupDiaMm} mm
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums text-right">
                          {design.shear.providedSpacingMm} mm c/c
                        </td>
                        <td className="py-2.5 px-4 font-mono-nums">
                          Max {design.shear.codeMaxSpacingMm.toFixed(0)} mm (Cl. 26.5.1.5)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <CalculationBreakdown
                title="Development Length & Bond Anchorage (IS 456:2000 Cl. 26.2)"
                equations={design.detailing.equations}
              />
            </div>
          )}

          {/* 10. DESIGN HISTORY */}
          {activePage === 'history' && (
            <DesignHistoryView
              designs={savedDesigns}
              isLoading={historyLoading}
              onSaveCurrent={handleSaveDesign}
              onLoadDesign={handleLoadSaved}
              onRecalculate={handleRecalculateSaved}
              onDelete={handleDeleteSaved}
              isSaving={isSaving}
            />
          )}

          {/* 11. DOWNLOAD PDF REPORT */}
          {activePage === 'pdf-report' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="font-display font-bold text-lg text-slate-900">
                      Engineering Design Report — {beamInput.beamLabel}
                    </h2>
                    <StatusIndicator status={design.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    4-page IS 456:2000 Limit State calculation sheet including project metadata, load & reaction equations, SFD, BMD, Deflection curves, cross-section drawing, and compliance checklist.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => generateBeamPdfReport(design)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download PDF Report</span>
                </button>
              </div>

              {/* Preview of Report Contents */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-200 pb-5 text-xs">
                  <div>
                    <div className="text-slate-500">Project & Beam</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {beamInput.projectName} · {beamInput.beamLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Dimensions & Materials</div>
                    <div className="font-mono-nums font-semibold text-slate-900 mt-0.5">
                      {design.geometry.beamWidthMm} × {design.geometry.overallDepthMm} mm · {beamInput.concreteGrade} / {beamInput.steelGrade}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Reinforcement Summary</div>
                    <div className="font-mono-nums font-semibold text-slate-900 mt-0.5">
                      Bot: {design.detailing.bottomBarLayout.label} · Top: {design.detailing.topBarLayout.label}
                    </div>
                  </div>
                </div>

                <ReinforcementSvgDrawings design={design} showExportButtons={false} />

                <CalculationBreakdown title="Included Flexural Equations" equations={design.flexure.governing.equations} />
                <CalculationBreakdown title="Included Shear Equations" equations={design.shear.equations} />
                <CalculationBreakdown title="Included Deflection Equations" equations={design.deflection.equations} />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import {
  BeamDesignOutput,
  BeamInput,
  ConcreteGrade,
  ContinuousSpanInput,
  PointLoad,
  ReinforcementPreference,
  SteelGrade,
  SupportCondition,
} from '../engine/types';

interface BeamInputFormProps {
  input: BeamInput;
  design: BeamDesignOutput;
  onChange: (next: BeamInput) => void;
  onViewResults: () => void;
}

export function BeamInputForm({ input, design, onChange, onViewResults }: BeamInputFormProps) {
  const update = <K extends keyof BeamInput>(key: K, val: BeamInput[K]) => {
    onChange({ ...input, [key]: val });
  };

  const selectSupportCondition = (cond: SupportCondition) => {
    if (cond === 'continuous' && (!input.continuousSpans || input.continuousSpans.length < 2)) {
      const baseSpan = Math.max(3, Math.min(8, input.clearSpanM || 5));
      onChange({
        ...input,
        supportCondition: 'continuous',
        continuousSpans: [
          {
            id: 'sp-1',
            clearSpanM: baseSpan,
            liveLoadKnM: input.liveLoadKnM,
            additionalDeadLoadKnM: input.additionalDeadLoadKnM,
          },
          {
            id: 'sp-2',
            clearSpanM: baseSpan,
            liveLoadKnM: input.liveLoadKnM,
            additionalDeadLoadKnM: input.additionalDeadLoadKnM,
          },
        ],
        intermediateSupportWidthMm: input.intermediateSupportWidthMm ?? 300,
        momentRedistributionPercent: input.momentRedistributionPercent ?? 15,
      });
    } else {
      update('supportCondition', cond);
    }
  };

  const continuousSpans = input.continuousSpans ?? [];

  const addSpan = () => {
    if (continuousSpans.length >= 6) return;
    const last = continuousSpans[continuousSpans.length - 1];
    const nextSpan: ContinuousSpanInput = {
      id: `sp-${Date.now()}`,
      clearSpanM: last?.clearSpanM ?? 5,
      liveLoadKnM: last?.liveLoadKnM ?? input.liveLoadKnM,
      additionalDeadLoadKnM: last?.additionalDeadLoadKnM ?? input.additionalDeadLoadKnM,
    };
    update('continuousSpans', [...continuousSpans, nextSpan]);
  };

  const updateSpan = (id: string, patch: Partial<ContinuousSpanInput>) => {
    update(
      'continuousSpans',
      continuousSpans.map((sp) => (sp.id === id ? { ...sp, ...patch } : sp))
    );
  };

  const removeSpan = (id: string) => {
    if (continuousSpans.length <= 2) return;
    update(
      'continuousSpans',
      continuousSpans.filter((sp) => sp.id !== id)
    );
  };

  const addPointLoad = () => {
    const targetSpan = design.geometry.totalEffectiveLengthM || input.clearSpanM;
    const newLoad: PointLoad = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      magnitudeKn: 25,
      positionM: Number((targetSpan / 2).toFixed(2)),
      loadType: 'live',
    };
    update('pointLoads', [...input.pointLoads, newLoad]);
  };

  const updatePointLoad = (id: string, patch: Partial<PointLoad>) => {
    update(
      'pointLoads',
      input.pointLoads.map((pl) => (pl.id === id ? { ...pl, ...patch } : pl))
    );
  };

  const removePointLoad = (id: string) => {
    update(
      'pointLoads',
      input.pointLoads.filter((pl) => pl.id !== id)
    );
  };

  const concreteGrades: ConcreteGrade[] = ['M20', 'M25', 'M30', 'M35', 'M40'];
  const steelGrades: SteelGrade[] = ['Fe415', 'Fe500'];
  const supports: { id: SupportCondition; label: string; desc: string }[] = [
    { id: 'simply_supported', label: 'Simply Supported', desc: 'Pinned / roller ends (sagging flexure)' },
    { id: 'cantilever', label: 'Cantilever', desc: 'Fixed left end, free tip (hogging tension top)' },
    { id: 'fixed_ended', label: 'Fixed-Ended', desc: 'Rigid rotational restraint at both supports' },
    { id: 'continuous', label: 'Continuous Multi-Span', desc: '2–6 spans with interior supports & redistribution' },
  ];

  return (
    <div className="space-y-6">
      {/* Validation Alert if invalid inputs */}
      {design.validationErrors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-red-900">Input Validation Required</div>
            <ul className="mt-1 text-xs text-red-700 list-disc list-inside space-y-0.5">
              {design.validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Form Sections */}
        <div className="xl:col-span-8 space-y-5">
          {/* Project Metadata */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-semibold text-sm text-slate-900 mb-4">
              Project & Beam Identification
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Project Name</label>
                <input
                  type="text"
                  value={input.projectName}
                  onChange={(e) => update('projectName', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g. Commercial Tower Block A"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Beam Label</label>
                <input
                  type="text"
                  value={input.beamLabel}
                  onChange={(e) => update('beamLabel', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g. FB-104"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Structural Engineer</label>
                <input
                  type="text"
                  value={input.engineerName}
                  onChange={(e) => update('engineerName', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Optional"
                />
              </div>
            </div>
          </section>

          {/* Support Conditions & Geometry */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-semibold text-sm text-slate-900 mb-4">
              Support Condition & Beam Geometry
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              {supports.map((sup) => {
                const active = input.supportCondition === sup.id;
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => selectSupportCondition(sup.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-50 border-blue-500 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{sup.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{sup.desc}</div>
                  </button>
                );
              })}
            </div>

            {input.supportCondition === 'continuous' && (
              <div className="mb-5 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Continuous Spans & Per-Span Loading ({continuousSpans.length} Spans)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Define unequal span lengths and per-span UDLs (supports 2 to 6 continuous spans).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addSpan}
                    disabled={continuousSpans.length >= 6}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Span</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {continuousSpans.map((sp, idx) => (
                    <div
                      key={sp.id}
                      className="grid grid-cols-12 gap-2.5 items-end bg-white border border-slate-200 rounded-lg p-3"
                    >
                      <div className="col-span-12 sm:col-span-2">
                        <div className="text-xs font-semibold text-slate-800">Span {idx + 1}</div>
                        <div className="text-[11px] text-slate-500">
                          {String.fromCharCode(65 + idx)}–{String.fromCharCode(66 + idx)}
                        </div>
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Clear Span (m)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.5"
                          max="25"
                          value={sp.clearSpanM}
                          onChange={(e) =>
                            updateSpan(sp.id, { clearSpanM: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Live Load (kN/m)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="500"
                          value={sp.liveLoadKnM}
                          onChange={(e) =>
                            updateSpan(sp.id, { liveLoadKnM: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Add. Dead (kN/m)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="500"
                          value={sp.additionalDeadLoadKnM}
                          onChange={(e) =>
                            updateSpan(sp.id, { additionalDeadLoadKnM: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="col-span-12 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeSpan(sp.id)}
                          disabled={continuousSpans.length <= 2}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md disabled:opacity-30"
                          aria-label={`Remove span ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Exterior End Restraints & Moment Redistribution */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Intermediate Support Width (mm)
                    </label>
                    <input
                      type="number"
                      step="10"
                      min="100"
                      max="1500"
                      value={input.intermediateSupportWidthMm ?? 300}
                      onChange={(e) =>
                        update('intermediateSupportWidthMm', parseFloat(e.target.value) || 0)
                      }
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Exterior End Restraints
                    </label>
                    <div className="flex items-center gap-3 pt-1.5 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(input.leftEndFixed)}
                          onChange={(e) => update('leftEndFixed', e.target.checked)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span>Left Fixed</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(input.rightEndFixed)}
                          onChange={(e) => update('rightEndFixed', e.target.checked)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span>Right Fixed</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Moment Redistribution (0–30%, Cl. 37.1.1)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="30"
                        step="5"
                        value={input.momentRedistributionPercent ?? 0}
                        onChange={(e) =>
                          update('momentRedistributionPercent', parseFloat(e.target.value))
                        }
                        className="flex-1 accent-purple-600"
                      />
                      <span className="font-mono-nums text-xs font-semibold text-purple-700 w-10 text-right">
                        {input.momentRedistributionPercent ?? 0}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {input.supportCondition !== 'continuous' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Clear Span (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    max="30"
                    value={input.clearSpanM}
                    onChange={(e) => update('clearSpanM', parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  {input.supportCondition === 'cantilever' ? 'Fixed Support Width (mm)' : 'Left Support Width (mm)'}
                </label>
                <input
                  type="number"
                  step="10"
                  min="100"
                  max="1500"
                  value={input.supportWidthLeftMm}
                  onChange={(e) => update('supportWidthLeftMm', parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {input.supportCondition !== 'cantilever' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Right Support Width (mm)
                  </label>
                  <input
                    type="number"
                    step="10"
                    min="100"
                    max="1500"
                    value={input.supportWidthRightMm}
                    onChange={(e) => update('supportWidthRightMm', parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Clear Cover (mm)
                </label>
                <input
                  type="number"
                  step="5"
                  min="15"
                  max="75"
                  value={input.clearCoverMm}
                  onChange={(e) => update('clearCoverMm', parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Max Aggregate Size (mm)
                </label>
                <select
                  value={input.aggregateSizeMm}
                  onChange={(e) => update('aggregateSizeMm', parseFloat(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={10}>10 mm</option>
                  <option value={12.5}>12.5 mm</option>
                  <option value={20}>20 mm (Standard)</option>
                  <option value={25}>25 mm</option>
                </select>
              </div>
            </div>

            {/* Sizing mode toggle */}
            <div className="mt-5 pt-5 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Section Sizing Method</div>
                  <div className="text-[11px] text-slate-500">
                    Automatic sizing iterates b and D to satisfy flexure, shear, deflection, and spacing.
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => update('sizingMode', 'auto')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      input.sizingMode === 'auto'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Automatic Sizing
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...input,
                        sizingMode: 'manual',
                        beamWidthMm: design.geometry.beamWidthMm,
                        overallDepthMm: design.geometry.overallDepthMm,
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      input.sizingMode === 'manual'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    User-Defined Sizing
                  </button>
                </div>
              </div>

              {input.sizingMode === 'manual' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Beam Width b (mm)
                    </label>
                    <input
                      type="number"
                      step="25"
                      min="150"
                      max="1500"
                      value={input.beamWidthMm}
                      onChange={(e) => update('beamWidthMm', parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Overall Depth D (mm)
                    </label>
                    <input
                      type="number"
                      step="25"
                      min="200"
                      max="2500"
                      value={input.overallDepthMm}
                      onChange={(e) => update('overallDepthMm', parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 font-mono-nums">
                  Auto-selected section: <span className="font-semibold text-slate-900">{design.geometry.beamWidthMm} mm × {design.geometry.overallDepthMm} mm</span> (Effective depth d = {design.geometry.effectiveDepthMm} mm)
                </div>
              )}
            </div>
          </section>

          {/* Loading Details */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-semibold text-sm text-slate-900 mb-4">
              Loading Details (UDL & Point Loads)
            </h2>

            {input.supportCondition !== 'continuous' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Live Load UDL (kN/m)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="500"
                    value={input.liveLoadKnM}
                    onChange={(e) => update('liveLoadKnM', parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Additional Dead Load UDL (kN/m)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="500"
                    value={input.additionalDeadLoadKnM}
                    onChange={(e) => update('additionalDeadLoadKnM', parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Self-Weight (Auto, kN/m)
                  </label>
                  <div className="px-3 py-2 text-sm font-mono-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                    {design.loads.selfWeightKnM.toFixed(3)} kN/m
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-4 px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>UDLs are configured per span above. Self-weight (auto):</span>
                <span className="font-mono-nums font-semibold text-slate-900">
                  {design.loads.selfWeightKnM.toFixed(3)} kN/m across {design.geometry.spanCount} spans
                </span>
              </div>
            )}

            {/* Multiple Point Loads */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Concentrated Point Loads</div>
                  <div className="text-[11px] text-slate-500">
                    Add one or multiple point loads along the beam span (0 to {design.geometry.effectiveSpanM.toFixed(2)} m).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={addPointLoad}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Point Load</span>
                </button>
              </div>

              {input.pointLoads.length === 0 ? (
                <div className="text-xs text-slate-500 py-3 px-4 bg-slate-50 border border-dashed border-slate-300 rounded-lg">
                  No point loads applied. Only uniformly distributed loads (UDL + self-weight) are active.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {input.pointLoads.map((pl, idx) => (
                    <div
                      key={pl.id}
                      className="grid grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-lg p-3"
                    >
                      <div className="col-span-12 sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Load #{idx + 1} Type
                        </label>
                        <select
                          value={pl.loadType}
                          onChange={(e) =>
                            updatePointLoad(pl.id, { loadType: e.target.value as 'dead' | 'live' })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="live">Live Load (LL)</option>
                          <option value="dead">Dead Load (DL)</option>
                        </select>
                      </div>
                      <div className="col-span-5 sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Magnitude (kN)
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="2000"
                          value={pl.magnitudeKn}
                          onChange={(e) =>
                            updatePointLoad(pl.id, { magnitudeKn: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-slate-300 rounded-md bg-white"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Position x (m)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max={design.geometry.effectiveSpanM}
                          value={pl.positionM}
                          onChange={(e) =>
                            updatePointLoad(pl.id, { positionM: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-slate-300 rounded-md bg-white"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removePointLoad(pl.id)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                          aria-label={`Remove point load ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Material Properties & Design Preferences */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-semibold text-sm text-slate-900 mb-4">
              Material Properties & Design Preferences
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Concrete Grade</label>
                <select
                  value={input.concreteGrade}
                  onChange={(e) => update('concreteGrade', e.target.value as ConcreteGrade)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg bg-white"
                >
                  {concreteGrades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Steel Grade</label>
                <select
                  value={input.steelGrade}
                  onChange={(e) => update('steelGrade', e.target.value as SteelGrade)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg bg-white"
                >
                  {steelGrades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Reinforcement Type</label>
                <select
                  value={input.reinforcementPreference}
                  onChange={(e) =>
                    update('reinforcementPreference', e.target.value as ReinforcementPreference)
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="auto">Auto (Singly / Doubly)</option>
                  <option value="singly">Singly Reinforced Only</option>
                  <option value="doubly">Doubly Reinforced</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Stirrup Diameter</label>
                <select
                  value={input.stirrupDiaPreference}
                  onChange={(e) => {
                    const v = e.target.value;
                    update('stirrupDiaPreference', v === 'auto' ? 'auto' : (Number(v) as 8 | 10 | 12));
                  }}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-slate-300 rounded-lg bg-white"
                >
                  <option value="auto">Auto (8 / 10 / 12 mm)</option>
                  <option value={8}>Ø8 mm</option>
                  <option value={10}>Ø10 mm</option>
                  <option value={12}>Ø12 mm</option>
                </select>
              </div>
            </div>
          </section>
        </div>

        {/* Right 4 cols: Live Instant Design Preview */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 xl:sticky xl:top-20 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900">Live Calculation Summary</h3>
              <p className="text-[11px] text-slate-500">Updates automatically on every input edit</p>
            </div>
            <span className="text-xs font-mono-nums font-semibold text-blue-700">{design.status}</span>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Section (b × D)</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {design.geometry.beamWidthMm} × {design.geometry.overallDepthMm} mm
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Effective Span (L_eff)</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {design.geometry.effectiveSpanM.toFixed(3)} m
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Factored UDL (w_u)</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {design.loads.factoredUdlKnM.toFixed(2)} kN/m
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Max Factored Moment</dt>
              <dd className="font-mono-nums font-semibold text-purple-700">
                {design.flexure.governing.designMomentKnm.toFixed(2)} kN·m
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Max Factored Shear</dt>
              <dd className="font-mono-nums font-semibold text-blue-700">
                {design.shear.maxShearFactoredKn.toFixed(2)} kN
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Long-Term Deflection</dt>
              <dd className="font-mono-nums font-semibold text-cyan-700">
                {design.deflection.totalLongTermDeflectionMm.toFixed(2)} / {design.deflection.permissibleTotalMm.toFixed(2)} mm
              </dd>
            </div>
            <div className="pt-2 border-t border-slate-100 flex justify-between">
              <dt className="text-slate-500">Bottom Steel</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {design.detailing.bottomBarLayout.label}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Top Steel</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {design.detailing.topBarLayout.label}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Stirrups</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">{design.shear.stirrupLabel}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={onViewResults}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Inspect Full Design Results
          </button>
        </aside>
      </div>
    </div>
  );
}

import { Edit3, FileDown, FolderOpen, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SavedBeamDesign } from '../engine/types';
import { generateBeamPdfReport } from '../utils/pdfReport';
import { StatusIndicator } from './StatusBadge';

interface DesignHistoryViewProps {
  designs: SavedBeamDesign[];
  isLoading: boolean;
  onSaveCurrent: () => void;
  onLoadDesign: (saved: SavedBeamDesign) => void;
  onRecalculate: (id: string) => void;
  onDelete: (id: string) => void;
  isSaving: boolean;
}

export function DesignHistoryView({
  designs,
  isLoading,
  onSaveCurrent,
  onLoadDesign,
  onRecalculate,
  onDelete,
  isSaving,
}: DesignHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return designs;
    return designs.filter(
      (d) =>
        d.projectName.toLowerCase().includes(q) ||
        d.beamLabel.toLowerCase().includes(q) ||
        d.input.concreteGrade.toLowerCase().includes(q) ||
        d.input.supportCondition.toLowerCase().includes(q)
    );
  }, [designs, search]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const comparedDesigns = useMemo(
    () => designs.filter((d) => compareIds.includes(d.id)),
    [designs, compareIds]
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter saved designs by project, beam ID, grade..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2.5">
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Clear Compare ({compareIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={onSaveCurrent}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save Current Beam to SQLite'}</span>
          </button>
        </div>
      </div>

      {/* Saved Designs Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Saved RCC Beam Designs ({filtered.length})
            </h2>
            <p className="text-xs text-slate-500">
              Select 2–4 rows to compare structural designs side-by-side.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
            <div className="text-sm font-semibold text-slate-800">No saved beam designs yet</div>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Configure your beam parameters and click "Save Current Beam to SQLite" to store calculations, compare alternatives, and reopen PDF reports.
            </p>
            <button
              type="button"
              onClick={onSaveCurrent}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Active Beam Design</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-3 font-medium">Compare</th>
                  <th className="py-2.5 px-3 font-medium">Project / Beam</th>
                  <th className="py-2.5 px-3 font-medium">Support & Span</th>
                  <th className="py-2.5 px-3 font-medium">Section (b×D)</th>
                  <th className="py-2.5 px-3 font-medium">Grade</th>
                  <th className="py-2.5 px-3 font-medium text-right">M_u (kN·m)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deflection</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const selected = compareIds.includes(item.id);
                  return (
                    <tr key={item.id} className={selected ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleCompare(item.id)}
                          aria-label={`Compare ${item.beamLabel}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{item.beamLabel}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.projectName} · {new Date(item.updatedAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        <div>{item.input.supportCondition.replace('_', ' ')}</div>
                        <div className="text-[11px] font-mono-nums text-slate-500">
                          L_eff = {item.output.geometry.effectiveSpanM.toFixed(2)} m
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-nums text-slate-800 whitespace-nowrap">
                        {item.output.geometry.beamWidthMm} × {item.output.geometry.overallDepthMm} mm
                      </td>
                      <td className="py-2.5 px-3 font-mono-nums text-slate-700 whitespace-nowrap">
                        {item.input.concreteGrade} / {item.input.steelGrade}
                      </td>
                      <td className="py-2.5 px-3 font-mono-nums text-right text-slate-900 font-medium">
                        {item.output.flexure.governing.designMomentKnm.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-nums text-right text-slate-700">
                        {item.output.deflection.totalLongTermDeflectionMm.toFixed(2)} mm
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusIndicator status={item.status} compact />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onLoadDesign(item)}
                            title="Load & Edit in Designer"
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRecalculate(item.id)}
                            title="Recalculate on Server"
                            className="p-1.5 text-slate-600 hover:text-cyan-700 hover:bg-cyan-50 rounded-md"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => generateBeamPdfReport(item.output)}
                            title="Download PDF Report"
                            className="p-1.5 text-slate-600 hover:text-purple-700 hover:bg-purple-50 rounded-md"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(item.id)}
                            title="Delete Design"
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {comparedDesigns.length >= 2 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Multi-Beam Design Comparison Matrix ({comparedDesigns.length} Designs)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Metric</th>
                  {comparedDesigns.map((d) => (
                    <th key={d.id} className="py-2.5 px-4 font-semibold text-slate-900">
                      {d.beamLabel} ({d.projectName})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-nums">
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Design Status</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4 font-sans">
                      <StatusIndicator status={d.status} compact />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Support & Span</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.input.supportCondition.replace('_', ' ')} · {d.output.geometry.effectiveSpanM.toFixed(2)} m
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Section (b × D)</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.output.geometry.beamWidthMm} × {d.output.geometry.overallDepthMm} mm
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Materials</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.input.concreteGrade} / {d.input.steelGrade}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Factored Design Moment</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.output.flexure.governing.designMomentKnm.toFixed(2)} kN·m
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Provided Tensile Steel</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.output.flexure.governing.astProvidedMm2.toFixed(0)} mm² ({d.output.flexure.governing.mainBars.label})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Stirrups</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.output.shear.stirrupLabel}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-sans font-medium text-slate-600">Total Long-Term Deflection</td>
                  {comparedDesigns.map((d) => (
                    <td key={d.id} className="py-2 px-4">
                      {d.output.deflection.totalLongTermDeflectionMm.toFixed(2)} / {d.output.deflection.permissibleTotalMm.toFixed(2)} mm
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

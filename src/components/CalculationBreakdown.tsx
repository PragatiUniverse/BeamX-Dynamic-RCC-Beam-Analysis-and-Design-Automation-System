import { EquationStep } from '../engine/types';

export function CalculationBreakdown({
  title,
  equations,
}: {
  title: string;
  equations: EquationStep[];
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/60">
        <h3 className="font-display font-semibold text-sm text-slate-900">{title}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 bg-slate-50/40">
              <th className="py-2.5 px-4 font-medium">Calculation Step</th>
              <th className="py-2.5 px-4 font-medium">Equation</th>
              <th className="py-2.5 px-4 font-medium">Substitution</th>
              <th className="py-2.5 px-4 font-medium text-right">Result</th>
              <th className="py-2.5 px-4 font-medium">Code Ref</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {equations.map((eq, idx) => (
              <tr key={idx} className="hover:bg-slate-50/60">
                <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">{eq.label}</td>
                <td className="py-2.5 px-4 font-mono-nums text-slate-700">{eq.formula}</td>
                <td className="py-2.5 px-4 font-mono-nums text-slate-600">{eq.substitution}</td>
                <td className="py-2.5 px-4 font-mono-nums font-semibold text-blue-700 text-right whitespace-nowrap">
                  {eq.result} {eq.unit}
                </td>
                <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{eq.clause || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

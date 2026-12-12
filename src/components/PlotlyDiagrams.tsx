import Plotly from 'plotly.js-dist-min';
import { useEffect, useRef, useState } from 'react';
import { BeamDesignOutput } from '../engine/types';

function usePlotlyChart(
  data: Record<string, unknown>[],
  layout: Record<string, unknown>,
  deps: unknown[]
) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    Plotly.react(el, data, layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
    });

    return () => {
      if (el) {
        Plotly.purge(el);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return containerRef;
}

function buildInteriorSupportShapes(supportPositionsM?: number[]): Record<string, unknown>[] {
  if (!supportPositionsM || supportPositionsM.length <= 2) return [];
  return supportPositionsM.slice(1, -1).map((xPos) => ({
    type: 'line',
    x0: xPos,
    x1: xPos,
    y0: 0,
    y1: 1,
    xref: 'x',
    yref: 'paper',
    line: { color: '#94A3B8', width: 1.2, dash: 'dashdot' },
  }));
}

export function SfdPlotlyChart({ design, height = 380 }: { design: BeamDesignOutput; height?: number }) {
  const [showService, setShowService] = useState(true);
  const { diagrams, shear, geometry } = design;
  const redistPct = diagrams.momentRedistributionAppliedPercent ?? 0;

  const traces: Record<string, unknown>[] = [
    {
      x: diagrams.xM,
      y: diagrams.shearFactoredKn,
      type: 'scatter',
      mode: 'lines',
      name: redistPct > 0 ? `Design Shear V_u (${redistPct}% Redist.)` : 'Factored Shear V_u (kN)',
      line: { color: '#2563EB', width: 2.5 },
      fill: 'tozeroy',
      fillcolor: 'rgba(37, 99, 235, 0.12)',
      hovertemplate: 'x = %{x:.3f} m<br>V_u = %{y:.2f} kN<extra></extra>',
    },
  ];

  if (diagrams.shearElasticFactoredKn && diagrams.shearElasticFactoredKn.length === diagrams.xM.length) {
    traces.push({
      x: diagrams.xM,
      y: diagrams.shearElasticFactoredKn,
      type: 'scatter',
      mode: 'lines',
      name: 'Elastic Shear (0% Redist.)',
      line: { color: '#94A3B8', width: 1.6, dash: 'dash' },
      hovertemplate: 'x = %{x:.3f} m<br>V_u,el = %{y:.2f} kN<extra></extra>',
    });
  }

  if (showService) {
    traces.push({
      x: diagrams.xM,
      y: diagrams.shearServiceKn,
      type: 'scatter',
      mode: 'lines',
      name: 'Service Shear V_ser (kN)',
      line: { color: '#0891B2', width: 1.8, dash: 'dot' },
      hovertemplate: 'x = %{x:.3f} m<br>V_ser = %{y:.2f} kN<extra></extra>',
    });
  }

  // Critical markers
  traces.push({
    x: diagrams.criticalShearPoints.map((p) => p.xM),
    y: diagrams.criticalShearPoints.map((p) => p.value),
    type: 'scatter',
    mode: 'markers+text',
    name: 'Critical Sections',
    text: diagrams.criticalShearPoints.map((p) => p.label),
    textposition: diagrams.criticalShearPoints.map((p) => (p.value >= 0 ? 'top center' : 'bottom center')),
    textfont: { size: 11, color: '#0F172A', family: 'JetBrains Mono, monospace' },
    marker: { size: 8, color: '#7C3AED', line: { color: '#FFFFFF', width: 1.5 } },
    hovertemplate: '%{text}<br>x = %{x:.3f} m<extra></extra>',
  });

  const layout: Record<string, unknown> = {
    height,
    margin: { t: 28, r: 24, b: 48, l: 64 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'DM Sans, sans-serif', color: '#334155', size: 12 },
    shapes: buildInteriorSupportShapes(geometry.supportPositionsM),
    xaxis: {
      title: { text: 'Distance along Beam x (m)', font: { size: 12 } },
      range: [0, geometry.effectiveSpanM],
      gridcolor: '#E2E8F0',
      zeroline: true,
      zerolinecolor: '#94A3B8',
    },
    yaxis: {
      title: { text: 'Shear Force V (kN)', font: { size: 12 } },
      gridcolor: '#E2E8F0',
      zeroline: true,
      zerolinecolor: '#0F172A',
      zerolinewidth: 1.5,
    },
    legend: { orientation: 'h', y: 1.08, x: 0 },
    hovermode: 'x unified',
  };

  const ref = usePlotlyChart(traces, layout, [design, showService, height]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-xs text-slate-600 font-mono-nums">
          Max +V = {diagrams.maxPositiveShearKn.toFixed(2)} kN · Max -V = {diagrams.maxNegativeShearKn.toFixed(2)} kN · V_u,crit = {shear.criticalShearFactoredKn.toFixed(2)} kN
        </div>
        <button
          type="button"
          onClick={() => setShowService((s) => !s)}
          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
            showService
              ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {showService ? 'Hide Service Shear' : 'Show Service Shear'}
        </button>
      </div>
      <div ref={ref} className="w-full" />
    </div>
  );
}

export function BmdPlotlyChart({ design, height = 380 }: { design: BeamDesignOutput; height?: number }) {
  const [showCapacity, setShowCapacity] = useState(true);
  const { diagrams, flexure, geometry } = design;
  const redistPct = diagrams.momentRedistributionAppliedPercent ?? 0;

  const traces: Record<string, unknown>[] = [
    {
      x: diagrams.xM,
      y: diagrams.momentFactoredKnm,
      type: 'scatter',
      mode: 'lines',
      name: redistPct > 0 ? `Design Moment M_u (${redistPct}% Redist.)` : 'Factored Moment M_u (kN·m)',
      line: { color: '#7C3AED', width: 2.5 },
      fill: 'tozeroy',
      fillcolor: 'rgba(124, 58, 237, 0.12)',
      hovertemplate: 'x = %{x:.3f} m<br>M_u = %{y:.2f} kN·m<extra></extra>',
    },
  ];

  if (diagrams.momentElasticFactoredKnm && diagrams.momentElasticFactoredKnm.length === diagrams.xM.length) {
    traces.push({
      x: diagrams.xM,
      y: diagrams.momentElasticFactoredKnm,
      type: 'scatter',
      mode: 'lines',
      name: 'Elastic Moment (0% Redist.)',
      line: { color: '#64748B', width: 1.8, dash: 'dash' },
      hovertemplate: 'x = %{x:.3f} m<br>M_u,el = %{y:.2f} kN·m<extra></extra>',
    });
  }

  traces.push({
    x: diagrams.xM,
    y: diagrams.momentServiceKnm,
    type: 'scatter',
    mode: 'lines',
    name: 'Service Moment M_ser (kN·m)',
    line: { color: '#0891B2', width: 1.8, dash: 'dot' },
    hovertemplate: 'x = %{x:.3f} m<br>M_ser = %{y:.2f} kN·m<extra></extra>',
  });

  if (showCapacity) {
    const cap = flexure.governing.momentCapacityKnm;
    const signCap =
      Math.abs(diagrams.maxNegativeMomentKnm) > Math.abs(diagrams.maxPositiveMomentKnm) ? -cap : cap;
    traces.push({
      x: [0, geometry.effectiveSpanM],
      y: [signCap, signCap],
      type: 'scatter',
      mode: 'lines',
      name: `Design Capacity M_u,cap (${cap.toFixed(1)} kN·m)`,
      line: { color: '#16A34A', width: 1.5, dash: 'dash' },
    });
  }

  traces.push({
    x: diagrams.criticalMomentPoints.map((p) => p.xM),
    y: diagrams.criticalMomentPoints.map((p) => p.value),
    type: 'scatter',
    mode: 'markers+text',
    name: 'Peak Moments',
    text: diagrams.criticalMomentPoints.map((p) => p.label),
    textposition: diagrams.criticalMomentPoints.map((p) => (p.value >= 0 ? 'top center' : 'bottom center')),
    textfont: { size: 11, color: '#0F172A', family: 'JetBrains Mono, monospace' },
    marker: { size: 8, color: '#2563EB', line: { color: '#FFFFFF', width: 1.5 } },
    hovertemplate: '%{text}<br>x = %{x:.3f} m<extra></extra>',
  });

  const layout: Record<string, unknown> = {
    height,
    margin: { t: 28, r: 24, b: 48, l: 64 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'DM Sans, sans-serif', color: '#334155', size: 12 },
    shapes: buildInteriorSupportShapes(geometry.supportPositionsM),
    xaxis: {
      title: { text: 'Distance along Beam x (m)', font: { size: 12 } },
      range: [0, geometry.effectiveSpanM],
      gridcolor: '#E2E8F0',
    },
    yaxis: {
      title: { text: 'Bending Moment M (kN·m) [+Sagging / -Hogging]', font: { size: 12 } },
      gridcolor: '#E2E8F0',
      zeroline: true,
      zerolinecolor: '#0F172A',
      zerolinewidth: 1.5,
    },
    legend: { orientation: 'h', y: 1.08, x: 0 },
    hovermode: 'x unified',
  };

  const ref = usePlotlyChart(traces, layout, [design, showCapacity, height]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-xs text-slate-600 font-mono-nums">
          Max +M (Sagging) = {diagrams.maxPositiveMomentKnm.toFixed(2)} kN·m · Max -M (Hogging) = {diagrams.maxNegativeMomentKnm.toFixed(2)} kN·m
        </div>
        <button
          type="button"
          onClick={() => setShowCapacity((s) => !s)}
          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
            showCapacity
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {showCapacity ? 'Hide Capacity Line' : 'Show Capacity Line'}
        </button>
      </div>
      <div ref={ref} className="w-full" />
    </div>
  );
}

export function DeflectionPlotlyChart({
  design,
  height = 380,
}: {
  design: BeamDesignOutput;
  height?: number;
}) {
  const { diagrams, deflection, geometry } = design;

  // Plot downward deflection cleanly as negative y for physical intuition, with positive magnitude in hover
  const immNeg = diagrams.deflectionImmediateMm.map((v) => -v);
  const totNeg = diagrams.deflectionTotalMm.map((v) => -v);
  const permNeg = -deflection.permissibleTotalMm;

  const traces: Record<string, unknown>[] = [
    {
      x: diagrams.xM,
      y: immNeg,
      customdata: diagrams.deflectionImmediateMm,
      type: 'scatter',
      mode: 'lines',
      name: `Immediate Deflection (max ${deflection.immediateDeflectionMm.toFixed(2)} mm)`,
      line: { color: '#0891B2', width: 2 },
      hovertemplate: 'x = %{x:.3f} m<br>Immediate = %{customdata:.2f} mm (down)<extra></extra>',
    },
    {
      x: diagrams.xM,
      y: totNeg,
      customdata: diagrams.deflectionTotalMm,
      type: 'scatter',
      mode: 'lines',
      name: `Total Long-Term Deflection (max ${deflection.totalLongTermDeflectionMm.toFixed(2)} mm)`,
      line: { color: '#2563EB', width: 2.6 },
      fill: 'tozeroy',
      fillcolor: 'rgba(37, 99, 235, 0.10)',
      hovertemplate: 'x = %{x:.3f} m<br>Total Long-Term = %{customdata:.2f} mm (down)<extra></extra>',
    },
    {
      x: [0, geometry.effectiveSpanM],
      y: [permNeg, permNeg],
      type: 'scatter',
      mode: 'lines',
      name: `IS 456 Limit L/250 (${deflection.permissibleTotalMm.toFixed(2)} mm${geometry.isContinuous ? ' governing' : ''})`,
      line: { color: '#DC2626', width: 1.8, dash: 'dash' },
    },
    {
      x: [deflection.maxDeflectionLocationM],
      y: [-deflection.totalLongTermDeflectionMm],
      customdata: [deflection.totalLongTermDeflectionMm],
      type: 'scatter',
      mode: 'markers+text',
      name: 'Peak Deflection',
      text: [`Max ${deflection.totalLongTermDeflectionMm.toFixed(2)} mm @ ${deflection.maxDeflectionLocationM.toFixed(2)} m`],
      textposition: 'bottom center',
      textfont: { size: 11, color: '#0F172A', family: 'JetBrains Mono, monospace' },
      marker: { size: 8, color: '#DC2626', line: { color: '#FFFFFF', width: 1.5 } },
      hovertemplate: '%{text}<extra></extra>',
    },
  ];

  const layout: Record<string, unknown> = {
    height,
    margin: { t: 28, r: 24, b: 48, l: 64 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'DM Sans, sans-serif', color: '#334155', size: 12 },
    shapes: buildInteriorSupportShapes(geometry.supportPositionsM),
    xaxis: {
      title: { text: 'Distance along Beam x (m)', font: { size: 12 } },
      range: [0, geometry.effectiveSpanM],
      gridcolor: '#E2E8F0',
    },
    yaxis: {
      title: { text: 'Vertical Deflection (mm, downward negative)', font: { size: 12 } },
      gridcolor: '#E2E8F0',
      zeroline: true,
      zerolinecolor: '#0F172A',
      zerolinewidth: 1.5,
    },
    legend: { orientation: 'h', y: 1.08, x: 0 },
    hovermode: 'x unified',
  };

  const ref = usePlotlyChart(traces, layout, [design, height]);

  return <div ref={ref} className="w-full" />;
}

export function ReinforcementLayoutPlotly({ design }: { design: BeamDesignOutput }) {
  const { geometry, detailing, shear, loads } = design;
  const L = geometry.effectiveSpanM;
  const D = geometry.overallDepthMm;
  const cover = geometry.clearCoverMm;
  const topY = D - cover - shear.stirrupDiaMm - detailing.topBarLayout.barDiaMm / 2;
  const botY = cover + shear.stirrupDiaMm + detailing.bottomBarLayout.barDiaMm / 2;

  // Stirrup x positions
  const spacingM = shear.providedSpacingMm / 1000;
  const stirrupX: number[] = [];
  const stirrupY: number[] = [];
  const step = Math.max(0.06, spacingM, L / 140);
  for (let x = 0.05; x < L - 0.03; x += step) {
    stirrupX.push(x, x, NaN);
    stirrupY.push(cover, D - cover, NaN);
  }

  const supportPositions = geometry.supportPositionsM ?? [0, L];

  const traces: Record<string, unknown>[] = [
    {
      x: [0, L, L, 0, 0],
      y: [0, 0, D, D, 0],
      type: 'scatter',
      mode: 'lines',
      name: `Concrete Outline (${geometry.beamWidthMm} × ${D} mm)`,
      line: { color: '#334155', width: 2 },
      fill: 'toself',
      fillcolor: 'rgba(148, 163, 184, 0.14)',
      hoverinfo: 'name',
    },
    {
      x: stirrupX,
      y: stirrupY,
      type: 'scatter',
      mode: 'lines',
      name: `Stirrups (${shear.stirrupLabel})`,
      line: { color: '#0891B2', width: 1.2 },
      hovertemplate: `Stirrup ${shear.stirrupLabel}<extra></extra>`,
    },
    {
      x: [0.03, L - 0.03],
      y: [topY, topY],
      type: 'scatter',
      mode: 'lines',
      name: `Top: ${detailing.topBarLayout.label}`,
      line: { color: '#7C3AED', width: 4 },
      hovertemplate: `Top Steel: ${detailing.topBarLayout.label} (A = ${detailing.topBarLayout.areaProvidedMm2} mm²)<extra></extra>`,
    },
    {
      x: [0.03, L - 0.03],
      y: [botY, botY],
      type: 'scatter',
      mode: 'lines',
      name: `Bottom: ${detailing.bottomBarLayout.label}`,
      line: { color: '#2563EB', width: 4.5 },
      hovertemplate: `Bottom Steel: ${detailing.bottomBarLayout.label} (A = ${detailing.bottomBarLayout.areaProvidedMm2} mm²)<extra></extra>`,
    },
    {
      x: supportPositions,
      y: supportPositions.map(() => -16),
      type: 'scatter',
      mode: 'markers+text',
      name: 'Supports',
      text: supportPositions.map((_, idx) => String.fromCharCode(65 + idx)),
      textposition: 'bottom center',
      textfont: { size: 11, color: '#334155', family: 'JetBrains Mono, monospace' },
      marker: { symbol: 'triangle-up', size: 12, color: '#334155' },
      hovertemplate: 'Support %{text} at x = %{x:.2f} m<extra></extra>',
    },
  ];

  if (loads.pointLoadsNormalized.length > 0) {
    traces.push({
      x: loads.pointLoadsNormalized.map((p) => p.clampedPositionM),
      y: loads.pointLoadsNormalized.map(() => D + 35),
      type: 'scatter',
      mode: 'markers+text',
      name: 'Point Loads',
      text: loads.pointLoadsNormalized.map((p) => `${p.serviceKn.toFixed(1)} kN`),
      textposition: 'top center',
      marker: { symbol: 'triangle-down', size: 12, color: '#DC2626' },
      hovertemplate: 'Point Load %{text} at x = %{x:.2f} m<extra></extra>',
    });
  }

  const layout: Record<string, unknown> = {
    height: 310,
    margin: { t: 28, r: 24, b: 46, l: 64 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'DM Sans, sans-serif', color: '#334155', size: 12 },
    shapes: buildInteriorSupportShapes(geometry.supportPositionsM),
    xaxis: {
      title: { text: 'Position along Beam x (m)', font: { size: 12 } },
      range: [-0.25, L + 0.25],
      gridcolor: '#E2E8F0',
    },
    yaxis: {
      title: { text: 'Beam Elevation y (mm)', font: { size: 12 } },
      range: [-55, D + 95],
      gridcolor: '#E2E8F0',
    },
    legend: { orientation: 'h', y: 1.12, x: 0 },
  };

  const ref = usePlotlyChart(traces, layout, [design]);
  return <div ref={ref} className="w-full" />;
}

function computeBarCoordsInSection(
  b: number,
  D: number,
  cover: number,
  stirrupDia: number,
  barsPerLayer: number[],
  dia: number,
  isTop: boolean
): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  const leftEdge = cover + stirrupDia + dia / 2;
  const rightEdge = b - cover - stirrupDia - dia / 2;

  barsPerLayer.forEach((count, layerIdx) => {
    const layerOffset = layerIdx * Math.max(dia + 25, 40);
    const yPos = isTop
      ? D - cover - stirrupDia - dia / 2 - layerOffset
      : cover + stirrupDia + dia / 2 + layerOffset;

    if (count === 1) {
      x.push(b / 2);
      y.push(yPos);
    } else {
      for (let i = 0; i < count; i++) {
        const px = leftEdge + ((rightEdge - leftEdge) * i) / (count - 1);
        x.push(Number(px.toFixed(1)));
        y.push(Number(yPos.toFixed(1)));
      }
    }
  });
  return { x, y };
}

export function CrossSectionPlotly({ design }: { design: BeamDesignOutput }) {
  const { geometry, detailing, shear } = design;
  const b = geometry.beamWidthMm;
  const D = geometry.overallDepthMm;
  const cover = geometry.clearCoverMm;
  const sv = shear.stirrupDiaMm;

  const topCoords = computeBarCoordsInSection(
    b,
    D,
    cover,
    sv,
    detailing.topBarLayout.barsPerLayer,
    detailing.topBarLayout.barDiaMm,
    true
  );
  const botCoords = computeBarCoordsInSection(
    b,
    D,
    cover,
    sv,
    detailing.bottomBarLayout.barsPerLayer,
    detailing.bottomBarLayout.barDiaMm,
    false
  );

  const traces: Record<string, unknown>[] = [
    {
      x: [0, b, b, 0, 0],
      y: [0, 0, D, D, 0],
      type: 'scatter',
      mode: 'lines',
      name: `Concrete (${b} × ${D} mm)`,
      line: { color: '#1E293B', width: 2.5 },
      fill: 'toself',
      fillcolor: 'rgba(203, 213, 225, 0.35)',
    },
    {
      x: [cover, b - cover, b - cover, cover, cover],
      y: [cover, cover, D - cover, D - cover, cover],
      type: 'scatter',
      mode: 'lines',
      name: `Stirrup (${shear.stirrupLabel})`,
      line: { color: '#0891B2', width: 2 },
    },
    {
      x: topCoords.x,
      y: topCoords.y,
      type: 'scatter',
      mode: 'markers',
      name: `Top: ${detailing.topBarLayout.label}`,
      marker: {
        size: Math.max(10, detailing.topBarLayout.barDiaMm * 0.85),
        color: '#7C3AED',
        line: { color: '#FFFFFF', width: 1.5 },
      },
      hovertemplate: `Top Bar Ø${detailing.topBarLayout.barDiaMm}mm at (%{x} mm, %{y} mm)<extra></extra>`,
    },
    {
      x: botCoords.x,
      y: botCoords.y,
      type: 'scatter',
      mode: 'markers',
      name: `Bottom: ${detailing.bottomBarLayout.label}`,
      marker: {
        size: Math.max(11, detailing.bottomBarLayout.barDiaMm * 0.85),
        color: '#2563EB',
        line: { color: '#FFFFFF', width: 1.5 },
      },
      hovertemplate: `Bottom Bar Ø${detailing.bottomBarLayout.barDiaMm}mm at (%{x} mm, %{y} mm)<extra></extra>`,
    },
  ];

  const layout: Record<string, unknown> = {
    height: 340,
    margin: { t: 28, r: 24, b: 46, l: 58 },
    paper_bgcolor: 'transparent',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'DM Sans, sans-serif', color: '#334155', size: 12 },
    xaxis: {
      title: { text: 'Width b (mm)', font: { size: 12 } },
      range: [-40, b + 40],
      gridcolor: '#E2E8F0',
      scaleanchor: 'y',
      scaleratio: 1,
    },
    yaxis: {
      title: { text: 'Depth D (mm)', font: { size: 12 } },
      range: [-35, D + 35],
      gridcolor: '#E2E8F0',
    },
    legend: { orientation: 'h', y: 1.12, x: 0 },
  };

  const ref = usePlotlyChart(traces, layout, [design]);
  return <div ref={ref} className="w-full" />;
}

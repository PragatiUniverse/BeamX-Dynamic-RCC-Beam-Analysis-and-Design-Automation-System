import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BeamDesignOutput } from '../engine/types';

function renderChartCanvasDataUrl(params: {
  title: string;
  xLabel: string;
  yLabel: string;
  xVals: number[];
  yVals: number[];
  elasticYVals?: number[];
  interiorSupportXs?: number[];
  color: string;
  fillRgba: string;
  invertY?: boolean;
  limitLine?: { value: number; label: string; color: string };
}): string {
  const {
    title,
    xLabel,
    yLabel,
    xVals,
    yVals,
    elasticYVals,
    interiorSupportXs,
    color,
    fillRgba,
    invertY = false,
    limitLine,
  } = params;
  const w = 900;
  const h = 340;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  const pad = { top: 40, right: 32, bottom: 48, left: 72 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const minX = xVals[0] ?? 0;
  const maxX = xVals[xVals.length - 1] ?? 1;

  const plottedY = invertY ? yVals.map((v) => -v) : yVals;
  const plottedElastic = elasticYVals ? (invertY ? elasticYVals.map((v) => -v) : elasticYVals) : undefined;
  let minY = Math.min(0, ...plottedY, ...(plottedElastic ?? []));
  let maxY = Math.max(0, ...plottedY, ...(plottedElastic ?? []));
  if (limitLine) {
    const lim = invertY ? -limitLine.value : limitLine.value;
    minY = Math.min(minY, lim);
    maxY = Math.max(maxY, lim);
  }
  const spanY = Math.max(1e-3, maxY - minY);
  minY -= spanY * 0.12;
  maxY += spanY * 0.12;

  const mapX = (x: number) => pad.left + ((x - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const mapY = (y: number) => pad.top + ((maxY - y) / Math.max(1e-6, maxY - minY)) * plotH;

  // Grid
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = pad.top + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, gy);
    ctx.lineTo(pad.left + plotW, gy);
    ctx.stroke();
  }

  // Interior support markers
  if (interiorSupportXs && interiorSupportXs.length > 0) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.2;
    for (const sx of interiorSupportXs) {
      const px = mapX(sx);
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, pad.top + plotH);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Zero axis
  const zeroY = mapY(0);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(pad.left, zeroY);
  ctx.lineTo(pad.left + plotW, zeroY);
  ctx.stroke();

  // Elastic unredistributed dashed line (if provided)
  if (plottedElastic && plottedElastic.length === xVals.length) {
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i < xVals.length; i++) {
      const px = mapX(xVals[i]);
      const py = mapY(plottedElastic[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Plot area
  if (xVals.length > 1) {
    ctx.beginPath();
    ctx.moveTo(mapX(xVals[0]), zeroY);
    for (let i = 0; i < xVals.length; i++) {
      ctx.lineTo(mapX(xVals[i]), mapY(plottedY[i]));
    }
    ctx.lineTo(mapX(xVals[xVals.length - 1]), zeroY);
    ctx.closePath();
    ctx.fillStyle = fillRgba;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < xVals.length; i++) {
      const px = mapX(xVals[i]);
      const py = mapY(plottedY[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Limit line
  if (limitLine) {
    const limY = mapY(invertY ? -limitLine.value : limitLine.value);
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = limitLine.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad.left, limY);
    ctx.lineTo(pad.left + plotW, limY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = limitLine.color;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(limitLine.label, pad.left + 8, limY - 6);
  }

  // Frame
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.left, pad.top, plotW, plotH);

  // Title and Labels
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(title, pad.left, 24);

  ctx.fillStyle = '#475569';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(xLabel, pad.left + plotW / 2, h - 12);

  ctx.save();
  ctx.translate(18, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(yLabel, 0, 0);
  ctx.restore();

  // Y ticks
  ctx.textAlign = 'right';
  ctx.font = '11px monospace';
  for (let i = 0; i <= 4; i++) {
    const val = maxY - ((maxY - minY) * i) / 4;
    const gy = pad.top + (plotH * i) / 4;
    ctx.fillText((invertY ? -val : val).toFixed(1), pad.left - 8, gy + 4);
  }

  return canvas.toDataURL('image/png');
}

function renderCrossSectionCanvasDataUrl(design: BeamDesignOutput): string {
  const w = 520;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  const { geometry, detailing, shear } = design;
  const b = geometry.beamWidthMm;
  const D = geometry.overallDepthMm;
  const cover = geometry.clearCoverMm;
  const scale = Math.min(220 / b, 250 / D);
  const secW = b * scale;
  const secH = D * scale;
  const secX = (w - secW) / 2;
  const secY = 58;
  const secCover = Math.max(8, cover * scale);

  // Concrete body
  ctx.fillStyle = '#F1F5F9';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.fillRect(secX, secY, secW, secH);
  ctx.strokeRect(secX, secY, secW, secH);

  // Stirrup
  ctx.strokeStyle = '#0891B2';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(secX + secCover, secY + secCover, secW - 2 * secCover, secH - 2 * secCover);

  // Draw bars helper
  const drawBars = (barsPerLayer: number[], dia: number, isTop: boolean, fill: string) => {
    const r = Math.max(5, (dia * scale) / 2);
    const leftEdge = secX + secCover + 4 + r;
    const rightEdge = secX + secW - secCover - 4 - r;
    ctx.fillStyle = fill;
    barsPerLayer.forEach((count, layerIdx) => {
      const gap = layerIdx * (r * 2 + 8);
      const cy = isTop ? secY + secCover + 4 + r + gap : secY + secH - secCover - 4 - r - gap;
      for (let i = 0; i < count; i++) {
        const cx = count === 1 ? secX + secW / 2 : leftEdge + ((rightEdge - leftEdge) * i) / (count - 1);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  };

  drawBars(detailing.topBarLayout.barsPerLayer, detailing.topBarLayout.barDiaMm, true, '#7C3AED');
  drawBars(detailing.bottomBarLayout.barsPerLayer, detailing.bottomBarLayout.barDiaMm, false, '#2563EB');

  // Dimensions & Callouts
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`b = ${b} mm`, w / 2, 34);
  ctx.fillText(`D = ${D} mm (d = ${geometry.effectiveDepthMm} mm)`, w / 2, secY + secH + 28);

  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#5B21B6';
  ctx.fillText(`Top: ${detailing.topBarLayout.label}`, w / 2, secY + secH + 54);
  ctx.fillStyle = '#1D4ED8';
  ctx.fillText(`Bottom: ${detailing.bottomBarLayout.label}`, w / 2, secY + secH + 74);
  ctx.fillStyle = '#0E7490';
  ctx.fillText(`Stirrups: ${shear.stirrupLabel} | Cover: ${cover} mm`, w / 2, secY + secH + 94);

  return canvas.toDataURL('image/png');
}

export function generateBeamPdfReport(design: BeamDesignOutput): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { inputNormalized, geometry, loads, reactions, flexure, shear, deflection, detailing, safetyChecks } = design;

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;

  const addHeaderBanner = (title: string, sub: string) => {
    doc.setFillColor(11, 21, 40);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(title, margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(sub, margin, 18);

    // Status pill on right
    const stColor =
      design.status === 'SAFE'
        ? [22, 163, 74]
        : design.status === 'UNSAFE'
          ? [220, 38, 38]
          : [217, 119, 6];
    doc.setFillColor(stColor[0], stColor[1], stColor[2]);
    doc.roundedRect(pageW - margin - 38, 7, 38, 9, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(design.status, pageW - margin - 19, 13, { align: 'center' });
  };

  // PAGE 1: Project Info, Inputs, Materials, Beam Dimensions, Load Calculations & Reactions
  addHeaderBanner(
    'BeamX – RCC Beam Structural Design Report',
    `IS 456:2000 Limit State Method | Project: ${inputNormalized.projectName} | Beam: ${inputNormalized.beamLabel}`
  );

  let y = 32;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Project Information & Input Parameters', margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Parameter', 'Value', 'Parameter', 'Value']],
    body: [
      ['Project Name', inputNormalized.projectName, 'Beam ID / Label', inputNormalized.beamLabel],
      ['Engineer', inputNormalized.engineerName || 'Not specified', 'Date', new Date(design.calculatedAt).toLocaleDateString()],
      ['Support Condition', geometry.isContinuous ? `CONTINUOUS (${geometry.spanCount} SPANS)` : inputNormalized.supportCondition.replace('_', ' ').toUpperCase(), geometry.isContinuous ? 'Total Clear Span' : 'Clear Span (L0)', `${geometry.clearSpanM.toFixed(2)} m`],
      ['Effective Length', `${geometry.effectiveSpanM.toFixed(3)} m`, geometry.isContinuous ? 'Moment Redist.' : 'Support Widths', geometry.isContinuous ? `${design.diagrams.momentRedistributionAppliedPercent}% (IS 456 Cl. 37.1.1)` : `${inputNormalized.supportWidthLeftMm} / ${inputNormalized.supportWidthRightMm} mm`],
      ['Beam Width (b)', `${geometry.beamWidthMm} mm`, 'Overall Depth (D)', `${geometry.overallDepthMm} mm`],
      ['Effective Depth (d)', `${geometry.effectiveDepthMm} mm`, 'Clear Cover / Agg.', `${geometry.clearCoverMm} mm / ${geometry.aggregateSizeMm} mm`],
      ['Concrete Grade', `${inputNormalized.concreteGrade} (f_ck = ${design.materialProps.fckMpa} MPa)`, 'Steel Grade', `${inputNormalized.steelGrade} (f_y = ${design.materialProps.fyMpa} MPa)`],
      ['Design Mode', inputNormalized.sizingMode === 'auto' ? 'Automatic Sizing' : 'Manual Section', 'Reinforcement Pref.', inputNormalized.reinforcementPreference.toUpperCase()],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Load Calculations & Support Reactions (IS 456:2000 Table 18)', margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    head: [['Calculation Step', 'Equation', 'Substitution', 'Result']],
    body: [
      ...loads.equations.map((eq) => [eq.label, eq.formula, eq.substitution, `${eq.result} ${eq.unit}`]),
      ...reactions.equations.map((eq) => [eq.label, eq.formula, eq.substitution, `${eq.result} ${eq.unit}`]),
    ],
  });

  if (geometry.isContinuous && (reactions.supportReactionsList?.length ?? 0) > 0) {
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('2A. Multi-Span Support Reactions & Moment Redistribution', margin, y);
    autoTable(doc, {
      startY: y + 3,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 1.8 },
      headStyles: { fillColor: [124, 58, 237], textColor: 255 },
      head: [['Support', 'Pos (m)', 'Service R (kN)', 'Factored R_u (kN)', 'Elastic M_u (kN·m)', 'Redist. M_u (kN·m)']],
      body: reactions.supportReactionsList.map((sr) => [
        sr.label,
        sr.xM.toFixed(2),
        sr.serviceKn.toFixed(2),
        sr.factoredKn.toFixed(2),
        sr.elasticMomentFactoredKnm.toFixed(2),
        sr.redistributedMomentFactoredKnm.toFixed(2),
      ]),
    });
  }

  // PAGE 2: SFD, BMD, and Deflection Diagrams
  doc.addPage();
  addHeaderBanner(
    'Analysis Diagrams — SFD, BMD & Deflection Curve',
    `${inputNormalized.beamLabel} · ${geometry.beamWidthMm} × ${geometry.overallDepthMm} mm · L_eff = ${geometry.effectiveSpanM.toFixed(3)} m`
  );

  const interiorXs = geometry.isContinuous && geometry.supportPositionsM.length > 2
    ? geometry.supportPositionsM.slice(1, -1)
    : undefined;

  const sfdImg = renderChartCanvasDataUrl({
    title: 'Shear Force Diagram (Factored V_u)',
    xLabel: 'Span x (m)',
    yLabel: 'Shear V_u (kN)',
    xVals: design.diagrams.xM,
    yVals: design.diagrams.shearFactoredKn,
    elasticYVals: design.diagrams.shearElasticFactoredKn,
    interiorSupportXs: interiorXs,
    color: '#2563EB',
    fillRgba: 'rgba(37, 99, 235, 0.14)',
  });
  const bmdImg = renderChartCanvasDataUrl({
    title:
      (design.diagrams.momentRedistributionAppliedPercent ?? 0) > 0
        ? `Bending Moment Diagram (${design.diagrams.momentRedistributionAppliedPercent}% Redistributed vs Elastic Dashed)`
        : 'Bending Moment Diagram (Factored M_u)',
    xLabel: 'Span x (m)',
    yLabel: 'Moment M_u (kN·m)',
    xVals: design.diagrams.xM,
    yVals: design.diagrams.momentFactoredKnm,
    elasticYVals: design.diagrams.momentElasticFactoredKnm,
    interiorSupportXs: interiorXs,
    color: '#7C3AED',
    fillRgba: 'rgba(124, 58, 237, 0.14)',
  });
  const deflImg = renderChartCanvasDataUrl({
    title: 'Total Long-Term Deflection Profile (IS 456 Annex C)',
    xLabel: 'Span x (m)',
    yLabel: 'Deflection (mm)',
    xVals: design.diagrams.xM,
    yVals: design.diagrams.deflectionTotalMm,
    interiorSupportXs: interiorXs,
    color: '#0891B2',
    fillRgba: 'rgba(8, 145, 178, 0.14)',
    invertY: true,
    limitLine: {
      value: deflection.permissibleTotalMm,
      label: `L/250 Limit (${deflection.permissibleTotalMm.toFixed(1)} mm)`,
      color: '#DC2626',
    },
  });

  doc.addImage(sfdImg, 'PNG', margin, 30, pageW - 2 * margin, 68);
  doc.addImage(bmdImg, 'PNG', margin, 104, pageW - 2 * margin, 68);
  doc.addImage(deflImg, 'PNG', margin, 178, pageW - 2 * margin, 68);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Max +V = ${design.diagrams.maxPositiveShearKn.toFixed(2)} kN | Max -V = ${design.diagrams.maxNegativeShearKn.toFixed(2)} kN | Max +M = ${design.diagrams.maxPositiveMomentKnm.toFixed(2)} kN·m | Max -M = ${design.diagrams.maxNegativeMomentKnm.toFixed(2)} kN·m | Max Deflection = ${deflection.totalLongTermDeflectionMm.toFixed(2)} mm`,
    margin,
    256
  );

  // PAGE 3: Flexural Design, Shear Design, Deflection Calculations
  doc.addPage();
  addHeaderBanner(
    'Flexural, Shear & Deflection Design Calculations',
    `IS 456:2000 Limit State Equations & Substitutions · ${inputNormalized.concreteGrade} / ${inputNormalized.steelGrade}`
  );

  y = 32;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`3. Governing Flexural Design — ${flexure.governing.zoneName}`, margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [124, 58, 237], textColor: 255 },
    head: [['Step', 'Equation', 'Substitution', 'Result', 'Code Ref']],
    body: flexure.governing.equations.map((eq) => [
      eq.label,
      eq.formula,
      eq.substitution,
      `${eq.result} ${eq.unit}`,
      eq.clause || '-',
    ]),
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. Shear Reinforcement Design (IS 456:2000 Cl. 40)', margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [8, 145, 178], textColor: 255 },
    head: [['Step', 'Equation', 'Substitution', 'Result', 'Code Ref']],
    body: shear.equations.map((eq) => [
      eq.label,
      eq.formula,
      eq.substitution,
      `${eq.result} ${eq.unit}`,
      eq.clause || '-',
    ]),
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('5. Serviceability & Long-Term Deflection (IS 456 Annex C)', margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Step', 'Equation', 'Substitution', 'Result', 'Code Ref']],
    body: deflection.equations.map((eq) => [
      eq.label,
      eq.formula,
      eq.substitution,
      `${eq.result} ${eq.unit}`,
      eq.clause || '-',
    ]),
  });

  // PAGE 4: Reinforcement Drawing, Safety Checks & Final Summary
  doc.addPage();
  addHeaderBanner(
    'Reinforcement Detailing, Safety Audit & Summary',
    `${inputNormalized.beamLabel} · Final Status: ${design.status}`
  );

  const crossImg = renderCrossSectionCanvasDataUrl(design);
  doc.addImage(crossImg, 'PNG', margin, 30, 82, 66);

  autoTable(doc, {
    startY: 30,
    margin: { left: 102 },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Detailing Parameter', 'Specification']],
    body: [
      ['Section Dimensions', `${geometry.beamWidthMm} mm × ${geometry.overallDepthMm} mm`],
      ['Top Reinforcement', `${detailing.topBarLayout.label} (${detailing.topBarLayout.areaProvidedMm2.toFixed(0)} mm²)`],
      ['Bottom Reinforcement', `${detailing.bottomBarLayout.label} (${detailing.bottomBarLayout.areaProvidedMm2.toFixed(0)} mm²)`],
      ['Shear Stirrups', shear.stirrupLabel],
      ['Development Length (L_d)', `${detailing.developmentLengthMm} mm`],
      ['Support Anchorage', `${detailing.anchorageAvailableMm} mm (${detailing.anchorageOk ? 'OK' : 'CHECK'})`],
      ['Flexural Classification', flexure.governing.sectionClassification],
    ],
  });

  y = Math.max(102, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('6. IS 456:2000 Safety & Compliance Verification Matrix', margin, y);

  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    head: [['Check', 'Clause', 'Actual', 'Limit', 'Status']],
    body: safetyChecks.map((c) => [c.title, c.codeClause, c.actualValue, c.limitValue, c.status]),
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('7. Engineering Assumptions & Verification Notice', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);

  const lines = doc.splitTextToSize(
    [...design.assumptionsAndNotices.assumptions, design.assumptionsAndNotices.disclaimer].join(' • '),
    pageW - 2 * margin
  );
  doc.text(lines, margin, y + 5);

  const filename = `${(inputNormalized.projectName || 'BeamX').replace(/[^a-zA-Z0-9_-]+/g, '_')}_${(inputNormalized.beamLabel || 'B1').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Report.pdf`;
  doc.save(filename);
}

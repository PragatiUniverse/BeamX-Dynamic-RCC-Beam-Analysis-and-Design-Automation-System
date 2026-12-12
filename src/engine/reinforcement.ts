import { BarLayout } from './types';

export const STANDARD_BAR_DIAS_MM = [10, 12, 16, 20, 25, 32] as const;

export function barAreaMm2(diaMm: number): number {
  return (Math.PI * diaMm * diaMm) / 4;
}

export function selectReinforcementBars(params: {
  requiredAreaMm2: number;
  beamWidthMm: number;
  clearCoverMm: number;
  stirrupDiaMm: number;
  aggregateSizeMm: number;
  minBars?: number;
  isHanger?: boolean;
}): BarLayout {
  const {
    requiredAreaMm2,
    beamWidthMm,
    clearCoverMm,
    stirrupDiaMm,
    aggregateSizeMm,
    minBars = 2,
    isHanger = false,
  } = params;

  const availableWidth = beamWidthMm - 2 * clearCoverMm - 2 * stirrupDiaMm;

  if (isHanger) {
    const hangerDia = beamWidthMm >= 300 ? 12 : 10;
    const count = 2;
    const area = count * barAreaMm2(hangerDia);
    const minReqSpacing = Math.max(hangerDia, aggregateSizeMm + 5, 25);
    const clearSpacing = availableWidth - count * hangerDia;
    return {
      barDiaMm: hangerDia,
      barCount: count,
      layers: 1,
      barsPerLayer: [count],
      areaProvidedMm2: Number(area.toFixed(1)),
      clearSpacingMm: Number(clearSpacing.toFixed(1)),
      minRequiredSpacingMm: minReqSpacing,
      spacingOk: clearSpacing >= minReqSpacing,
      label: `${count} - Ø${hangerDia} mm (Hanger Bars)`,
      isHanger: true,
    };
  }

  interface Candidate {
    dia: number;
    count: number;
    layers: number;
    barsPerLayer: number[];
    area: number;
    clearSpacing: number;
    minReqSpacing: number;
    spacingOk: boolean;
    score: number;
  }

  const candidates: Candidate[] = [];

  for (const dia of STANDARD_BAR_DIAS_MM) {
    const singleArea = barAreaMm2(dia);
    const minReqSpacing = Math.max(dia, aggregateSizeMm + 5, 25);
    const exactCount = Math.max(minBars, Math.ceil(requiredAreaMm2 / singleArea));

    for (const extra of [0, 1, 2]) {
      const count = exactCount + extra;
      if (count > 12) continue;

      // Max bars that fit in a single layer
      const maxPerLayer = Math.max(1, Math.floor((availableWidth + minReqSpacing) / (dia + minReqSpacing)));
      let layers = 1;
      let barsPerLayer = [count];
      let clearSpacing = count > 1 ? (availableWidth - count * dia) / (count - 1) : availableWidth - dia;

      if (count > maxPerLayer) {
        layers = Math.ceil(count / maxPerLayer);
        if (layers > 2) continue; // Keep detailing practical within 2 layers max
        const layer1 = Math.ceil(count / 2);
        const layer2 = count - layer1;
        if (layer1 > maxPerLayer || layer2 < 2) continue;
        barsPerLayer = [layer1, layer2];
        clearSpacing = (availableWidth - layer1 * dia) / (layer1 - 1);
      }

      const area = count * singleArea;
      if (area < requiredAreaMm2 - 1e-6) continue;

      const spacingOk = clearSpacing >= minReqSpacing;
      const excessRatio = (area - requiredAreaMm2) / Math.max(1, requiredAreaMm2);

      // Prefer single layer, moderate bar count (2-5), practical diameter (12-25mm), minimal steel waste
      const diaPenalty = dia === 10 && requiredAreaMm2 > 450 ? 0.35 : dia === 32 && count <= 2 ? 0.25 : 0;
      const layerPenalty = (layers - 1) * 0.4;
      const countPenalty = count > 5 ? (count - 5) * 0.08 : 0;
      const spacingPenalty = spacingOk ? 0 : 10;

      const score = excessRatio + diaPenalty + layerPenalty + countPenalty + spacingPenalty;

      candidates.push({
        dia,
        count,
        layers,
        barsPerLayer,
        area,
        clearSpacing,
        minReqSpacing,
        spacingOk,
        score,
      });
    }
  }

  candidates.sort((a, b) => a.score - b.score);

  const best = candidates[0];
  if (best) {
    return {
      barDiaMm: best.dia,
      barCount: best.count,
      layers: best.layers,
      barsPerLayer: best.barsPerLayer,
      areaProvidedMm2: Number(best.area.toFixed(1)),
      clearSpacingMm: Number(best.clearSpacing.toFixed(1)),
      minRequiredSpacingMm: best.minReqSpacing,
      spacingOk: best.spacingOk,
      label:
        best.layers === 1
          ? `${best.count} - Ø${best.dia} mm`
          : `${best.count} - Ø${best.dia} mm (${best.barsPerLayer[0]} + ${best.barsPerLayer[1]} in 2 layers)`,
    };
  }

  // Fallback if section is too narrow for required area
  const fallbackDia = 32;
  const fallbackCount = Math.max(2, Math.ceil(requiredAreaMm2 / barAreaMm2(fallbackDia)));
  const minReqSpacing = Math.max(fallbackDia, aggregateSizeMm + 5, 25);
  const clearSpacing =
    fallbackCount > 1 ? (availableWidth - fallbackCount * fallbackDia) / (fallbackCount - 1) : availableWidth - fallbackDia;

  return {
    barDiaMm: fallbackDia,
    barCount: fallbackCount,
    layers: fallbackCount > 4 ? 2 : 1,
    barsPerLayer: fallbackCount > 4 ? [Math.ceil(fallbackCount / 2), Math.floor(fallbackCount / 2)] : [fallbackCount],
    areaProvidedMm2: Number((fallbackCount * barAreaMm2(fallbackDia)).toFixed(1)),
    clearSpacingMm: Number(clearSpacing.toFixed(1)),
    minRequiredSpacingMm: minReqSpacing,
    spacingOk: clearSpacing >= minReqSpacing,
    label: `${fallbackCount} - Ø${fallbackDia} mm (Spacing Check Required)`,
  };
}

import { Download } from 'lucide-react';
import { useRef } from 'react';
import { BeamDesignOutput } from '../engine/types';

export function ReinforcementSvgDrawings({
  design,
  showExportButtons = true,
}: {
  design: BeamDesignOutput;
  showExportButtons?: boolean;
}) {
  const longSvgRef = useRef<SVGSVGElement | null>(null);
  const crossSvgRef = useRef<SVGSVGElement | null>(null);

  const { geometry, detailing, shear, inputNormalized, loads } = design;
  const b = geometry.beamWidthMm;
  const D = geometry.overallDepthMm;
  const cover = geometry.clearCoverMm;
  const svDia = shear.stirrupDiaMm;
  const topBars = detailing.topBarLayout;
  const botBars = detailing.bottomBarLayout;

  // 1. Longitudinal SVG coordinate space (820 x 320)
  const L = geometry.effectiveSpanM;
  const beamLeftX = 110;
  const beamRightX = 710;
  const beamDrawW = beamRightX - beamLeftX;
  const beamTopY = 96;
  const beamDrawH = Math.min(130, Math.max(78, (D / 600) * 105));
  const beamBotY = beamTopY + beamDrawH;

  const coverPx = Math.max(7, (cover / D) * beamDrawH);
  const topBarY = beamTopY + coverPx + 4;
  const botBarY = beamBotY - coverPx - 4;

  // Compute stirrup line positions across beam length
  const numStirrups = Math.min(48, Math.max(8, Math.round((L * 1000) / shear.providedSpacingMm)));
  const stirrupXs: number[] = [];
  for (let i = 0; i <= numStirrups; i++) {
    stirrupXs.push(beamLeftX + 12 + ((beamDrawW - 24) * i) / numStirrups);
  }

  // 2. Cross-section SVG coordinate space (380 x 340)
  const maxDrawH = 210;
  const maxDrawW = 190;
  const scale = Math.min(maxDrawW / b, maxDrawH / D);
  const secW = b * scale;
  const secH = D * scale;
  const secX = (380 - secW) / 2;
  const secY = 54;
  const secCover = Math.max(8, cover * scale);
  const secSv = Math.max(2, svDia * scale);

  const computeCrossBarCircles = (
    barsPerLayer: number[],
    barDiaMm: number,
    isTop: boolean
  ): { cx: number; cy: number; r: number }[] => {
    const circles: { cx: number; cy: number; r: number }[] = [];
    const r = Math.max(4.5, (barDiaMm * scale) / 2);
    const leftEdge = secX + secCover + secSv + r;
    const rightEdge = secX + secW - secCover - secSv - r;

    barsPerLayer.forEach((count, layerIdx) => {
      const layerGap = layerIdx * Math.max(r * 2 + 8, 18);
      const cy = isTop
        ? secY + secCover + secSv + r + layerGap
        : secY + secH - secCover - secSv - r - layerGap;

      if (count === 1) {
        circles.push({ cx: secX + secW / 2, cy, r });
      } else {
        for (let i = 0; i < count; i++) {
          const cx = leftEdge + ((rightEdge - leftEdge) * i) / (count - 1);
          circles.push({ cx, cy, r });
        }
      }
    });
    return circles;
  };

  const topCircles = computeCrossBarCircles(topBars.barsPerLayer, topBars.barDiaMm, true);
  const botCircles = computeCrossBarCircles(botBars.barsPerLayer, botBars.barDiaMm, false);

  const downloadSvg = (svgEl: SVGSVGElement | null, filename: string) => {
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Longitudinal Elevation Drawing */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Longitudinal Beam Reinforcement Elevation
            </h3>
            <p className="text-xs text-slate-500">
              Generated dynamically from {inputNormalized.supportCondition.replace('_', ' ')} geometry · L_eff = {L.toFixed(2)} m
            </p>
          </div>
          {showExportButtons && (
            <button
              type="button"
              onClick={() => downloadSvg(longSvgRef.current, `${inputNormalized.beamLabel || 'beam'}_longitudinal.svg`)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export SVG</span>
            </button>
          )}
        </div>

        <div className="border border-slate-200 rounded-lg bg-[#FAFBFD] overflow-hidden">
          <svg
            ref={longSvgRef}
            id="beamx-longitudinal-svg"
            viewBox="0 0 820 320"
            className="w-full h-auto block"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern id="hatchPattern" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#64748B" strokeWidth="1.5" />
              </pattern>
              <marker id="arrowDown" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 1 1 L 5 9 L 9 1 z" fill="#DC2626" />
              </marker>
            </defs>

            {/* Background grid */}
            <rect width="820" height="320" fill="#FAFBFD" />

            {/* UDL load arrows */}
            <line x1={beamLeftX} y1={42} x2={beamRightX} y2={42} stroke="#0891B2" strokeWidth="1.5" />
            {Array.from({ length: 13 }).map((_, idx) => {
              const ax = beamLeftX + (beamDrawW * idx) / 12;
              return (
                <g key={idx}>
                  <line x1={ax} y1={42} x2={ax} y2={88} stroke="#0891B2" strokeWidth="1.2" />
                  <polygon points={`${ax - 3},84 ${ax + 3},84 ${ax},92`} fill="#0891B2" />
                </g>
              );
            })}
            <text
              x={(beamLeftX + beamRightX) / 2}
              y={32}
              textAnchor="middle"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fill="#0E7490"
              fontWeight="600"
            >
              {geometry.isContinuous ? 'Avg ' : ''}w_u = {loads.factoredUdlKnM.toFixed(2)} kN/m (Factored) · w_ser = {loads.totalServiceUdlKnM.toFixed(2)} kN/m
            </text>

            {/* Point loads */}
            {loads.pointLoadsNormalized.map((pl) => {
              const px = beamLeftX + (pl.clampedPositionM / L) * beamDrawW;
              return (
                <g key={pl.id}>
                  <line x1={px} y1={16} x2={px} y2={88} stroke="#DC2626" strokeWidth="2.2" />
                  <polygon points={`${px - 4},83 ${px + 4},83 ${px},93`} fill="#DC2626" />
                  <text
                    x={px}
                    y={13}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontFamily="JetBrains Mono, monospace"
                    fill="#B91C1C"
                    fontWeight="700"
                  >
                    P_u={pl.factoredKn.toFixed(1)} kN
                  </text>
                </g>
              );
            })}

            {/* Support geometry */}
            {inputNormalized.supportCondition === 'cantilever' && (
              <rect
                x={beamLeftX - 30}
                y={beamTopY - 26}
                width={30}
                height={beamDrawH + 52}
                fill="url(#hatchPattern)"
                stroke="#334155"
                strokeWidth="1.5"
              />
            )}

            {inputNormalized.supportCondition === 'fixed_ended' && (
              <>
                <rect
                  x={beamLeftX - 28}
                  y={beamTopY - 24}
                  width={28}
                  height={beamDrawH + 48}
                  fill="url(#hatchPattern)"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <rect
                  x={beamRightX}
                  y={beamTopY - 24}
                  width={28}
                  height={beamDrawH + 48}
                  fill="url(#hatchPattern)"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
              </>
            )}

            {inputNormalized.supportCondition === 'simply_supported' && (
              <>
                <polygon
                  points={`${beamLeftX},${beamBotY} ${beamLeftX - 14},${beamBotY + 22} ${beamLeftX + 14},${beamBotY + 22}`}
                  fill="#E2E8F0"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                <polygon
                  points={`${beamRightX},${beamBotY} ${beamRightX - 14},${beamBotY + 22} ${beamRightX + 14},${beamBotY + 22}`}
                  fill="#E2E8F0"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
              </>
            )}

            {inputNormalized.supportCondition === 'continuous' &&
              (geometry.supportPositionsM ?? [0, L]).map((sxM, idx, arr) => {
                const sxPx = beamLeftX + (sxM / Math.max(1e-6, L)) * beamDrawW;
                const isFirst = idx === 0;
                const isLast = idx === arr.length - 1;
                const isFixedWall =
                  (isFirst && inputNormalized.leftEndFixed) ||
                  (isLast && inputNormalized.rightEndFixed);
                const labelChar = String.fromCharCode(65 + idx);
                return (
                  <g key={`sup-${idx}`}>
                    {isFixedWall ? (
                      <rect
                        x={isFirst ? sxPx - 24 : sxPx}
                        y={beamTopY - 22}
                        width={24}
                        height={beamDrawH + 44}
                        fill="url(#hatchPattern)"
                        stroke="#334155"
                        strokeWidth="1.5"
                      />
                    ) : (
                      <polygon
                        points={`${sxPx},${beamBotY} ${sxPx - 11},${beamBotY + 19} ${sxPx + 11},${beamBotY + 19}`}
                        fill="#E2E8F0"
                        stroke="#334155"
                        strokeWidth="1.5"
                      />
                    )}
                    <text
                      x={sxPx}
                      y={beamBotY + 32}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#475569"
                      fontWeight="700"
                    >
                      {labelChar}
                    </text>
                  </g>
                );
              })}

            {/* Concrete beam outline */}
            <rect
              x={beamLeftX}
              y={beamTopY}
              width={beamDrawW}
              height={beamDrawH}
              fill="#F1F5F9"
              stroke="#1E293B"
              strokeWidth="2"
            />

            {/* Stirrups */}
            {stirrupXs.map((sx, idx) => (
              <line
                key={idx}
                x1={sx}
                y1={topBarY}
                x2={sx}
                y2={botBarY}
                stroke="#0891B2"
                strokeWidth="1.2"
                opacity="0.75"
              />
            ))}

            {/* Interior support dashed vertical dividers inside beam */}
            {geometry.isContinuous &&
              (geometry.supportPositionsM ?? []).slice(1, -1).map((sxM, idx) => {
                const sxPx = beamLeftX + (sxM / Math.max(1e-6, L)) * beamDrawW;
                return (
                  <line
                    key={`div-${idx}`}
                    x1={sxPx}
                    y1={beamTopY}
                    x2={sxPx}
                    y2={beamBotY}
                    stroke="#475569"
                    strokeWidth="1.2"
                    strokeDasharray="3,2"
                  />
                );
              })}

            {/* Top steel bars with anchorage bends */}
            <path
              d={`M ${beamLeftX + 8} ${topBarY + 18} L ${beamLeftX + 8} ${topBarY} L ${beamRightX - 8} ${topBarY} L ${beamRightX - 8} ${topBarY + 18}`}
              fill="none"
              stroke="#7C3AED"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />

            {/* Bottom steel bars with anchorage bends */}
            <path
              d={`M ${beamLeftX + 8} ${botBarY - 18} L ${beamLeftX + 8} ${botBarY} L ${beamRightX - 8} ${botBarY} L ${beamRightX - 8} ${botBarY - 18}`}
              fill="none"
              stroke="#2563EB"
              strokeWidth="3.8"
              strokeLinejoin="round"
            />

            {/* Depth dimension on right */}
            <line x1={beamRightX + 44} y1={beamTopY} x2={beamRightX + 44} y2={beamBotY} stroke="#475569" strokeWidth="1" />
            <line x1={beamRightX + 38} y1={beamTopY} x2={beamRightX + 50} y2={beamTopY} stroke="#475569" strokeWidth="1" />
            <line x1={beamRightX + 38} y1={beamBotY} x2={beamRightX + 50} y2={beamBotY} stroke="#475569" strokeWidth="1" />
            <text
              x={beamRightX + 55}
              y={(beamTopY + beamBotY) / 2 + 4}
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
              fontWeight="600"
            >
              D={D}mm
            </text>

            {/* Span dimension line */}
            <line x1={beamLeftX} y1={beamBotY + 42} x2={beamRightX} y2={beamBotY + 42} stroke="#475569" strokeWidth="1.2" />
            <line x1={beamLeftX} y1={beamBotY + 36} x2={beamLeftX} y2={beamBotY + 48} stroke="#475569" strokeWidth="1.2" />
            <line x1={beamRightX} y1={beamBotY + 36} x2={beamRightX} y2={beamBotY + 48} stroke="#475569" strokeWidth="1.2" />
            {geometry.isContinuous &&
              geometry.spans.map((sp) => {
                const x1 = beamLeftX + (sp.startXM / Math.max(1e-6, L)) * beamDrawW;
                const x2 = beamLeftX + (sp.endXM / Math.max(1e-6, L)) * beamDrawW;
                return (
                  <g key={`dim-${sp.index}`}>
                    <line x1={x2} y1={beamBotY + 36} x2={x2} y2={beamBotY + 48} stroke="#475569" strokeWidth="1.2" />
                    <text
                      x={(x1 + x2) / 2}
                      y={beamBotY + 56}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#0F172A"
                      fontWeight="600"
                    >
                      L{sp.index + 1}={sp.effectiveSpanM.toFixed(2)}m
                    </text>
                  </g>
                );
              })}
            {!geometry.isContinuous && (
              <text
                x={(beamLeftX + beamRightX) / 2}
                y={beamBotY + 58}
                textAnchor="middle"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
                fill="#0F172A"
                fontWeight="600"
              >
                Effective Span L_eff = {L.toFixed(3)} m (Clear L0 = {geometry.clearSpanM.toFixed(2)} m)
              </text>
            )}

            {/* Callouts below */}
            <g transform="translate(24, 286)">
              <line x1="0" y1="-4" x2="18" y2="-4" stroke="#7C3AED" strokeWidth="3.2" />
              <text x="24" y="0" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                Top: {topBars.label}
              </text>

              <line x1="275" y1="-4" x2="293" y2="-4" stroke="#2563EB" strokeWidth="3.8" />
              <text x="299" y="0" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                Bottom: {botBars.label}
              </text>

              <line x1="560" y1="-4" x2="578" y2="-4" stroke="#0891B2" strokeWidth="2" />
              <text x="584" y="0" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                {shear.stirrupLabel}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Cross-Sectional View Drawing */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Cross-Sectional Beam Drawing
            </h3>
            <p className="text-xs text-slate-500">
              {b} mm × {D} mm · Cover {cover} mm · d = {geometry.effectiveDepthMm} mm
            </p>
          </div>
          {showExportButtons && (
            <button
              type="button"
              onClick={() => downloadSvg(crossSvgRef.current, `${inputNormalized.beamLabel || 'beam'}_cross_section.svg`)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export SVG</span>
            </button>
          )}
        </div>

        <div className="border border-slate-200 rounded-lg bg-[#FAFBFD] overflow-hidden">
          <svg
            ref={crossSvgRef}
            id="beamx-cross-section-svg"
            viewBox="0 0 380 340"
            className="w-full h-auto block"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect width="380" height="340" fill="#FAFBFD" />

            {/* Top dimension (Width b) */}
            <line x1={secX} y1={28} x2={secX + secW} y2={28} stroke="#475569" strokeWidth="1.2" />
            <line x1={secX} y1={22} x2={secX} y2={34} stroke="#475569" strokeWidth="1.2" />
            <line x1={secX + secW} y1={22} x2={secX + secW} y2={34} stroke="#475569" strokeWidth="1.2" />
            <text
              x={secX + secW / 2}
              y={20}
              textAnchor="middle"
              fontSize="11.5"
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
              fontWeight="600"
            >
              b = {b} mm
            </text>

            {/* Right dimension (Depth D) */}
            <line x1={secX + secW + 20} y1={secY} x2={secX + secW + 20} y2={secY + secH} stroke="#475569" strokeWidth="1.2" />
            <line x1={secX + secW + 14} y1={secY} x2={secX + secW + 26} y2={secY} stroke="#475569" strokeWidth="1.2" />
            <line x1={secX + secW + 14} y1={secY + secH} x2={secX + secW + 26} y2={secY + secH} stroke="#475569" strokeWidth="1.2" />
            <text
              x={secX + secW + 30}
              y={secY + secH / 2 + 4}
              fontSize="11.5"
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
              fontWeight="600"
            >
              D = {D} mm
            </text>

            {/* Effective depth d dimension on left */}
            {botCircles.length > 0 && (
              <>
                <line
                  x1={secX - 20}
                  y1={secY}
                  x2={secX - 20}
                  y2={botCircles[0].cy}
                  stroke="#2563EB"
                  strokeWidth="1.2"
                  strokeDasharray="3,2"
                />
                <line x1={secX - 25} y1={secY} x2={secX - 15} y2={secY} stroke="#2563EB" strokeWidth="1.2" />
                <line
                  x1={secX - 25}
                  y1={botCircles[0].cy}
                  x2={secX - 15}
                  y2={botCircles[0].cy}
                  stroke="#2563EB"
                  strokeWidth="1.2"
                />
                <text
                  x={secX - 28}
                  y={(secY + botCircles[0].cy) / 2 + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#1D4ED8"
                  fontWeight="600"
                >
                  d={geometry.effectiveDepthMm}
                </text>
              </>
            )}

            {/* Concrete Section */}
            <rect
              x={secX}
              y={secY}
              width={secW}
              height={secH}
              fill="#E2E8F0"
              fillOpacity="0.45"
              stroke="#0F172A"
              strokeWidth="2.2"
            />

            {/* Outer Stirrup Loop */}
            <rect
              x={secX + secCover}
              y={secY + secCover}
              width={secW - 2 * secCover}
              height={secH - 2 * secCover}
              rx={Math.max(4, secCover * 0.4)}
              fill="none"
              stroke="#0891B2"
              strokeWidth={Math.max(2, secSv)}
            />

            {/* Inner 4-legged stirrup tie if 4 legs */}
            {shear.stirrupLegs >= 4 && (
              <rect
                x={secX + secW * 0.3}
                y={secY + secCover + 1}
                width={secW * 0.4}
                height={secH - 2 * secCover - 2}
                rx={3}
                fill="none"
                stroke="#0891B2"
                strokeWidth={Math.max(1.5, secSv * 0.85)}
                strokeDasharray="4,2"
              />
            )}

            {/* Top Steel Bars */}
            {topCircles.map((c, idx) => (
              <circle
                key={`t-${idx}`}
                cx={c.cx}
                cy={c.cy}
                r={c.r}
                fill="#7C3AED"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            ))}

            {/* Bottom Steel Bars */}
            {botCircles.map((c, idx) => (
              <circle
                key={`b-${idx}`}
                cx={c.cx}
                cy={c.cy}
                r={c.r}
                fill="#2563EB"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            ))}

            {/* Legend & Bar Details below */}
            <g transform="translate(24, 286)">
              <circle cx="6" cy="-4" r="5" fill="#7C3AED" />
              <text x="18" y="0" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                Top: {topBars.label} ({topBars.areaProvidedMm2.toFixed(0)} mm²)
              </text>

              <circle cx="6" cy="16" r="5.5" fill="#2563EB" />
              <text x="18" y="20" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                Bottom: {botBars.label} ({botBars.areaProvidedMm2.toFixed(0)} mm²)
              </text>

              <rect x="1" y="31" width="10" height="10" rx="2" fill="none" stroke="#0891B2" strokeWidth="2" />
              <text x="18" y="40" fontSize="11" fontFamily="DM Sans, sans-serif" fill="#1E293B" fontWeight="600">
                Stirrups: {shear.stirrupLabel} · Cover: {cover} mm
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}

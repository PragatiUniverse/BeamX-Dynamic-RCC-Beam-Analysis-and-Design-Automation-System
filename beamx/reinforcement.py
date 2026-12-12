import math

STANDARD_BAR_DIAS_MM = [10, 12, 16, 20, 25, 32]


def bar_area_mm2(dia_mm: float) -> float:
    return math.pi * dia_mm * dia_mm / 4.0


def select_reinforcement_bars(
    required_area_mm2: float,
    beam_width_mm: float,
    clear_cover_mm: float,
    stirrup_dia_mm: float,
    aggregate_size_mm: float,
    min_bars: int = 2,
    is_hanger: bool = False,
) -> dict:
    available_w = beam_width_mm - 2.0 * clear_cover_mm - 2.0 * stirrup_dia_mm
    if is_hanger:
        dia = 12 if beam_width_mm >= 300 else 10
        count = 2
        area = count * bar_area_mm2(dia)
        min_req = max(float(dia), aggregate_size_mm + 5.0, 25.0)
        clear_sp = available_w - count * dia
        return {
            "barDiaMm": dia,
            "barCount": count,
            "layers": 1,
            "barsPerLayer": [count],
            "areaProvidedMm2": round(area, 1),
            "clearSpacingMm": round(clear_sp, 1),
            "minRequiredSpacingMm": min_req,
            "spacingOk": clear_sp >= min_req,
            "label": f"{count} - Ø{dia} mm (Hanger Bars)",
        }

    candidates = []
    for dia in STANDARD_BAR_DIAS_MM:
        single = bar_area_mm2(dia)
        min_req = max(float(dia), aggregate_size_mm + 5.0, 25.0)
        exact = max(min_bars, math.ceil(required_area_mm2 / single))
        for extra in (0, 1, 2):
            count = exact + extra
            if count > 12:
                continue
            max_per_layer = max(1, math.floor((available_w + min_req) / (dia + min_req)))
            layers = 1
            bars_per_layer = [count]
            clear_sp = (available_w - count * dia) / (count - 1) if count > 1 else available_w - dia
            if count > max_per_layer:
                layers = math.ceil(count / max_per_layer)
                if layers > 2:
                    continue
                l1 = math.ceil(count / 2)
                l2 = count - l1
                if l1 > max_per_layer or l2 < 2:
                    continue
                bars_per_layer = [l1, l2]
                clear_sp = (available_w - l1 * dia) / (l1 - 1)
            area = count * single
            if area < required_area_mm2 - 1e-6:
                continue
            spacing_ok = clear_sp >= min_req
            excess = (area - required_area_mm2) / max(1.0, required_area_mm2)
            score = excess + (0.35 if dia == 10 and required_area_mm2 > 450 else 0.0) + (layers - 1) * 0.4 + (0.0 if spacing_ok else 10.0)
            candidates.append((score, dia, count, layers, bars_per_layer, area, clear_sp, min_req, spacing_ok))

    if candidates:
        candidates.sort(key=lambda x: x[0])
        _, dia, count, layers, bpl, area, csp, min_req, sok = candidates[0]
        return {
            "barDiaMm": dia,
            "barCount": count,
            "layers": layers,
            "barsPerLayer": bpl,
            "areaProvidedMm2": round(area, 1),
            "clearSpacingMm": round(csp, 1),
            "minRequiredSpacingMm": min_req,
            "spacingOk": sok,
            "label": f"{count} - Ø{dia} mm" if layers == 1 else f"{count} - Ø{dia} mm ({bpl[0]} + {bpl[1]} in 2 layers)",
        }

    dia = 32
    count = max(2, math.ceil(required_area_mm2 / bar_area_mm2(dia)))
    min_req = max(float(dia), aggregate_size_mm + 5.0, 25.0)
    csp = (available_w - count * dia) / max(1, count - 1)
    return {
        "barDiaMm": dia,
        "barCount": count,
        "layers": 2 if count > 4 else 1,
        "barsPerLayer": [math.ceil(count / 2), math.floor(count / 2)] if count > 4 else [count],
        "areaProvidedMm2": round(count * bar_area_mm2(dia), 1),
        "clearSpacingMm": round(csp, 1),
        "minRequiredSpacingMm": min_req,
        "spacingOk": csp >= min_req,
        "label": f"{count} - Ø{dia} mm",
    }

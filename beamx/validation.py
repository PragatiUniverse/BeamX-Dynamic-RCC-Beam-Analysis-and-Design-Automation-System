CONCRETE_PROPERTIES = {
    "M20": {"fck": 20.0, "tau_c_max": 2.8, "tau_bd_plain": 1.2},
    "M25": {"fck": 25.0, "tau_c_max": 3.1, "tau_bd_plain": 1.4},
    "M30": {"fck": 30.0, "tau_c_max": 3.5, "tau_bd_plain": 1.5},
    "M35": {"fck": 35.0, "tau_c_max": 3.7, "tau_bd_plain": 1.7},
    "M40": {"fck": 40.0, "tau_c_max": 4.0, "tau_bd_plain": 1.9},
}

STEEL_PROPERTIES = {
    "Fe415": {"fy": 415.0, "xu_max_by_d": 0.48, "es": 200000.0},
    "Fe500": {"fy": 500.0, "xu_max_by_d": 0.46, "es": 200000.0},
}


def validate_beam_input(data: dict) -> list[str]:
    errors: list[str] = []
    support_cond = data.get("supportCondition", "simply_supported")
    if support_cond not in ("simply_supported", "cantilever", "fixed_ended", "continuous"):
        errors.append("Invalid support condition.")

    span = float(data.get("clearSpanM", 0))
    max_point_x = span

    if support_cond == "continuous":
        spans = data.get("continuousSpans", [])
        if not isinstance(spans, list) or not (2 <= len(spans) <= 6):
            errors.append("Continuous beam must have between 2 and 6 spans.")
        else:
            total_span = 0.0
            for idx, sp in enumerate(spans):
                s_len = float(sp.get("clearSpanM", 0))
                if not (0.5 <= s_len <= 25.0):
                    errors.append(f"Span #{idx + 1} clear length must be between 0.5 m and 25.0 m.")
                if float(sp.get("liveLoadKnM", 0)) < 0:
                    errors.append(f"Span #{idx + 1} live load cannot be negative.")
                if float(sp.get("additionalDeadLoadKnM", 0)) < 0:
                    errors.append(f"Span #{idx + 1} dead load cannot be negative.")
                total_span += s_len
            max_point_x = total_span

        int_w = float(data.get("intermediateSupportWidthMm", 300))
        if not (100 <= int_w <= 1500):
            errors.append("Intermediate support width must be between 100 mm and 1500 mm.")

        redist = float(data.get("momentRedistributionPercent", 0))
        if not (0 <= redist <= 30):
            errors.append("Moment redistribution percentage must be between 0% and 30% per IS 456:2000 Cl. 37.1.1.")
    else:
        if not (0.3 < span <= 30.0):
            errors.append("Clear span must be between 0.3 m and 30.0 m.")

    bs_left = float(data.get("supportWidthLeftMm", 0))
    bs_right = float(data.get("supportWidthRightMm", 0))
    if not (100 <= bs_left <= 1500):
        errors.append("Left support width must be between 100 mm and 1500 mm.")
    if support_cond != "cantilever" and not (100 <= bs_right <= 1500):
        errors.append("Right support width must be between 100 mm and 1500 mm.")

    cover = float(data.get("clearCoverMm", 0))
    if not (15 <= cover <= 75):
        errors.append("Clear cover must be between 15 mm and 75 mm.")

    if data.get("concreteGrade") not in CONCRETE_PROPERTIES:
        errors.append("Concrete grade must be M20, M25, M30, M35, or M40.")
    if data.get("steelGrade") not in STEEL_PROPERTIES:
        errors.append("Steel grade must be Fe415 or Fe500.")

    if data.get("sizingMode", "auto") == "manual":
        b = float(data.get("beamWidthMm", 0))
        d_tot = float(data.get("overallDepthMm", 0))
        if not (150 <= b <= 1500):
            errors.append("Manual beam width must be between 150 mm and 1500 mm.")
        if not (200 <= d_tot <= 2500):
            errors.append("Manual overall depth must be between 200 mm and 2500 mm.")
        if d_tot - cover - 30 <= 80:
            errors.append("Overall depth is too small relative to clear cover.")

    for i, pl in enumerate(data.get("pointLoads", [])):
        mag = float(pl.get("magnitudeKn", 0))
        pos = float(pl.get("positionM", 0))
        if not (0 <= mag <= 2000):
            errors.append(f"Point load #{i + 1} magnitude must be between 0 and 2000 kN.")
        if not (0 <= pos <= max_point_x + 1.0):
            errors.append(f"Point load #{i + 1} position must lie along the beam span.")

    return errors

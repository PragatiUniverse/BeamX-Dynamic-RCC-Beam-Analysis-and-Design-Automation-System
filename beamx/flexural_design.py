import math
from .reinforcement import select_reinforcement_bars


def get_compression_steel_stress_mpa(steel_grade: str, strain_sc: float) -> float:
    eps = max(0.0, strain_sc)
    es = 200000.0
    if steel_grade == "Fe415":
        pts = [
            (0.00144, 288.7),
            (0.00163, 306.7),
            (0.00192, 324.8),
            (0.00241, 342.8),
            (0.00276, 351.8),
            (0.00380, 360.9),
        ]
        if eps <= pts[0][0]:
            return min(288.7, eps * es)
        for i in range(1, len(pts)):
            if eps <= pts[i][0]:
                e0, s0 = pts[i - 1]
                e1, s1 = pts[i]
                return s0 + ((eps - e0) / (e1 - e0)) * (s1 - s0)
        return 360.9

    pts = [
        (0.00174, 347.8),
        (0.00195, 369.6),
        (0.00226, 391.3),
        (0.00277, 413.0),
        (0.00312, 423.9),
        (0.00417, 434.8),
    ]
    if eps <= pts[0][0]:
        return min(347.8, eps * es)
    for i in range(1, len(pts)):
        if eps <= pts[i][0]:
            e0, s0 = pts[i - 1]
            e1, s1 = pts[i]
            return s0 + ((eps - e0) / (e1 - e0)) * (s1 - s0)
    return 434.8


def design_flexural_zone(
    zone_name: str,
    design_moment_knm: float,
    geometry: dict,
    fck_mpa: float,
    fy_mpa: float,
    xu_max_by_d: float,
    steel_grade: str,
    data: dict,
    stirrup_dia_mm: float = 8.0,
) -> dict:
    b = geometry["beamWidthMm"]
    d_tot = geometry["overallDepthMm"]
    d = geometry["effectiveDepthMm"]
    d_prime = geometry["topEffectiveCoverMm"]
    xu_max = xu_max_by_d * d

    mu_lim_nmm = 0.36 * xu_max_by_d * (1.0 - 0.42 * xu_max_by_d) * fck_mpa * b * d * d
    mu_lim_knm = mu_lim_nmm / 1e6

    mu_abs_knm = max(0.0, abs(design_moment_knm))
    mu_nmm = mu_abs_knm * 1e6

    ast_min = (0.85 * b * d) / fy_mpa
    ast_max = 0.04 * b * d_tot

    req_comp = mu_abs_knm > mu_lim_knm
    pref = data.get("reinforcementPreference", "auto")
    use_doubly = pref == "doubly" or (pref == "auto" and req_comp)

    fsc_mpa = 0.0
    if not req_comp:
        term = max(0.0, 1.0 - (4.6 * mu_nmm) / (fck_mpa * b * d * d))
        ast_calc = ((0.5 * fck_mpa) / fy_mpa) * (1.0 - math.sqrt(term)) * b * d
        ast_req = max(ast_calc, ast_min)
        asc_req = ast_min * 0.5 if pref == "doubly" else 0.0
    else:
        mu2_nmm = mu_nmm - mu_lim_nmm
        ast1 = (0.36 * fck_mpa * b * xu_max) / (0.87 * fy_mpa)
        strain_sc = 0.0035 * (1.0 - d_prime / xu_max)
        fsc_mpa = get_compression_steel_stress_mpa(steel_grade, strain_sc)
        net_fsc = max(50.0, fsc_mpa - 0.447 * fck_mpa)
        asc_req = mu2_nmm / (net_fsc * max(40.0, d - d_prime))
        ast2 = (asc_req * net_fsc) / (0.87 * fy_mpa)
        ast_req = max(ast1 + ast2, ast_min)

    cover = float(data.get("clearCoverMm", 25.0))
    agg = float(data.get("aggregateSizeMm", 20.0))

    main_bars = select_reinforcement_bars(ast_req, b, cover, stirrup_dia_mm, agg, min_bars=2, is_hanger=False)
    comp_bars = (
        select_reinforcement_bars(asc_req, b, cover, stirrup_dia_mm, agg, min_bars=2, is_hanger=False)
        if asc_req > 0 and use_doubly
        else select_reinforcement_bars(0.0, b, cover, stirrup_dia_mm, agg, min_bars=2, is_hanger=True)
    )

    ast_prov = main_bars["areaProvidedMm2"]
    asc_prov = comp_bars["areaProvidedMm2"] if (asc_req > 0 and use_doubly) else 0.0

    if asc_prov == 0.0:
        xu = (0.87 * fy_mpa * ast_prov) / (0.36 * fck_mpa * b)
        if xu > xu_max + 0.5:
            classification = "Over-Reinforced"
            mu_cap = mu_lim_knm
        elif abs(xu - xu_max) <= 0.5:
            classification = "Balanced"
            mu_cap = (0.87 * fy_mpa * ast_prov * (d - 0.42 * xu)) / 1e6
        else:
            classification = "Under-Reinforced"
            mu_cap = (0.87 * fy_mpa * ast_prov * (d - 0.42 * xu)) / 1e6
    else:
        net_fsc = max(50.0, fsc_mpa - 0.447 * fck_mpa)
        f_net = 0.87 * fy_mpa * ast_prov - asc_prov * net_fsc
        xu = max(d_prime, f_net / (0.36 * fck_mpa * b))
        if xu > xu_max + 0.5:
            classification = "Over-Reinforced"
            mu_cap = (0.36 * fck_mpa * b * xu_max * (d - 0.42 * xu_max) + asc_prov * net_fsc * (d - d_prime)) / 1e6
        else:
            classification = "Balanced" if abs(xu - xu_max) <= 0.5 else "Under-Reinforced"
            mu_cap = (0.36 * fck_mpa * b * xu * (d - 0.42 * xu) + asc_prov * net_fsc * (d - d_prime)) / 1e6

    flexure_ok = (
        not (req_comp and pref == "singly")
        and ast_min <= ast_prov <= ast_max
        and asc_prov <= ast_max
        and mu_cap >= mu_abs_knm - 0.05
        and classification != "Over-Reinforced"
    )

    return {
        "zoneName": zone_name,
        "designMomentKnm": round(mu_abs_knm, 2),
        "muLimKnm": round(mu_lim_knm, 2),
        "requiresCompressionSteel": req_comp,
        "isDoublyReinforced": asc_prov > 0,
        "sectionClassification": classification,
        "xuMm": round(xu, 1),
        "xuMaxMm": round(xu_max, 1),
        "astRequiredMm2": round(ast_req, 1),
        "ascRequiredMm2": round(asc_req, 1),
        "astMinMm2": round(ast_min, 1),
        "astMaxMm2": round(ast_max, 1),
        "astProvidedMm2": round(ast_prov, 1),
        "ascProvidedMm2": round(asc_prov, 1),
        "momentCapacityKnm": round(mu_cap, 2),
        "mainBars": main_bars,
        "compBars": comp_bars,
        "flexureOk": flexure_ok,
    }

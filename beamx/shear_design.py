import math
from .reinforcement import bar_area_mm2


def compute_design_concrete_shear_strength_mpa(fck_mpa: float, pt_percent: float) -> float:
    pt = min(3.0, max(0.15, pt_percent))
    beta = max(1.0, (0.8 * fck_mpa) / (6.89 * pt))
    tau_c = (0.85 * math.sqrt(0.8 * fck_mpa) * (math.sqrt(1.0 + 5.0 * beta) - 1.0)) / (6.0 * beta)
    return round(tau_c, 3)


def design_shear(
    data: dict,
    geometry: dict,
    loads: dict,
    sfd_bmd: dict,
    ast_provided_mm2: float,
    fck_mpa: float,
    fy_mpa: float,
    tau_c_max_mpa: float,
) -> dict:
    b = geometry["beamWidthMm"]
    d = geometry["effectiveDepthMm"]
    l_eff = geometry["effectiveSpanM"]
    max_shear = max(abs(sfd_bmd["maxPositiveShearKn"]), abs(sfd_bmd["maxNegativeShearKn"]))

    crit_shear = max_shear
    cond = data.get("supportCondition", "simply_supported")
    if cond != "cantilever":
        d_m = d / 1000.0
        int_w = float(data.get("intermediateSupportWidthMm", 300.0))
        spans = geometry.get("spans", [])
        n_spans = len(spans)

        def interp_v(xt: float) -> float:
            idx = min(range(len(sfd_bmd["xM"])), key=lambda i: abs(sfd_bmd["xM"][i] - xt))
            return abs(sfd_bmd["shearFactoredKn"][idx])

        def peak_near(x_target: float) -> float:
            best = 0.0
            for x_pt, v_pt in zip(sfd_bmd["xM"], sfd_bmd["shearFactoredKn"]):
                if abs(x_pt - x_target) <= 0.04:
                    best = max(best, abs(v_pt))
            return best if best > 0 else interp_v(x_target)

        crit_shear = 0.0
        for s_idx, sp in enumerate(spans):
            sl = sp["effectiveSpanM"]
            bs_l = float(data.get("supportWidthLeftMm", 230.0)) if s_idx == 0 else int_w
            bs_r = float(data.get("supportWidthRightMm", 230.0)) if s_idx == n_spans - 1 else int_w
            crit_l = min(sp["startXM"] + sl * 0.4, sp["startXM"] + min(sl * 0.25, bs_l / 2000.0) + d_m)
            crit_r = max(sp["endXM"] - sl * 0.4, sp["endXM"] - min(sl * 0.25, bs_r / 2000.0) - d_m)

            has_pl_l = any(sp["startXM"] - 0.01 <= p["clampedPositionM"] <= crit_l + 0.01 for p in loads["pointLoadsNormalized"])
            has_pl_r = any(crit_r - 0.01 <= p["clampedPositionM"] <= sp["endXM"] + 0.01 for p in loads["pointLoadsNormalized"])

            v_l = peak_near(sp["startXM"] + 0.005) if has_pl_l else interp_v(crit_l)
            v_r = peak_near(sp["endXM"] - 0.005) if has_pl_r else interp_v(crit_r)
            crit_shear = max(crit_shear, v_l, v_r)

    tau_v = (crit_shear * 1000.0) / (b * d)
    pt = (100.0 * ast_provided_mm2) / (b * d)
    tau_c = compute_design_concrete_shear_strength_mpa(fck_mpa, pt)
    fy_shear = min(fy_mpa, 415.0)
    vc_kn = (tau_c * b * d) / 1000.0
    vus_kn = max(0.0, crit_shear - vc_kn)
    code_max_sp = min(0.75 * d, 300.0)

    pref = data.get("stirrupDiaPreference", "auto")
    dia_list = [8, 10, 12] if pref == "auto" else [int(pref)]

    chosen_dia, chosen_legs, provided_sp = dia_list[0], (4 if b >= 450 else 2), 150
    calc_sp, min_sp = code_max_sp, code_max_sp

    for legs in ([4, 2] if b >= 450 else [2, 4]):
        done = False
        for dia in dia_list:
            asv = legs * bar_area_mm2(dia)
            sv_min = (0.87 * fy_shear * asv) / (0.4 * b)
            sv_calc = (0.87 * fy_shear * asv * d) / (vus_kn * 1000.0) if vus_kn > 0.01 else code_max_sp
            gov = min(sv_calc, sv_min, code_max_sp)
            rounded = max(50, int(gov // 10) * 10)
            chosen_dia, chosen_legs, calc_sp, min_sp, provided_sp = dia, legs, sv_calc, sv_min, rounded
            if rounded >= 100:
                done = True
                break
        if done:
            break

    status = "SAFE"
    if tau_v > tau_c_max_mpa:
        status = "UNSAFE"
    elif provided_sp < 75:
        status = "REQUIRES REVISION"

    return {
        "maxShearFactoredKn": round(max_shear, 2),
        "criticalShearFactoredKn": round(crit_shear, 2),
        "nominalShearStressMpa": round(tau_v, 3),
        "tauCMaxMpa": tau_c_max_mpa,
        "ptPercent": round(pt, 3),
        "tauCMpa": tau_c,
        "vusKn": round(vus_kn, 2),
        "stirrupDiaMm": chosen_dia,
        "stirrupLegs": chosen_legs,
        "calculatedSpacingMm": round(calc_sp, 1),
        "minReinfMaxSpacingMm": round(min_sp, 1),
        "codeMaxSpacingMm": round(code_max_sp, 1),
        "providedSpacingMm": provided_sp,
        "stirrupLabel": f"{chosen_legs}L - Ø{chosen_dia} mm @ {provided_sp} mm c/c",
        "shearStatus": status,
    }

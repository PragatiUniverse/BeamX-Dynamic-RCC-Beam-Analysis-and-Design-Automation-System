import math
from .load_analysis import (
    elastic_ei_deflection,
    evaluate_continuous_elastic_ei_deflection,
    solve_continuous_beam,
)


def compute_deflection_analysis(
    data: dict,
    geometry: dict,
    loads: dict,
    sfd_bmd: dict,
    ast_provided_mm2: float,
    ast_required_mm2: float,
    asc_provided_mm2: float,
    fck_mpa: float,
    fy_mpa: float,
    ec_mpa: float,
    es_mpa: float,
    fcr_mpa: float,
) -> dict:
    b = geometry["beamWidthMm"]
    d_tot = geometry["overallDepthMm"]
    d = geometry["effectiveDepthMm"]
    d_prime = geometry["topEffectiveCoverMm"]
    l_eff = geometry["governingSpanM"]
    l_tot = geometry["totalEffectiveLengthM"]
    l_mm = l_eff * 1000.0
    cond = data.get("supportCondition", "simply_supported")

    i_gr = (b * (d_tot**3)) / 12.0
    m_r_knm = (fcr_mpa * i_gr) / ((d_tot / 2.0) * 1e6)
    max_ser_m = max((abs(v) for v in sfd_bmd["momentServiceKnm"]), default=0.0)
    m = es_mpa / ec_mpa

    a_q = 0.5 * b
    b_q = (m - 1.0) * asc_provided_mm2 + m * ast_provided_mm2
    c_q = -((m - 1.0) * asc_provided_mm2 * d_prime + m * ast_provided_mm2 * d)
    xc = (-b_q + math.sqrt(max(0.0, b_q * b_q - 4.0 * a_q * c_q))) / (2.0 * a_q)
    i_cr = (
        (b * (xc**3)) / 3.0
        + m * ast_provided_mm2 * ((d - xc) ** 2)
        + (m - 1.0) * asc_provided_mm2 * (max(0.0, xc - d_prime) ** 2)
    )

    i_eff = i_gr
    if max_ser_m > m_r_knm and max_ser_m > 0.01:
        z = d - xc / 3.0
        denom = 1.2 - (m_r_knm / max_ser_m) * (z / d) * (1.0 - xc / d)
        i_eff = min(i_gr, max(i_cr, i_cr / max(0.15, denom)))

    ec_ieff = ec_mpa * i_eff
    ser_pts = [(p["serviceKn"], p["clampedPositionM"]) for p in loads["pointLoadsNormalized"]]
    reac = sfd_bmd["reactions"]

    cont_ser_sol = None
    if geometry["isContinuous"]:
        cont_ser_sol = solve_continuous_beam(
            geometry,
            [s["serviceUdlKnM"] for s in geometry["spans"]],
            ser_pts,
            bool(data.get("leftEndFixed", False)),
            bool(data.get("rightEndFixed", False)),
            0.0,
        )

    max_imm, max_loc = 0.0, 0.0
    for x in sfd_bmd["xM"]:
        if cont_ser_sol is not None:
            ei_d = evaluate_continuous_elastic_ei_deflection(cont_ser_sol, x)
        else:
            ei_d = elastic_ei_deflection(cond, l_eff, x, loads["totalServiceUdlKnM"], ser_pts, reac["raServiceKn"], reac["maServiceKnm"])
        d_mm = (ei_d * 1e12) / ec_ieff
        if d_mm > max_imm:
            max_imm = d_mm
            max_loc = x

    pt = (100.0 * ast_provided_mm2) / (b * d)
    pc = (100.0 * asc_provided_mm2) / (b * d)
    diff = max(0.25, pt - pc)
    k4 = (0.72 * diff if diff <= 1.0 else 0.65 * diff) / math.sqrt(max(0.15, pt))
    psi_cs = (k4 * 0.0003) / d_tot
    k3 = 0.5 if cond == "cantilever" else (0.065 if cond == "fixed_ended" else (0.086 if geometry["isContinuous"] else 0.125))
    shrinkage_mm = k3 * psi_cs * (l_mm**2)

    theta = 1.6
    tot_ser = loads["totalServiceLoadKn"]
    sustained_ratio = 0.7
    if tot_ser > 0:
        sustained_load = (
            loads["deadLoadUdlKnM"] * l_tot
            + 0.25 * loads["liveLoadUdlKnM"] * l_tot
            + sum(p["serviceKn"] * (1.0 if p["loadType"] == "dead" else 0.25) for p in loads["pointLoadsNormalized"])
        )
        sustained_ratio = min(1.0, sustained_load / tot_ser)

    imm_sust = max_imm * sustained_ratio
    m_cr = es_mpa / (ec_mpa / (1.0 + theta))
    bc = (m_cr - 1.0) * asc_provided_mm2 + m_cr * ast_provided_mm2
    cc = -((m_cr - 1.0) * asc_provided_mm2 * d_prime + m_cr * ast_provided_mm2 * d)
    xc_cr = (-bc + math.sqrt(max(0.0, bc * bc - 4.0 * a_q * cc))) / (2.0 * a_q)
    icr_cr = (
        (b * (xc_cr**3)) / 3.0
        + m_cr * ast_provided_mm2 * ((d - xc_cr) ** 2)
        + (m_cr - 1.0) * asc_provided_mm2 * (max(0.0, xc_cr - d_prime) ** 2)
    )
    ieff_cr = i_gr
    if max_ser_m * sustained_ratio > m_r_knm and max_ser_m > 0.01:
        zc = d - xc_cr / 3.0
        dc = 1.2 - (m_r_knm / (max_ser_m * sustained_ratio)) * (zc / d) * (1.0 - xc_cr / d)
        ieff_cr = min(i_gr, max(icr_cr, icr_cr / max(0.15, dc)))

    ece_ieff = (ec_mpa / (1.0 + theta)) * ieff_cr
    if cont_ser_sol is not None:
        ei_d_peak = evaluate_continuous_elastic_ei_deflection(cont_ser_sol, max_loc)
    else:
        ei_d_peak = elastic_ei_deflection(cond, l_eff, max_loc, loads["totalServiceUdlKnM"], ser_pts, reac["raServiceKn"], reac["maServiceKnm"])
    a_icc = (ei_d_peak * sustained_ratio * 1e12) / ece_ieff
    creep_mm = max(0.0, a_icc - imm_sust)
    total_mm = max_imm + shrinkage_mm + creep_mm

    perm_total = l_mm / 250.0
    basic_ld = 7.0 if cond == "cantilever" else (26.0 if cond in ("fixed_ended", "continuous") else 20.0)
    fs = 0.58 * fy_mpa * (ast_required_mm2 / max(1.0, ast_provided_mm2))
    kt = min(2.0, max(0.7, 1.0 / (0.225 + 0.00322 * fs - 0.625 * math.log10(max(0.15, pt)))))
    kc = min(1.5, 1.0 + pc / (pc + 3.0))
    allow_ld = basic_ld * kt * kc
    actual_ld = l_mm / d

    status = "SAFE"
    if total_mm > perm_total:
        status = "UNSAFE"
    elif actual_ld > allow_ld:
        status = "REQUIRES REVISION"

    return {
        "grossInertiaMm4": i_gr,
        "crackedInertiaMm4": i_cr,
        "effectiveInertiaMm4": i_eff,
        "immediateDeflectionMm": round(max_imm, 2),
        "maxDeflectionLocationM": round(max_loc, 3),
        "shrinkageDeflectionMm": round(shrinkage_mm, 2),
        "creepDeflectionMm": round(creep_mm, 2),
        "totalLongTermDeflectionMm": round(total_mm, 2),
        "permissibleTotalMm": round(perm_total, 2),
        "actualSpanDepthRatio": round(actual_ld, 2),
        "allowableSpanDepthRatio": round(allow_ld, 2),
        "deflectionStatus": status,
    }

import math
from .deflection import compute_deflection_analysis
from .flexural_design import design_flexural_zone
from .load_analysis import compute_effective_geometry, compute_load_summary, compute_sfd_bmd
from .shear_design import design_shear
from .validation import CONCRETE_PROPERTIES, STEEL_PROPERTIES, validate_beam_input


def _evaluate_once(data: dict, width_mm: float, depth_mm: float) -> dict:
    conc = CONCRETE_PROPERTIES[data["concreteGrade"]]
    steel = STEEL_PROPERTIES[data["steelGrade"]]
    fck, fy = conc["fck"], steel["fy"]
    ec = 5000.0 * math.sqrt(fck)
    fcr = 0.7 * math.sqrt(fck)

    sv_guess = 8.0 if data.get("stirrupDiaPreference", "auto") == "auto" else float(data["stirrupDiaPreference"])
    geom = compute_effective_geometry(data, width_mm, depth_mm, sv_guess, 16.0)
    loads = compute_load_summary(data, geom)
    sfd_bmd = compute_sfd_bmd(data["supportCondition"], geom, loads, data)

    sag = design_flexural_zone(
        "Positive (Sagging)", sfd_bmd["maxPositiveMomentKnm"], geom, fck, fy, steel["xu_max_by_d"], data["steelGrade"], data, sv_guess
    ) if (sfd_bmd["maxPositiveMomentKnm"] > 0.01 or data["supportCondition"] == "simply_supported") else None

    hog = design_flexural_zone(
        "Negative (Hogging)", abs(sfd_bmd["maxNegativeMomentKnm"]), geom, fck, fy, steel["xu_max_by_d"], data["steelGrade"], data, sv_guess
    ) if (abs(sfd_bmd["maxNegativeMomentKnm"]) > 0.01 or data["supportCondition"] in ("cantilever", "fixed_ended", "continuous")) else None

    gov = hog if (hog and (not sag or hog["designMomentKnm"] > sag["designMomentKnm"])) else sag
    shear = design_shear(data, geom, loads, sfd_bmd, gov["astProvidedMm2"], fck, fy, conc["tau_c_max"])
    defl = compute_deflection_analysis(
        data, geom, loads, sfd_bmd, gov["astProvidedMm2"], gov["astRequiredMm2"], gov["ascProvidedMm2"], fck, fy, ec, steel["es"], fcr
    )

    zones = [z for z in (sag, hog) if z is not None]
    flex_ok = all(z["flexureOk"] for z in zones)
    redist_pct = sfd_bmd.get("momentRedistributionAppliedPercent", 0.0)
    redist_limit = min(steel["xu_max_by_d"], 0.6 - redist_pct / 100.0)
    actual_xu_d = gov["xuMm"] / geom["effectiveDepthMm"]
    redist_ok = redist_pct <= 0.0 or actual_xu_d <= redist_limit + 0.005

    spacing_ok = gov["mainBars"]["spacingOk"] and gov["compBars"]["spacingOk"]
    shear_ok = shear["shearStatus"] == "SAFE"
    defl_ok = defl["deflectionStatus"] == "SAFE"

    status = "SAFE"
    if not flex_ok or not redist_ok or shear["shearStatus"] == "UNSAFE" or defl["deflectionStatus"] == "UNSAFE":
        status = "UNSAFE"
    elif not spacing_ok or shear["shearStatus"] == "REQUIRES REVISION" or defl["deflectionStatus"] == "REQUIRES REVISION":
        status = "REQUIRES REVISION"

    return {
        "status": status,
        "geometry": geom,
        "loads": loads,
        "sfdBmd": sfd_bmd,
        "flexure": {"governing": gov, "sagging": sag, "hogging": hog},
        "shear": shear,
        "deflection": defl,
        "redistributionDuctilityOk": redist_ok,
    }


def calculate_beam_design(data: dict) -> dict:
    errors = validate_beam_input(data)
    if errors:
        return {"status": "NOT VERIFIED", "validationErrors": errors}

    if data.get("sizingMode", "auto") == "manual":
        res = _evaluate_once(data, float(data["beamWidthMm"]), float(data["overallDepthMm"]))
        res["validationErrors"] = []
        return res

    if data["supportCondition"] == "continuous" and data.get("continuousSpans"):
        max_span_m = max(float(s["clearSpanM"]) for s in data["continuousSpans"])
    else:
        max_span_m = float(data["clearSpanM"])

    span_mm = max_span_m * 1000.0
    divisor = 7.5 if data["supportCondition"] == "cantilever" else (13.5 if data["supportCondition"] in ("fixed_ended", "continuous") else 11.5)
    width = min(600.0, max(230.0, math.ceil(span_mm / 24.0 / 25.0) * 25.0))
    depth = max(300.0, math.ceil(span_mm / divisor / 25.0) * 25.0)
    if depth / width > 2.6:
        width = math.ceil(depth / 2.4 / 25.0) * 25.0

    best = _evaluate_once(data, width, depth)
    for _ in range(35):
        if best["status"] == "SAFE":
            break
        if not best["flexure"]["governing"]["mainBars"]["spacingOk"] and width < 550:
            width += 25.0
        elif depth < 1800:
            depth += 25.0
            if depth / width > 2.75 and width < 600:
                width += 25.0
        elif width < 750:
            width += 25.0
        else:
            break
        best = _evaluate_once(data, width, depth)

    best["validationErrors"] = []
    return best

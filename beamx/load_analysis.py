def _single_span_effective_length(
    l0: float, d_m: float, bs_left: float, bs_right: float, cond: str
) -> tuple[float, str]:
    bs_avg_m = (bs_left + bs_right) / 2000.0
    if cond == "simply_supported":
        return min(l0 + d_m, l0 + bs_avg_m), "IS 456:2000 Cl. 22.2(a)"
    if cond == "cantilever":
        return l0 + d_m / 2.0, "IS 456:2000 Cl. 22.2(c)"
    if min(bs_left, bs_right) > (l0 * 1000.0) / 12.0:
        return l0, "IS 456:2000 Cl. 22.2(b)"
    return min(l0 + d_m, l0 + bs_avg_m), "IS 456:2000 Cl. 22.2(b)"


def compute_effective_geometry(
    data: dict,
    beam_width_mm: float,
    overall_depth_mm: float,
    stirrup_dia: float = 8.0,
    main_dia: float = 16.0,
) -> dict:
    cover = float(data.get("clearCoverMm", 25.0))
    eff_depth = overall_depth_mm - cover - stirrup_dia - main_dia / 2.0
    top_eff_cover = cover + stirrup_dia + main_dia / 2.0
    d_m = eff_depth / 1000.0
    self_wt = 25.0 * (beam_width_mm / 1000.0) * (overall_depth_mm / 1000.0)
    bs_left = float(data.get("supportWidthLeftMm", 230.0))
    bs_right = float(data.get("supportWidthRightMm", 230.0))
    cond = data.get("supportCondition", "simply_supported")

    raw_spans = data.get("continuousSpans", [])
    if cond == "continuous" and isinstance(raw_spans, list) and len(raw_spans) >= 2:
        int_w = float(data.get("intermediateSupportWidthMm", 300.0))
        spans = []
        support_positions = [0.0]
        cursor = 0.0
        total_clear = 0.0
        max_span = 0.0

        for idx, sp in enumerate(raw_spans):
            s_len = float(sp["clearSpanM"])
            bl = bs_left if idx == 0 else int_w
            br = bs_right if idx == len(raw_spans) - 1 else int_w
            eff_len, _ = _single_span_effective_length(s_len, d_m, bl, br, "continuous")
            eff_len = round(eff_len, 4)
            ll = float(sp.get("liveLoadKnM", 0.0))
            adl = float(sp.get("additionalDeadLoadKnM", 0.0))
            ser_udl = self_wt + adl + ll
            start_x = round(cursor, 4)
            cursor += eff_len
            end_x = round(cursor, 4)
            spans.append({
                "index": idx,
                "clearSpanM": s_len,
                "effectiveSpanM": eff_len,
                "startXM": start_x,
                "endXM": end_x,
                "liveLoadKnM": ll,
                "additionalDeadLoadKnM": adl,
                "serviceUdlKnM": ser_udl,
                "factoredUdlKnM": 1.5 * ser_udl,
            })
            support_positions.append(end_x)
            total_clear += s_len
            max_span = max(max_span, eff_len)

        tot_len = round(cursor, 4)
        return {
            "clearSpanM": round(total_clear, 3),
            "effectiveSpanM": tot_len,
            "governingSpanM": max_span,
            "totalEffectiveLengthM": tot_len,
            "isContinuous": True,
            "spanCount": len(spans),
            "spans": spans,
            "supportPositionsM": support_positions,
            "beamWidthMm": beam_width_mm,
            "overallDepthMm": overall_depth_mm,
            "effectiveDepthMm": round(eff_depth, 1),
            "topEffectiveCoverMm": round(top_eff_cover, 1),
            "clearCoverMm": cover,
            "aggregateSizeMm": float(data.get("aggregateSizeMm", 20.0)),
            "effectiveSpanClause": "IS 456:2000 Cl. 22.2(b)",
        }

    l0 = float(data["clearSpanM"])
    l_eff, clause = _single_span_effective_length(l0, d_m, bs_left, bs_right, cond)
    l_eff = round(l_eff, 4)
    adl = float(data.get("additionalDeadLoadKnM", 0.0))
    ll = float(data.get("liveLoadKnM", 0.0))
    ser_udl = self_wt + adl + ll

    return {
        "clearSpanM": l0,
        "effectiveSpanM": l_eff,
        "governingSpanM": l_eff,
        "totalEffectiveLengthM": l_eff,
        "isContinuous": False,
        "spanCount": 1,
        "spans": [{
            "index": 0,
            "clearSpanM": l0,
            "effectiveSpanM": l_eff,
            "startXM": 0.0,
            "endXM": l_eff,
            "liveLoadKnM": ll,
            "additionalDeadLoadKnM": adl,
            "serviceUdlKnM": ser_udl,
            "factoredUdlKnM": 1.5 * ser_udl,
        }],
        "supportPositionsM": [0.0] if cond == "cantilever" else [0.0, l_eff],
        "beamWidthMm": beam_width_mm,
        "overallDepthMm": overall_depth_mm,
        "effectiveDepthMm": round(eff_depth, 1),
        "topEffectiveCoverMm": round(top_eff_cover, 1),
        "clearCoverMm": cover,
        "aggregateSizeMm": float(data.get("aggregateSizeMm", 20.0)),
        "effectiveSpanClause": clause,
    }


def compute_load_summary(data: dict, geometry: dict) -> dict:
    b_m = geometry["beamWidthMm"] / 1000.0
    d_m = geometry["overallDepthMm"] / 1000.0
    self_wt = 25.0 * b_m * d_m
    tot_len = max(1e-6, geometry["totalEffectiveLengthM"])

    if geometry["isContinuous"]:
        adl = sum(sp["additionalDeadLoadKnM"] * sp["effectiveSpanM"] for sp in geometry["spans"]) / tot_len
        ll = sum(sp["liveLoadKnM"] * sp["effectiveSpanM"] for sp in geometry["spans"]) / tot_len
    else:
        adl = float(data.get("additionalDeadLoadKnM", 0.0))
        ll = float(data.get("liveLoadKnM", 0.0))

    dl_udl = self_wt + adl
    ser_udl = dl_udl + ll
    fac_udl = 1.5 * ser_udl

    pts = []
    for pl in data.get("pointLoads", []):
        mag = float(pl.get("magnitudeKn", 0.0))
        if mag > 0:
            pos = max(0.0, min(tot_len, float(pl.get("positionM", 0.0))))
            pts.append({
                "id": pl.get("id", ""),
                "loadType": pl.get("loadType", "live"),
                "serviceKn": mag,
                "factoredKn": 1.5 * mag,
                "clampedPositionM": pos,
            })
    pts.sort(key=lambda x: x["clampedPositionM"])

    tot_ser_pt = sum(p["serviceKn"] for p in pts)
    tot_fac_pt = sum(p["factoredKn"] for p in pts)
    tot_ser_udl_load = sum(sp["serviceUdlKnM"] * sp["effectiveSpanM"] for sp in geometry["spans"])
    tot_fac_udl_load = sum(sp["factoredUdlKnM"] * sp["effectiveSpanM"] for sp in geometry["spans"])

    return {
        "selfWeightKnM": self_wt,
        "deadLoadUdlKnM": dl_udl,
        "liveLoadUdlKnM": ll,
        "totalServiceUdlKnM": ser_udl,
        "factoredUdlKnM": fac_udl,
        "totalServicePointLoadKn": tot_ser_pt,
        "totalFactoredPointLoadKn": tot_fac_pt,
        "totalServiceLoadKn": tot_ser_udl_load + tot_ser_pt,
        "totalFactoredLoadKn": tot_fac_udl_load + tot_fac_pt,
        "pointLoadsNormalized": pts,
    }


def _solve_linear_system(a_mat: list[list[float]], b_vec: list[float]) -> list[float]:
    n = len(b_vec)
    m = [list(a_mat[i]) + [b_vec[i]] for i in range(n)]
    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(m[r][col]))
        if pivot_row != col:
            m[col], m[pivot_row] = m[pivot_row], m[col]
        pivot = m[col][col]
        if abs(pivot) < 1e-12:
            continue
        for r in range(col + 1, n):
            factor = m[r][col] / pivot
            for c in range(col, n + 1):
                m[r][c] -= factor * m[col][c]

    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        s = m[i][n] - sum(m[i][j] * x[j] for j in range(i + 1, n))
        x[i] = s / m[i][i] if abs(m[i][i]) > 1e-12 else 0.0
    return x


def solve_continuous_beam(
    geometry: dict,
    span_udls: list[float],
    point_loads: list[tuple[float, float]],
    left_end_fixed: bool = False,
    right_end_fixed: bool = False,
    redistribution_fraction: float = 0.0,
) -> dict:
    spans = geometry["spans"]
    n_spans = len(spans)
    n_nodes = n_spans + 1

    span_points: list[list[tuple[float, float]]] = [[] for _ in range(n_spans)]
    for p, x_glob in point_loads:
        assigned = n_spans - 1
        for j, sp in enumerate(spans):
            if x_glob <= sp["endXM"] + 1e-6:
                assigned = j
                break
        local_a = max(0.0, min(spans[assigned]["effectiveSpanM"], x_glob - spans[assigned]["startXM"]))
        span_points[assigned].append((p, local_a))

    k_mat = [[0.0] * n_nodes for _ in range(n_nodes)]
    f_vec = [0.0] * n_nodes
    fem_l = [0.0] * n_spans
    fem_r = [0.0] * n_spans

    for j in range(n_spans):
        l_j = spans[j]["effectiveSpanM"]
        w_j = span_udls[j]
        k_mat[j][j] += 4.0 / l_j
        k_mat[j][j + 1] += 2.0 / l_j
        k_mat[j + 1][j] += 2.0 / l_j
        k_mat[j + 1][j + 1] += 4.0 / l_j

        ml = -(w_j * l_j * l_j) / 12.0
        mr = -(w_j * l_j * l_j) / 12.0
        for p, a in span_points[j]:
            b = l_j - a
            ml -= (p * a * b * b) / (l_j * l_j)
            mr -= (p * a * a * b) / (l_j * l_j)
        fem_l[j] = ml
        fem_r[j] = mr
        f_vec[j] += ml
        f_vec[j + 1] -= mr

    if left_end_fixed:
        for c in range(n_nodes):
            k_mat[0][c] = 0.0
        for r in range(n_nodes):
            k_mat[r][0] = 0.0
        k_mat[0][0] = 1.0
        f_vec[0] = 0.0

    if right_end_fixed:
        last = n_nodes - 1
        for c in range(n_nodes):
            k_mat[last][c] = 0.0
        for r in range(n_nodes):
            k_mat[r][last] = 0.0
        k_mat[last][last] = 1.0
        f_vec[last] = 0.0

    ei_thetas = _solve_linear_system(k_mat, f_vec)
    node_el_m = [0.0] * n_nodes
    for j in range(n_spans):
        l_j = spans[j]["effectiveSpanM"]
        ml = fem_l[j] - (4.0 * ei_thetas[j] + 2.0 * ei_thetas[j + 1]) / l_j
        mr = fem_r[j] + (2.0 * ei_thetas[j] + 4.0 * ei_thetas[j + 1]) / l_j
        if j == 0:
            node_el_m[0] = 0.0 if abs(ml) < 1e-7 else ml
        node_el_m[j + 1] = 0.0 if abs(mr) < 1e-7 else mr

    node_red_m = [
        m * (1.0 - redistribution_fraction) if (m < -1e-6 and redistribution_fraction > 0.0) else m
        for m in node_el_m
    ]

    solved_spans = []
    node_reactions = [0.0] * n_nodes
    for j in range(n_spans):
        sp = spans[j]
        l_j = sp["effectiveSpanM"]
        w_j = span_udls[j]
        pts = span_points[j]
        sum_p = sum(p for p, _ in pts)
        sum_pb_l = sum(p * (l_j - a) / l_j for p, a in pts)

        ml_el, mr_el = node_el_m[j], node_el_m[j + 1]
        ml_red, mr_red = node_red_m[j], node_red_m[j + 1]

        vl_el = (w_j * l_j) / 2.0 + sum_pb_l + (mr_el - ml_el) / l_j
        vr_el = vl_el - w_j * l_j - sum_p

        vl_red = (w_j * l_j) / 2.0 + sum_pb_l + (mr_red - ml_red) / l_j
        vr_red = vl_red - w_j * l_j - sum_p

        node_reactions[j] += vl_red
        node_reactions[j + 1] += -vr_red

        solved_spans.append({
            "index": j,
            "startXM": sp["startXM"],
            "endXM": sp["endXM"],
            "L": l_j,
            "w": w_j,
            "pointLoadsLocal": pts,
            "mLeftElastic": ml_el,
            "mRightElastic": mr_el,
            "mLeftRedist": ml_red,
            "mRightRedist": mr_red,
            "vLeftElastic": vl_el,
            "vRightElastic": vr_el,
            "vLeftRedist": vl_red,
            "vRightRedist": vr_red,
            "eiThetaLeft": ei_thetas[j],
        })

    return {
        "spans": solved_spans,
        "nodeReactions": node_reactions,
        "nodeElasticMoments": node_el_m,
        "nodeRedistMoments": node_red_m,
        "eiThetas": ei_thetas,
    }


def solve_reactions(support_cond: str, l_eff: float, w: float, point_loads: list[tuple[float, float]]) -> tuple[float, float, float, float]:
    if support_cond == "simply_supported":
        ra = w * l_eff / 2.0 + sum(p * (l_eff - a) / l_eff for p, a in point_loads)
        rb = w * l_eff + sum(p for p, _ in point_loads) - ra
        return ra, rb, 0.0, 0.0
    if support_cond == "cantilever":
        ra = w * l_eff + sum(p for p, _ in point_loads)
        ma = -(w * l_eff * l_eff / 2.0 + sum(p * a for p, a in point_loads))
        return ra, 0.0, ma, 0.0

    ma = -(w * l_eff * l_eff) / 12.0
    mb = ma
    sum_pb_l = 0.0
    tot_p = 0.0
    for p, a in point_loads:
        b = l_eff - a
        ma -= (p * a * b * b) / (l_eff * l_eff)
        mb -= (p * a * a * b) / (l_eff * l_eff)
        sum_pb_l += (p * b) / l_eff
        tot_p += p
    ra = (w * l_eff) / 2.0 + sum_pb_l + (mb - ma) / l_eff
    rb = w * l_eff + tot_p - ra
    return ra, rb, ma, mb


def compute_sfd_bmd(support_cond: str, geometry: dict, loads: dict, data: dict | None = None) -> dict:
    data = data or {}
    l_eff = geometry["totalEffectiveLengthM"]
    fac_pts = [(p["factoredKn"], p["clampedPositionM"]) for p in loads["pointLoadsNormalized"]]
    ser_pts = [(p["serviceKn"], p["clampedPositionM"]) for p in loads["pointLoadsNormalized"]]

    x_vals = set()
    samples = 70 if geometry["isContinuous"] else 180
    for sp in geometry["spans"]:
        for i in range(samples + 1):
            x_vals.add(round(sp["startXM"] + sp["effectiveSpanM"] * i / samples, 6))
        if geometry["isContinuous"] and sp["index"] > 0:
            x_vals.add(round(sp["startXM"] - 1e-5, 6))
            x_vals.add(round(sp["startXM"] + 1e-5, 6))

    for _, a in fac_pts:
        if 1e-5 < a < l_eff - 1e-5:
            x_vals.add(round(a - 1e-5, 6))
            x_vals.add(round(a, 6))
            x_vals.add(round(a + 1e-5, 6))
    xs = sorted(x_vals)

    redist_pct = min(30.0, max(0.0, float(data.get("momentRedistributionPercent", 0.0)))) if geometry["isContinuous"] else 0.0

    if geometry["isContinuous"]:
        left_fixed = bool(data.get("leftEndFixed", False))
        right_fixed = bool(data.get("rightEndFixed", False))
        fac_sol = solve_continuous_beam(
            geometry,
            [s["factoredUdlKnM"] for s in geometry["spans"]],
            fac_pts,
            left_fixed,
            right_fixed,
            redist_pct / 100.0,
        )
        ser_sol = solve_continuous_beam(
            geometry,
            [s["serviceUdlKnM"] for s in geometry["spans"]],
            ser_pts,
            left_fixed,
            right_fixed,
            0.0,
        )

        v_fac, v_el_fac, m_fac, m_el_fac, v_ser, m_ser = [], [], [], [], [], []
        for i, x in enumerate(xs):
            is_left_step = i + 1 < len(xs) and abs(xs[i + 1] - x) < 2e-5
            inc = not is_left_step

            span_idx = len(fac_sol["spans"]) - 1
            for j, sp in enumerate(fac_sol["spans"]):
                if x < sp["endXM"] - 1e-7 or (x <= sp["endXM"] + 1e-7 and is_left_step) or j == len(fac_sol["spans"]) - 1:
                    span_idx = j
                    break

            f_sp = fac_sol["spans"][span_idx]
            s_sp = ser_sol["spans"][span_idx]
            u = max(0.0, min(f_sp["L"], x - f_sp["startXM"]))

            def eval_vm(vl: float, ml: float, w_j: float, pts_j: list[tuple[float, float]]) -> tuple[float, float]:
                v = vl - w_j * u
                m = ml + vl * u - 0.5 * w_j * u * u
                for p, a in pts_j:
                    if (u >= a - 1e-9) if inc else (u > a + 1e-9):
                        v -= p
                        m -= p * max(0.0, u - a)
                return v, m

            vr, mr = eval_vm(f_sp["vLeftRedist"], f_sp["mLeftRedist"], f_sp["w"], f_sp["pointLoadsLocal"])
            ve, me = eval_vm(f_sp["vLeftElastic"], f_sp["mLeftElastic"], f_sp["w"], f_sp["pointLoadsLocal"])
            vs, ms = eval_vm(s_sp["vLeftElastic"], s_sp["mLeftElastic"], s_sp["w"], s_sp["pointLoadsLocal"])

            v_fac.append(round(vr, 3))
            v_el_fac.append(round(ve, 3))
            m_fac.append(round(mr, 3))
            m_el_fac.append(round(me, 3))
            v_ser.append(round(vs, 3))
            m_ser.append(round(ms, 3))

        sup_list = [
            {
                "index": idx,
                "xM": x_pos,
                "serviceKn": round(ser_sol["nodeReactions"][idx], 2),
                "factoredKn": round(fac_sol["nodeReactions"][idx], 2),
                "elasticMomentFactoredKnm": round(fac_sol["nodeElasticMoments"][idx], 2),
                "redistributedMomentFactoredKnm": round(fac_sol["nodeRedistMoments"][idx], 2),
            }
            for idx, x_pos in enumerate(geometry["supportPositionsM"])
        ]

        n_spans = geometry["spanCount"]
        return {
            "reactions": {
                "raFactoredKn": round(fac_sol["nodeReactions"][0], 3),
                "rbFactoredKn": round(fac_sol["nodeReactions"][n_spans], 3),
                "maFactoredKnm": round(fac_sol["nodeRedistMoments"][0], 3),
                "mbFactoredKnm": round(fac_sol["nodeRedistMoments"][n_spans], 3),
                "raServiceKn": round(ser_sol["nodeReactions"][0], 3),
                "rbServiceKn": round(ser_sol["nodeReactions"][n_spans], 3),
                "maServiceKnm": round(ser_sol["nodeElasticMoments"][0], 3),
                "mbServiceKnm": round(ser_sol["nodeElasticMoments"][n_spans], 3),
                "supportReactionsList": sup_list,
            },
            "xM": xs,
            "shearFactoredKn": v_fac,
            "shearElasticFactoredKn": v_el_fac if redist_pct > 0 else None,
            "momentFactoredKnm": m_fac,
            "momentElasticFactoredKnm": m_el_fac if redist_pct > 0 else None,
            "shearServiceKn": v_ser,
            "momentServiceKnm": m_ser,
            "momentRedistributionAppliedPercent": redist_pct,
            "maxPositiveShearKn": max(0.0, max(v_fac)),
            "maxNegativeShearKn": min(0.0, min(v_fac)),
            "maxPositiveMomentKnm": max(0.0, max(m_fac)),
            "maxNegativeMomentKnm": min(0.0, min(m_fac)),
        }

    ra_f, rb_f, ma_f, mb_f = solve_reactions(support_cond, l_eff, loads["factoredUdlKnM"], fac_pts)
    ra_s, rb_s, ma_s, mb_s = solve_reactions(support_cond, l_eff, loads["totalServiceUdlKnM"], ser_pts)

    v_fac, m_fac, v_ser, m_ser = [], [], [], []
    for i, x in enumerate(xs):
        inc = not (i + 1 < len(xs) and abs(xs[i + 1] - x) < 2e-5)

        vf = ra_f - loads["factoredUdlKnM"] * x
        mf = ma_f + ra_f * x - 0.5 * loads["factoredUdlKnM"] * x * x
        for p, a in fac_pts:
            if (x >= a - 1e-9) if inc else (x > a + 1e-9):
                vf -= p
                mf -= p * max(0.0, x - a)

        vs = ra_s - loads["totalServiceUdlKnM"] * x
        ms = ma_s + ra_s * x - 0.5 * loads["totalServiceUdlKnM"] * x * x
        for p, a in ser_pts:
            if (x >= a - 1e-9) if inc else (x > a + 1e-9):
                vs -= p
                ms -= p * max(0.0, x - a)

        v_fac.append(round(vf, 3))
        m_fac.append(round(mf, 3))
        v_ser.append(round(vs, 3))
        m_ser.append(round(ms, 3))

    return {
        "reactions": {
            "raFactoredKn": round(ra_f, 3),
            "rbFactoredKn": round(rb_f, 3),
            "maFactoredKnm": round(ma_f, 3),
            "mbFactoredKnm": round(mb_f, 3),
            "raServiceKn": round(ra_s, 3),
            "rbServiceKn": round(rb_s, 3),
            "maServiceKnm": round(ma_s, 3),
            "mbServiceKnm": round(mb_s, 3),
            "supportReactionsList": [
                {
                    "index": 0,
                    "xM": 0.0,
                    "serviceKn": round(ra_s, 2),
                    "factoredKn": round(ra_f, 2),
                    "elasticMomentFactoredKnm": round(ma_f, 2),
                    "redistributedMomentFactoredKnm": round(ma_f, 2),
                },
            ] + ([] if support_cond == "cantilever" else [{
                "index": 1,
                "xM": l_eff,
                "serviceKn": round(rb_s, 2),
                "factoredKn": round(rb_f, 2),
                "elasticMomentFactoredKnm": round(mb_f, 2),
                "redistributedMomentFactoredKnm": round(mb_f, 2),
            }]),
        },
        "xM": xs,
        "shearFactoredKn": v_fac,
        "shearElasticFactoredKn": None,
        "momentFactoredKnm": m_fac,
        "momentElasticFactoredKnm": None,
        "shearServiceKn": v_ser,
        "momentServiceKnm": m_ser,
        "momentRedistributionAppliedPercent": 0.0,
        "maxPositiveShearKn": max(0.0, max(v_fac)),
        "maxNegativeShearKn": min(0.0, min(v_fac)),
        "maxPositiveMomentKnm": max(0.0, max(m_fac)),
        "maxNegativeMomentKnm": min(0.0, min(m_fac)),
    }


def evaluate_continuous_elastic_ei_deflection(sol: dict, x_global: float) -> float:
    spans = sol["spans"]
    span_idx = len(spans) - 1
    for j, sp in enumerate(spans):
        if x_global <= sp["endXM"] + 1e-6:
            span_idx = j
            break
    sp = spans[span_idx]
    u = max(0.0, min(sp["L"], x_global - sp["startXM"]))
    ei_d = (
        (-sp["mLeftElastic"] * u * u) / 2.0
        - (sp["vLeftElastic"] * (u**3)) / 6.0
        + (sp["w"] * (u**4)) / 24.0
        - sp["eiThetaLeft"] * u
    )
    for p, a in sp["pointLoadsLocal"]:
        if u > a:
            ei_d += (p * ((u - a) ** 3)) / 6.0
    return max(0.0, ei_d)


def elastic_ei_deflection(support_cond: str, l_eff: float, x: float, w: float, point_loads: list[tuple[float, float]], ra: float, ma: float) -> float:
    if support_cond == "simply_supported":
        ei_d = w * x * (l_eff**3 - 2 * l_eff * x**2 + x**3) / 24.0
        for p, a in point_loads:
            b = l_eff - a
            ei_d += (p * b * x * (l_eff**2 - b**2 - x**2)) / (6.0 * l_eff)
            if x > a:
                ei_d += p * ((x - a) ** 3) / 6.0
        return ei_d
    if support_cond == "cantilever":
        ei_d = w * x * x * (6 * l_eff**2 - 4 * l_eff * x + x**2) / 24.0
        for p, a in point_loads:
            if x <= a:
                ei_d += p * x * x * (3 * a - x) / 6.0
            else:
                ei_d += p * a * a * (3 * x - a) / 6.0
        return ei_d
    ei_d = (-ma * x**2) / 2.0 - (ra * x**3) / 6.0 + (w * x**4) / 24.0
    for p, a in point_loads:
        if x > a:
            ei_d += p * ((x - a) ** 3) / 6.0
    return max(0.0, ei_d)

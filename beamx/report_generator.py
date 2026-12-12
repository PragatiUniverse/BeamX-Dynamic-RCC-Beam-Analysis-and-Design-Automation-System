import io
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_pdf_bytes(input_data: dict, design: dict) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("BeamX – IS 456:2000 RCC Beam Design Report", styles["Title"]))
    elements.append(
        Paragraph(
            f"Project: {input_data.get('projectName', 'Untitled')} | Beam: {input_data.get('beamLabel', 'B1')} | Status: {design['status']}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    geom = design["geometry"]
    loads = design["loads"]
    gov = design["flexure"]["governing"]
    shear = design["shear"]
    defl = design["deflection"]

    rows = [
        ["Parameter", "Value", "Reference"],
        ["Effective Span (L_eff)", f"{geom['effectiveSpanM']:.3f} m", geom["effectiveSpanClause"]],
        ["Section (b x D)", f"{geom['beamWidthMm']} x {geom['overallDepthMm']} mm", "IS 456:2000"],
        ["Self-Weight", f"{loads['selfWeightKnM']:.3f} kN/m", "IS 875 Part 1"],
        ["Factored Design UDL (w_u)", f"{loads['factoredUdlKnM']:.2f} kN/m", "IS 456 Table 18"],
        ["Governing Moment (M_u)", f"{gov['designMomentKnm']:.2f} kN·m", "IS 456 Cl. 38.1"],
        ["Moment Capacity (M_u,cap)", f"{gov['momentCapacityKnm']:.2f} kN·m", gov["sectionClassification"]],
        ["Required / Provided Steel", f"{gov['astRequiredMm2']} / {gov['astProvidedMm2']} mm²", gov["mainBars"]["label"]],
        ["Shear Stirrups", shear["stirrupLabel"], "IS 456 Cl. 40"],
        ["Long-Term Deflection", f"{defl['totalLongTermDeflectionMm']} / {defl['permissibleTotalMm']} mm", "IS 456 Annex C"],
    ]

    table = Table(rows, colWidths=[170, 170, 150])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B1528")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(table)
    doc.build(elements)
    return buf.getvalue()

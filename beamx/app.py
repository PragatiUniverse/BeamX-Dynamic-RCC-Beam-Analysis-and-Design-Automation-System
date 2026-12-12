from flask import Flask, jsonify, request, send_file
import io
from beam_calculator import calculate_beam_design
from database import init_db, list_designs, save_design
from report_generator import generate_pdf_bytes

app = Flask(__name__)
init_db()


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"ok": True, "engine": "IS 456:2000 Python"})


@app.route("/api/calculate", methods=["POST"])
def calculate():
    data = request.get_json(force=True)
    return jsonify(calculate_beam_design(data))


@app.route("/api/designs", methods=["GET", "POST"])
def designs():
    if request.method == "GET":
        return jsonify(list_designs())
    data = request.get_json(force=True)
    result = calculate_beam_design(data)
    saved = save_design(data, result)
    return jsonify(saved), 201


@app.route("/api/report/pdf", methods=["POST"])
def export_pdf():
    data = request.get_json(force=True)
    result = calculate_beam_design(data)
    pdf_bytes = generate_pdf_bytes(data, result)
    return send_file(io.BytesIO(pdf_bytes), mimetype="application/pdf", as_attachment=True, download_name="beamx_report.pdf")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)

# BeamX – Smart RCC Beam Designer (IS 456:2000)

Dynamic Reinforced Concrete Beam Analysis, Automatic Sizing, Detailing, and Engineering Reporting System following **IS 456:2000 Limit State Method**.

## Architecture

1. **Web Application (Live Preview on Port 3000)**:
   - React + TypeScript + Tailwind CSS SaaS frontend with 11 engineering pages
   - Plotly.js interactive SFD, BMD, Deflection, Reinforcement Layout & Cross-Section charts
   - Dynamic SVG Longitudinal & Cross-Sectional CAD drawings
   - Express (`server.ts`) + SQLite (`node:sqlite`) backend for calculation verification & design history
   - Multi-page PDF report generator (`jsPDF` + `jspdf-autotable`)

2. **Python Structural Engineering Package (`beamx/`)**:
   - `beam_calculator.py`, `load_analysis.py`, `flexural_design.py`, `shear_design.py`, `deflection.py`, `reinforcement.py`, `validation.py`, `database.py`, `report_generator.py`, `app.py`
   - Tested via `tests/` using `unittest` against IS 456:2000 worked examples.

## Running Locally

### Live Web App (Node.js 22+)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Python Flask Backend
```bash
cd beamx
pip install -r requirements.txt
python app.py
```

### Running Structural Unit Tests
```bash
python3 -m unittest discover -s beamx/tests -v
```

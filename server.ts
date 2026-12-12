import express from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { calculateBeamDesign } from './src/engine/beamCalculator.ts';
import type { BeamInput, SavedBeamDesign } from './src/engine/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.resolve(__dirname, 'beamx.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS beam_designs (
    id TEXT PRIMARY KEY,
    project_name TEXT NOT NULL,
    beam_label TEXT NOT NULL,
    engineer_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    input_json TEXT NOT NULL,
    output_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

function mapRow(row: Record<string, unknown>): SavedBeamDesign {
  return {
    id: String(row.id),
    projectName: String(row.project_name),
    beamLabel: String(row.beam_label),
    engineerName: String(row.engineer_name ?? ''),
    status: String(row.status) as SavedBeamDesign['status'],
    input: JSON.parse(String(row.input_json)),
    output: JSON.parse(String(row.output_json)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, engine: 'IS 456:2000 Limit State', database: 'SQLite' });
  });

  app.post('/api/calculate', (req, res) => {
    try {
      const input = req.body as BeamInput;
      if (!input || typeof input !== 'object') {
        res.status(400).json({ error: 'Invalid beam input payload.' });
        return;
      }
      const output = calculateBeamDesign(input);
      res.json(output);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute beam design.',
      });
    }
  });

  app.get('/api/designs', (_req, res) => {
    try {
      const stmt = db.prepare('SELECT * FROM beam_designs ORDER BY updated_at DESC');
      const rows = stmt.all() as Record<string, unknown>[];
      res.json(rows.map(mapRow));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load design history.',
      });
    }
  });

  app.post('/api/designs', (req, res) => {
    try {
      const input = req.body as BeamInput;
      if (!input || typeof input !== 'object') {
        res.status(400).json({ error: 'Invalid beam design input.' });
        return;
      }
      const output = calculateBeamDesign(input);
      const id = input.id || randomUUID();
      const now = new Date().toISOString();
      const inputWithId: BeamInput = { ...input, id };

      const stmt = db.prepare(`
        INSERT INTO beam_designs (id, project_name, beam_label, engineer_name, status, input_json, output_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(
        id,
        input.projectName || 'Untitled Project',
        input.beamLabel || 'B1',
        input.engineerName || '',
        output.status,
        JSON.stringify(inputWithId),
        JSON.stringify(output),
        now,
        now
      );

      const saved = db.prepare('SELECT * FROM beam_designs WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json(mapRow(saved));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save beam design.',
      });
    }
  });

  app.put('/api/designs/:id', (req, res) => {
    try {
      const { id } = req.params;
      const existing = db.prepare('SELECT * FROM beam_designs WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Beam design not found.' });
        return;
      }
      const input = { ...(req.body as BeamInput), id };
      const output = calculateBeamDesign(input);
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE beam_designs
        SET project_name = ?, beam_label = ?, engineer_name = ?, status = ?, input_json = ?, output_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        input.projectName || 'Untitled Project',
        input.beamLabel || 'B1',
        input.engineerName || '',
        output.status,
        JSON.stringify(input),
        JSON.stringify(output),
        now,
        id
      );

      const updated = db.prepare('SELECT * FROM beam_designs WHERE id = ?').get(id) as Record<string, unknown>;
      res.json(mapRow(updated));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update beam design.',
      });
    }
  });

  app.post('/api/designs/:id/recalculate', (req, res) => {
    try {
      const { id } = req.params;
      const existing = db.prepare('SELECT * FROM beam_designs WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Beam design not found.' });
        return;
      }
      const input = JSON.parse(String(existing.input_json)) as BeamInput;
      const output = calculateBeamDesign(input);
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE beam_designs
        SET status = ?, output_json = ?, updated_at = ?
        WHERE id = ?
      `).run(output.status, JSON.stringify(output), now, id);

      const updated = db.prepare('SELECT * FROM beam_designs WHERE id = ?').get(id) as Record<string, unknown>;
      res.json(mapRow(updated));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to recalculate beam design.',
      });
    }
  });

  app.delete('/api/designs/:id', (req, res) => {
    try {
      const { id } = req.params;
      db.prepare('DELETE FROM beam_designs WHERE id = ?').run(id);
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete beam design.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BeamX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

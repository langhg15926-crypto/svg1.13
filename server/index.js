import express from 'express';
import multer from 'multer';
import { imageSize } from 'image-size';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildSvg } from './svgBuilder.js';
import { loadSettings, saveSettings, maskSettings } from './settingsStore.js';
import { extractIrWithAi, testModels } from './aiClient.js';
import { mmToPt, formatNumber } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const jobsDir = path.join(dataDir, 'jobs');

await fs.mkdir(jobsDir, { recursive: true });

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }
});

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(rootDir, 'public')));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/settings', async (req, res) => {
  const settings = await loadSettings();
  res.json(maskSettings(settings));
});

app.post('/api/settings', async (req, res) => {
  const existing = await loadSettings();
  const body = req.body || {};
  const next = {
    apiBase: String(body.apiBase || '').trim(),
    apiKey: String(body.apiKey || '').trim() || existing.apiKey || '',
    extractModel: String(body.extractModel || '').trim(),
    augmentModel: String(body.augmentModel || '').trim()
  };
  await saveSettings(next);
  res.json(maskSettings(next));
});

app.post('/api/test-models', async (req, res) => {
  try {
    const settings = await loadSettings();
    const result = await testModels(settings);
    res.json(result);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.post('/api/convert', upload.single('image'), async (req, res) => {
  try {
    const settings = await loadSettings();
    if (!settings.apiBase || !settings.apiKey || !settings.extractModel) {
      return res.status(400).json({ ok: false, error: '请先填写 API 地址、密钥和提取模型。' });
    }

    if (!req.file) {
      return res.status(400).json({ ok: false, error: '请上传 PNG/JPG 图片。' });
    }

    const mime = req.file.mimetype || '';
    if (!mime.includes('png') && !mime.includes('jpeg') && !mime.includes('jpg')) {
      return res.status(400).json({ ok: false, error: '仅支持 PNG/JPG。' });
    }

    const buffer = req.file.buffer;
    const info = imageSize(buffer);
    if (!info.width || !info.height) {
      return res.status(400).json({ ok: false, error: '无法读取图片尺寸。' });
    }

    const maxWidthPt = mmToPt(80);
    const scale = maxWidthPt / info.width;
    const canvasWidthPt = Number(formatNumber(maxWidthPt));
    const canvasHeightPt = Number(formatNumber(info.height * scale));

    const base64 = buffer.toString('base64');

    const ir = await extractIrWithAi({
      settings,
      image: {
        base64,
        mime: mime.includes('jpeg') ? 'image/jpeg' : 'image/png',
        widthPx: info.width,
        heightPx: info.height
      },
      canvas: {
        widthPt: canvasWidthPt,
        heightPt: canvasHeightPt,
        scalePtPerPx: Number(formatNumber(scale))
      }
    });

    const { svg, warnings } = buildSvg(ir);

    const jobId = randomUUID();
    const jobDir = path.join(jobsDir, jobId);
    await fs.mkdir(jobDir, { recursive: true });
    await fs.writeFile(path.join(jobDir, 'ir.json'), JSON.stringify(ir, null, 2), 'utf8');
    await fs.writeFile(path.join(jobDir, 'output.svg'), svg, 'utf8');

    res.json({ ok: true, jobId, svg, ir, warnings });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Vector Trace Station running on http://localhost:${port}`);
});

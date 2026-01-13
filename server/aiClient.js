import { extractJsonFromText, formatNumber, mmToPt } from './utils.js';

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function buildUrl(base, path) {
  const clean = normalizeBaseUrl(base);
  if (!clean) throw new Error('API 地址为空');
  if (clean.endsWith('/v1')) {
    return `${clean}${path.startsWith('/') ? path : `/${path}`}`;
  }
  return `${clean}/v1${path.startsWith('/') ? path : `/${path}`}`;
}

function requireSettings(settings) {
  if (!settings.apiBase) throw new Error('API 地址未填写');
  if (!settings.apiKey) throw new Error('API 密钥未填写');
  if (!settings.extractModel) throw new Error('提取模型未填写');
}

async function callChatCompletion({ baseUrl, apiKey, model, messages }) {
  const url = buildUrl(baseUrl, '/chat/completions');
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0
    })
  });

  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`AI 请求失败 (${resp.status}): ${text.slice(0, 400)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('AI 返回不是 JSON');
  }

  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('AI 返回内容为空');
  return content;
}

function buildExtractionPrompt({ canvas, image }) {
  const maxWidthPt = formatNumber(mmToPt(80));
  return [
    '你是“位图教辅图 → 结构化矢量 IR(JSON)”识别器，只能输出 JSON，禁止输出解释文字。',
    '',
    '必须遵守：',
    `- 坐标单位：pt（点）。`,
    `- 画板最大宽度：80mm（= ${maxWidthPt}pt），本次画板宽度固定为 ${formatNumber(canvas.widthPt)}pt，高度固定为 ${formatNumber(canvas.heightPt)}pt。`,
    '- 坐标系：左上角为 (0,0)，x 向右，y 向下。',
    '- 线宽统一 0.6pt；字号统一 9pt。',
    '- 字体必须使用：FZShuSong-Z01, Times New Roman, SimSun, serif（可按需指定其中之一）。',
    '- 元素禁止编组（不允许 group / clipping mask）。',
    '- 纹理（斜线/竖线）必须用 pattern 定义并引用。',
    '- JSON 只是原图记录，程序不推断，不修正。',
    '',
    `原图像素尺寸：${image.widthPx} x ${image.heightPx} px。`,
    `建议缩放系数（pt/px）：${formatNumber(canvas.scalePtPerPx)}。`,
    '',
    '输出 JSON Schema：',
    '{',
    '  "meta": {',
    '    "unit": "pt",',
    '    "canvas": { "width": number, "height": number },',
    '    "sourceImage": { "widthPx": number, "heightPx": number, "scalePtPerPx": number }',
    '  },',
    '  "styleDefaults": {',
    '    "strokeWidth": 0.6,',
    '    "fontSize": 9,',
    '    "stroke": "#000000",',
    '    "fill": "none",',
    '    "fontFamilies": ["FZShuSong-Z01", "Times New Roman", "SimSun", "serif"]',
    '  },',
    '  "patterns": [',
    '    { "id": "p1", "type": "hatch", "angle": 45, "spacing": 3, "stroke": "#000000", "strokeWidth": 0.6 }',
    '  ],',
    '  "elements": [',
    '    { "id": "e1", "type": "line", "x1": 0, "y1": 0, "x2": 10, "y2": 0, "stroke": "#000000", "strokeWidth": 0.6 },',
    '    { "id": "e2", "type": "rect", "x": 0, "y": 0, "w": 10, "h": 5, "stroke": "#000000", "strokeWidth": 0.6, "fill": "none" },',
    '    { "id": "e3", "type": "text", "x": 5, "y": 5, "text": "文字", "fontFamily": "Times New Roman", "fontSize": 9, "fill": "#000000", "align": "left", "baseline": "alphabetic" },',
    '    { "id": "e4", "type": "polygon", "points": [[1,1],[5,1],[3,4]], "stroke": "#000000", "strokeWidth": 0.6, "fill": {"type":"pattern","id":"p1"} }',
    '  ]',
    '}',
    '',
    '说明：',
    '- elements 必须是扁平列表；不允许 group/层级。',
    '- 允许元素类型：line, rect, circle, ellipse, polyline, polygon, path, text。',
    '- 坐标必须完整且为绝对值。',
    '- 只输出 JSON，不要包含 markdown 或解释文字。'
  ].join('\n');
}

function buildAugmentPrompt(ir) {
  return [
    '你是 JSON 修订器，只能输出 JSON。',
    '你会得到一份 IR JSON（可能缺漏）。请结合图像，补全或修正：',
    '- 只能修正/补全缺漏的元素或坐标，不要改动已有元素语义。',
    '- 画板尺寸、单位、线宽、字号必须保持不变。',
    '- 不允许分组、不允许 clipping mask。',
    '- 纹理必须用 pattern。',
    '只输出修订后的完整 JSON。',
    '',
    '原始 JSON：',
    JSON.stringify(ir)
  ].join('\n');
}

export async function testModels(settings) {
  requireSettings(settings);
  const url = buildUrl(settings.apiBase, '/models');
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${settings.apiKey}` }
  });

  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`模型列表请求失败 (${resp.status}): ${text.slice(0, 300)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: '模型列表返回非 JSON' };
  }

  const list = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
  const ids = list.map((m) => m.id || m.name).filter(Boolean);
  const extractOk = ids.includes(settings.extractModel);
  const augmentOk = !settings.augmentModel || ids.includes(settings.augmentModel);

  return {
    ok: extractOk && augmentOk,
    total: ids.length,
    extractModel: settings.extractModel,
    augmentModel: settings.augmentModel,
    extractOk,
    augmentOk
  };
}

export async function extractIrWithAi({ settings, image, canvas }) {
  requireSettings(settings);

  const system = '你是图形结构识别器，只能输出 JSON。';
  const prompt = buildExtractionPrompt({ canvas, image });
  const messages = [
    { role: 'system', content: system },
    {
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        {
          type: 'image_url',
          image_url: {
            url: `data:${image.mime};base64,${image.base64}`,
            detail: 'high'
          }
        }
      ]
    }
  ];

  const content = await callChatCompletion({
    baseUrl: settings.apiBase,
    apiKey: settings.apiKey,
    model: settings.extractModel,
    messages
  });

  let ir = extractJsonFromText(content);

  if (settings.augmentModel) {
    const augmentMessages = [
      { role: 'system', content: system },
      {
        role: 'user',
        content: [
          { type: 'text', text: buildAugmentPrompt(ir) },
          {
            type: 'image_url',
            image_url: {
              url: `data:${image.mime};base64,${image.base64}`,
              detail: 'high'
            }
          }
        ]
      }
    ];

    const revised = await callChatCompletion({
      baseUrl: settings.apiBase,
      apiKey: settings.apiKey,
      model: settings.augmentModel,
      messages: augmentMessages
    });

    ir = extractJsonFromText(revised);
  }

  return ir;
}

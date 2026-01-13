import { formatNumber, mmToPt } from './utils.js';

const MAX_WIDTH_PT = mmToPt(80);

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&#39;');
}

function escapeText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function pointsToString(points) {
  if (!Array.isArray(points)) return '';
  return points
    .map((pair) => Array.isArray(pair) ? `${formatNumber(pair[0])},${formatNumber(pair[1])}` : '')
    .filter(Boolean)
    .join(' ');
}

function resolveFill(fill, defaults, patternIds, warnings) {
  if (!fill) return defaults.fill ?? 'none';
  if (typeof fill === 'string') return fill;
  if (fill.type === 'pattern' && fill.id) {
    if (!patternIds.has(fill.id)) {
      warnings.push(`pattern 未定义: ${fill.id}`);
    }
    return `url(#${fill.id})`;
  }
  return defaults.fill ?? 'none';
}

function resolveStroke(stroke, defaults) {
  return stroke || defaults.stroke || '#000000';
}

function resolveStrokeWidth(sw, defaults) {
  return sw ?? defaults.strokeWidth ?? 0.6;
}

function resolveFontFamily(ff, defaults) {
  if (ff) return ff;
  const families = defaults.fontFamilies || ['FZShuSong-Z01', 'Times New Roman', 'SimSun', 'serif'];
  return Array.isArray(families) ? families.join(', ') : String(families);
}

function resolveFontSize(size, defaults) {
  return size ?? defaults.fontSize ?? 9;
}

export function buildSvg(ir) {
  if (!ir || typeof ir !== 'object') {
    throw new Error('IR 不是有效的 JSON 对象');
  }

  const warnings = [];
  const meta = ir.meta || {};
  const canvas = meta.canvas || {};
  const width = Number(canvas.width);
  const height = Number(canvas.height);

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    throw new Error('IR 缺少画板尺寸');
  }

  if (meta.unit !== 'pt') {
    warnings.push('IR 单位不是 pt');
  }

  if (width > MAX_WIDTH_PT + 0.01) {
    warnings.push('画板宽度超过 80mm 限制');
  }

  const defaults = ir.styleDefaults || {};
  const patternIds = new Set((ir.patterns || []).map((p) => p.id));

  const defs = [];
  for (const pat of ir.patterns || []) {
    if (!pat || !pat.id || pat.type !== 'hatch') continue;
    const spacing = pat.spacing ?? 3;
    const angle = pat.angle ?? 45;
    const stroke = pat.stroke || defaults.stroke || '#000000';
    const strokeWidth = resolveStrokeWidth(pat.strokeWidth, defaults);

    defs.push(
      [
        `<pattern id="${escapeAttr(pat.id)}" patternUnits="userSpaceOnUse" width="${formatNumber(spacing)}" height="${formatNumber(spacing)}" patternTransform="rotate(${formatNumber(angle)})">`,
        `<line x1="0" y1="0" x2="${formatNumber(spacing)}" y2="0" stroke="${escapeAttr(stroke)}" stroke-width="${formatNumber(strokeWidth)}" stroke-linecap="square" />`,
        `</pattern>`
      ].join('')
    );
  }

  const elements = [];
  for (const el of ir.elements || []) {
    if (!el || !el.type) continue;

    if (el.type === 'line') {
      elements.push(
        `<line x1="${formatNumber(el.x1)}" y1="${formatNumber(el.y1)}" x2="${formatNumber(el.x2)}" y2="${formatNumber(el.y2)}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" stroke-linecap="square" />`
      );
      continue;
    }

    if (el.type === 'rect') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<rect x="${formatNumber(el.x)}" y="${formatNumber(el.y)}" width="${formatNumber(el.w)}" height="${formatNumber(el.h)}"${el.rx ? ` rx="${formatNumber(el.rx)}"` : ''}${el.ry ? ` ry="${formatNumber(el.ry)}"` : ''} stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'circle') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<circle cx="${formatNumber(el.cx)}" cy="${formatNumber(el.cy)}" r="${formatNumber(el.r)}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'ellipse') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<ellipse cx="${formatNumber(el.cx)}" cy="${formatNumber(el.cy)}" rx="${formatNumber(el.rx)}" ry="${formatNumber(el.ry)}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'polyline') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<polyline points="${escapeAttr(pointsToString(el.points))}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'polygon') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<polygon points="${escapeAttr(pointsToString(el.points))}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'path') {
      const fill = resolveFill(el.fill, defaults, patternIds, warnings);
      elements.push(
        `<path d="${escapeAttr(el.d || '')}" stroke="${escapeAttr(resolveStroke(el.stroke, defaults))}" stroke-width="${formatNumber(resolveStrokeWidth(el.strokeWidth, defaults))}" fill="${escapeAttr(fill)}" />`
      );
      continue;
    }

    if (el.type === 'text') {
      const fill = el.fill || defaults.stroke || '#000000';
      const alignMap = { left: 'start', center: 'middle', right: 'end' };
      const anchor = alignMap[el.align] || 'start';
      const baseline = el.baseline || 'alphabetic';
      elements.push(
        `<text x="${formatNumber(el.x)}" y="${formatNumber(el.y)}" font-family="${escapeAttr(resolveFontFamily(el.fontFamily, defaults))}" font-size="${formatNumber(resolveFontSize(el.fontSize, defaults))}" fill="${escapeAttr(fill)}" text-anchor="${anchor}" dominant-baseline="${baseline}">${escapeText(el.text || '')}</text>`
      );
      continue;
    }

    warnings.push(`未知元素类型: ${el.type}`);
  }

  const defsBlock = defs.length ? `<defs>${defs.join('')}</defs>` : '';
  const content = [defsBlock, ...elements].filter(Boolean).join('\n');

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${formatNumber(width)}pt" height="${formatNumber(height)}pt" viewBox="0 0 ${formatNumber(width)} ${formatNumber(height)}" shape-rendering="geometricPrecision">`,
    content,
    '</svg>'
  ].join('\n');

  return { svg, warnings };
}

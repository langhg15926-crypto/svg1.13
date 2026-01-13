export const PT_PER_MM = 72 / 25.4;

export function mmToPt(mm) {
  return mm * PT_PER_MM;
}

export function formatNumber(value, precision = 3) {
  if (value === null || value === undefined) return '';
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const factor = 10 ** precision;
  const rounded = Math.round(num * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function extractJsonFromText(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('AI 返回为空或非文本');
  }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const raw = fenced ? fenced[1] : text;
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) {
    throw new Error('未在 AI 返回中找到 JSON 对象');
  }
  const jsonString = raw.slice(first, last + 1);
  try {
    return JSON.parse(jsonString);
  } catch (err) {
    throw new Error('AI 返回的 JSON 无法解析');
  }
}

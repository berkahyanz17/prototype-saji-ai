const express = require('express');

const app = express();

app.use((req, _res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

app.use(express.json({ limit: '15mb' }));

// --- Basic abuse protection (the server is public once it has a domain) ---
const APP_TOKEN = process.env.APP_TOKEN || '';
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = Number(process.env.RATE_LIMIT_PER_10MIN || 40);
const hits = new Map();

function guard(req, res, next) {
  if (APP_TOKEN && req.headers['x-app-token'] !== APP_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const ip = String(req.headers['cf-connecting-ip'] || req.ip);
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) {
    return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi nanti.' });
  }
  recent.push(now);
  hits.set(ip, recent);
  next();
}

// Forget old entries so the map doesn't grow forever
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of hits) {
    if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(ip);
  }
}, WINDOW_MS);

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

console.log('Model:', MODEL);
console.log('API key loaded:', KEY ? `yes (${KEY.length} chars)` : 'NO - check backend/.env');

// Calls Gemini and returns the raw text plus why it stopped.
// Uses a response schema for strict JSON; if the model rejects the schema, retries without it.
async function callGemini(parts, { timeoutMs, temperature, maxOutputTokens, schema }) {
  const started = Date.now();

  const send = (withSchema) => {
    const generationConfig = { responseMimeType: 'application/json', maxOutputTokens };
    if (temperature !== undefined) generationConfig.temperature = temperature;
    if (withSchema && schema) generationConfig.responseSchema = schema;
    return fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ contents: [{ parts }], generationConfig }),
    });
  };

  let response = await send(true);
  if (response.status === 400 && schema) {
    console.warn('-> 400 with schema, retrying without it:', (await response.text()).slice(0, 200));
    response = await send(false);
  }
  console.log(`-> Gemini answered: HTTP ${response.status} after ${Date.now() - started} ms`);

  if (!response.ok) {
    console.error('-> Gemini error body:', await response.text());
    const err = new Error('AI request failed');
    err.status = 502;
    throw err;
  }

  const data = await response.json();
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  const finishReason = candidate?.finishReason ?? 'UNKNOWN';
  console.log(`-> finishReason=${finishReason}, ${text.length} chars`);
  return { text, finishReason };
}

const num = (v) => Math.max(0, Math.round(Number(v) || 0));
const slug = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const UNITS = [
  'g', 'kg', 'ml', 'liter', 'butir', 'siung', 'buah', 'lembar',
  'potong', 'batang', 'ikat', 'bungkus', 'sdm', 'sdt', 'ruas',
];

// ---- Tolerant JSON handling ----

const stripFences = (t) => t.replace(/```(?:json)?/gi, '').trim();

function parseLoose(text) {
  const cleaned = stripFences(text || '');
  try {
    return JSON.parse(cleaned);
  } catch {
    // fall through
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      // fall through
    }
  }
  return null;
}

// When the output was cut off, pull out every recipe object that is fully closed
function salvageRecipes(text) {
  const cleaned = stripFences(text || '');
  const key = cleaned.indexOf('"recipes"');
  const arrStart = cleaned.indexOf('[', key === -1 ? 0 : key);
  if (arrStart === -1) return [];

  const out = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let objStart = -1;

  for (let i = arrStart + 1; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        try {
          out.push(JSON.parse(cleaned.slice(objStart, i + 1)));
        } catch {
          // skip a broken object
        }
        objStart = -1;
      }
      if (depth < 0) depth = 0;
    } else if (ch === ']' && depth === 0) {
      break;
    }
  }
  return out;
}

// ---- Schemas ----

const ANALYZE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    authenticity: { type: 'STRING', enum: ['real', 'screen', 'print', 'unclear'] },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          count: { type: 'INTEGER', nullable: true },
        },
        required: ['name'],
      },
    },
  },
  required: ['authenticity', 'items'],
};

const RECIPE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recipes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          emoji: { type: 'STRING' },
          minutes: { type: 'INTEGER' },
          calories: { type: 'INTEGER' },
          protein: { type: 'NUMBER' },
          carbs: { type: 'NUMBER' },
          fat: { type: 'NUMBER' },
          cost: { type: 'INTEGER' },
          ingredients: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING' },
                qty: { type: 'NUMBER' },
                unit: { type: 'STRING' },
                fromFridge: { type: 'STRING', nullable: true },
                staple: { type: 'BOOLEAN' },
              },
              required: ['name', 'qty', 'unit', 'staple'],
            },
          },
          steps: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['name', 'minutes', 'calories', 'ingredients', 'steps'],
      },
    },
  },
  required: ['recipes'],
};

// ---- Preferences and prompts ----

function cleanPrefs(p) {
  const prefs = p && typeof p === 'object' ? p : {};
  return {
    cuisine: typeof prefs.cuisine === 'string' ? prefs.cuisine.trim().slice(0, 60) : '',
    maxMinutes: num(prefs.maxMinutes),
    budget: num(prefs.budget),
    equipment: Array.isArray(prefs.equipment)
      ? prefs.equipment
          .map((e) => String(e).trim().slice(0, 30))
          .filter(Boolean)
          .slice(0, 12)
      : [],
  };
}

const ANALYZE_PROMPT = `You are the ingredient detector of an Indonesian cooking app. Look at the photo.
1. "authenticity": "real" if the photo shows real physical food items; "screen" if it shows a computer or phone screen or monitor (visible pixels, bezels, interface elements, moire); "print" if it shows a printed picture, poster, magazine page or drawing; "unclear" if you cannot tell or the photo is too dark or blurry.
2. "items": list ONLY food items you can clearly see that are usable as cooking ingredients: raw ingredients, or packaged food used in cooking (instant noodles, sauces, cooking oil, flour). Use common Indonesian names in lowercase (telur, tomat, bawang merah, kecap manis, mie instan). Ignore drinks, bottled water, coffee or tea sachets, empty packaging, cutlery, containers, and anything you cannot identify with confidence. NEVER guess hidden items. "count" is the number of whole items visible for countable items (eggs, tomatoes, onions), otherwise null.
Respond ONLY with JSON: {"authenticity":"real","items":[{"name":"telur","count":2}]}
If no food is visible, return an empty items array.`;

const recipePrompt = (list, prefs, count, avoid = []) => {
  const cuisine =
    prefs.cuisine && prefs.cuisine !== 'Apa saja'
      ? prefs.cuisine
      : 'bebas (masakan rumahan apa saja)';
  const lines = [
    `- Gaya masakan: ${cuisine}`,
    prefs.maxMinutes ? `- Waktu maksimal: ${prefs.maxMinutes} menit` : '- Waktu: bebas',
    prefs.budget
      ? `- Anggaran maksimal: Rp${prefs.budget} per porsi (semua bahan)`
      : '- Anggaran: bebas',
    prefs.equipment.length
      ? `- Peralatan: ${prefs.equipment.join(', ')} (hanya alat ini)`
      : '- Peralatan: bebas',
  ];

  return `Asisten masak rumahan Indonesia. Bahan pengguna: ${list.join(', ')}
Preferensi (wajib):
${lines.join('\n')}${avoid.length ? `\nBatasan (JANGAN buat resep ini atau yang sangat mirip): ${avoid.join(', ')}` : ''}
Buat ${count} resep rumahan nyata (1 porsi) yang memakai bahan pengguna sebanyak mungkin, maksimal 4 bahan tambahan di luar bumbu dasar. Urutkan dari yang paling cocok. Bahasa Indonesia.
Aturan: fromFridge = SALAH SATU nama persis dari daftar bahan pengguna, atau null. staple=true hanya untuk garam, minyak goreng, gula, air, merica. unit salah satu: g, kg, ml, liter, butir, siung, buah, lembar, potong, batang, ikat, bungkus, sdm, sdt. Gizi dan cost (rupiah) perkiraan per porsi. Maksimal 5 langkah, tiap langkah maksimal 15 kata. Tanpa teks lain.
Format: {"recipes":[{"name","emoji","minutes","calories","protein","carbs","fat","cost","ingredients":[{"name","qty","unit","fromFridge","staple"}],"steps":[""]}]}`;
};

function normalizeRecipes(parsed, ingredientList) {
  const allowed = new Set(ingredientList.map((n) => n.toLowerCase()));
  const seen = new Set();
  const list = Array.isArray(parsed?.recipes) ? parsed.recipes : [];

  return list
    .map((r, i) => {
      const name = String(r?.name ?? '').trim();
      if (!name) return null;

      const ingredients = (Array.isArray(r.ingredients) ? r.ingredients : [])
        .map((x) => {
          const from = x?.fromFridge ? String(x.fromFridge).toLowerCase().trim() : '';
          const qty = Math.round(Number(x?.qty) * 100) / 100;
          const unit = String(x?.unit ?? '').toLowerCase().trim();
          return {
            name: String(x?.name ?? '').trim(),
            amount: qty > 0 && UNITS.includes(unit) ? `${qty} ${unit}` : 'secukupnya',
            keywords: from && allowed.has(from) ? [from] : [],
            staple: Boolean(x?.staple),
          };
        })
        .filter((x) => x.name);

      const steps = (Array.isArray(r.steps) ? r.steps : [])
        .map((s) => String(s).trim())
        .filter(Boolean);

      if (ingredients.length === 0 || steps.length === 0) return null;

      // Guardrails: the recipe must really use the fridge, with few extra ingredients
      const fromFridgeCount = ingredients.filter((x) => x.keywords.length > 0).length;
      const missing = ingredients.filter((x) => x.keywords.length === 0 && !x.staple).length;
      if (fromFridgeCount === 0 || missing > 4) return null;

      const id = `ai-${slug(name) || i}`;
      if (seen.has(id)) return null;
      seen.add(id);

      const emoji = String(r.emoji ?? '').trim();
      return {
        id,
        name,
        emoji: emoji && emoji.length <= 8 ? emoji : '🍽️',
        minutes: num(r.minutes) || 15,
        servings: 1,
        calories: num(r.calories),
        protein: num(r.protein),
        carbs: num(r.carbs),
        fat: num(r.fat),
        fiber: 0,
        sugar: 0,
        sodium: 0,
        cost: num(r.cost) || undefined,
        ingredients,
        steps,
      };
    })
    .filter(Boolean);
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function isAvoided(name, avoid) {
  const n = norm(name);
  return avoid.some((a) => {
    const x = norm(a);
    return x && (n === x || n.includes(x));
  });
}

async function generateRecipeBatch(ingredients, prefs, count, avoid = []) {
  const { text, finishReason } = await callGemini(
    [{ text: recipePrompt(ingredients, prefs, count, avoid) }],
    { timeoutMs: 45000, maxOutputTokens: 8192, schema: RECIPE_SCHEMA }
  );

  const parsed = parseLoose(text);
  let list;
  if (Array.isArray(parsed?.recipes)) {
    list = parsed.recipes;
  } else {
    list = salvageRecipes(text);
    console.warn(`-> JSON incomplete (finishReason=${finishReason}); salvaged ${list.length}`);
  }
  if (finishReason === 'MAX_TOKENS') console.warn('-> output hit the token limit');
  const recipes = normalizeRecipes({ recipes: list }, ingredients);
  return avoid.length ? recipes.filter((r) => !isAvoided(r.name, avoid)) : recipes;
}

// ---- Routes ----

app.get('/', (_req, res) => res.send('ok'));

app.get('/models', guard, async (_req, res) => {
  try {
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
      { headers: { 'x-goog-api-key': KEY } }
    );
    const data = await r.json();
    const names = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace('models/', ''));
    res.json(names);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.post('/analyze', guard, async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg' } = req.body;
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' });
    if (!KEY) return res.status(500).json({ error: 'GEMINI_API_KEY is missing' });

    console.log(`-> image received: ${Math.round(imageBase64.length / 1024)} KB`);
    const { text } = await callGemini(
      [{ text: ANALYZE_PROMPT }, { inline_data: { mime_type: mimeType, data: imageBase64 } }],
      { timeoutMs: 45000, temperature: 0.2, maxOutputTokens: 1024, schema: ANALYZE_SCHEMA }
    );

    const parsed = parseLoose(text);
    if (!parsed) {
      const err = new Error('Hasil AI tidak terbaca. Coba foto ulang.');
      err.status = 502;
      throw err;
    }

    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const seen = new Set();
    const ingredients = [];
    const counts = {};
    for (const it of items.slice(0, 30)) {
      const name = String(it?.name ?? '').trim().toLowerCase().slice(0, 40);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      ingredients.push(name);
      const c = Math.round(Number(it?.count));
      if (Number.isFinite(c) && c >= 1 && c <= 99) counts[name] = c;
    }
    const authenticity = ['real', 'screen', 'print', 'unclear'].includes(parsed.authenticity)
      ? parsed.authenticity
      : 'unclear';

    console.log(`-> done: ${ingredients.length} ingredients, authenticity=${authenticity}`);
    res.json({ ingredients, counts, authenticity, dishes: [] });
  } catch (err) {
    console.error('-> ERROR:', err.message);
    res.status(err.status || 500).json({ error: err.message || 'Server error' });
  }
});

app.post('/recipes', guard, async (req, res) => {
  try {
    const raw = Array.isArray(req.body?.ingredients) ? req.body.ingredients : [];
    const ingredients = raw.map((s) => String(s).trim()).filter(Boolean).slice(0, 30);
    if (ingredients.length === 0) {
      return res.status(400).json({ error: 'ingredients is required' });
    }
    if (!KEY) return res.status(500).json({ error: 'GEMINI_API_KEY is missing' });

    const prefs = cleanPrefs(req.body?.prefs);
    const avoid = (Array.isArray(req.body?.avoid) ? req.body.avoid : [])
      .map((s) => String(s).trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 30);
    console.log(`-> recipes for: ${ingredients.join(', ')}`);
    console.log('-> preferences:', JSON.stringify(prefs));

    // First try 5 recipes; if that yields fewer than 2 valid ones, try again with 3
    let best = [];
    let lastError = null;
    for (const count of [5, 3]) {
      try {
        const got = await generateRecipeBatch(ingredients, prefs, count, avoid);
        if (got.length > best.length) best = got;
      } catch (err) {
        lastError = err;
        console.error(`-> attempt with ${count} recipes failed:`, err.message);
      }
      if (best.length >= 2) break;
    }

    if (best.length === 0) {
      const err = lastError || new Error('AI belum menghasilkan resep yang valid. Coba lagi.');
      err.status = lastError?.status || 502;
      throw err;
    }

    // Keep only recipes within the time and budget limits (if any recipe fits)
    const matching = best.filter(
      (r) =>
        (!prefs.maxMinutes || r.minutes <= prefs.maxMinutes) &&
        (!prefs.budget || !r.cost || r.cost <= prefs.budget)
    );
    const recipes = matching.length > 0 ? matching : best;

    console.log(`-> done: ${recipes.length} recipes (${matching.length} match preferences)`);
    res.json({ recipes });
  } catch (err) {
    console.error('-> ERROR:', err.message);
    res.status(err.status || 500).json({ error: err.message || 'Server error' });
  }
});

// Catches errors like "payload too large" before the routes run
app.use((err, _req, res, _next) => {
  console.error('-> MIDDLEWARE ERROR:', err.message);
  res.status(err.status || 500).json({ error: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
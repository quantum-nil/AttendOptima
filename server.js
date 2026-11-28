import express from 'express';
import * as cheerio from 'cheerio';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const BASE_URL = 'https://adamasknowledgecity.ac.in';

app.use(express.json());

/**
 * Simple per-request CookieJar + manual redirect follower so Laravel
 * XSRF-TOKEN and laravel_session cookies are preserved across 302s.
 */
function updateCookieJar(jar, headers) {
  const setCookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0];
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      jar.set(name, val);
    }
  }
}

function formatCookieHeader(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function fetchWithCookies(url, options = {}, jar = new Map(), maxRedirects = 6) {
  let currentUrl = url;
  let currentMethod = options.method || 'GET';
  let currentBody = options.body;
  let currentHeaders = { ...(options.headers || {}) };

  for (let i = 0; i <= maxRedirects; i += 1) {
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      ...currentHeaders,
    };

    const cookieStr = formatCookieHeader(jar);
    if (cookieStr) {
      headers.Cookie = cookieStr;
    }

    const res = await fetch(currentUrl, {
      method: currentMethod,
      headers,
      body: currentMethod === 'GET' || currentMethod === 'HEAD' ? undefined : currentBody,
      redirect: 'manual',
    });

    updateCookieJar(jar, res.headers);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { res, finalUrl: currentUrl, html: await res.text() };
      }
      currentUrl = new URL(location, currentUrl).toString();
      // 301/302/303 after POST switches to GET
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && currentMethod === 'POST')) {
        currentMethod = 'GET';
        currentBody = undefined;
        delete currentHeaders['Content-Type'];
      }
      continue;
    }

    const html = await res.text();
    return { res, finalUrl: currentUrl, html };
  }

  throw new Error('Too many redirects from Adamas UMS');
}

function cleanText(str) {
  return (str || '').replace(/\s+/g, ' ').trim();
}

function parseIntStrict(str) {
  const m = cleanText(str).match(/\d+/);
  return m ? Number(m[0]) : null;
}

/**
 * Flexible HTML table parser for Laravel / UMS attendance tables.
 */
function parseAttendanceTables(html) {
  const $ = cheerio.load(html);
  const subjects = [];
  const seenKeys = new Set();

  $('table').each((_, tableEl) => {
    const $table = $(tableEl);
    const rows = $table.find('tr').toArray();
    if (rows.length < 2) return;

    // Identify header row
    let headerIdx = 0;
    let headers = $(rows[0])
      .find('th, td')
      .toArray()
      .map((cell) => cleanText($(cell).text()).toLowerCase());

    if (headers.every((h) => !h) && rows.length > 2) {
      headerIdx = 1;
      headers = $(rows[1])
        .find('th, td')
        .toArray()
        .map((cell) => cleanText($(cell).text()).toLowerCase());
    }

    const findCol = (regex) => headers.findIndex((h) => regex.test(h));

    const codeCol = findCol(/code|sub.*id|course.*id/);
    const nameCol = findCol(/subject|course|paper|title|module/);
    const attendedCol = findCol(/attend|present|p\b/);
    const conductedCol = findCol(/conduct|total|held|delivered|class/);
    const facultyCol = findCol(/faculty|teacher|instructor|staff/);

    if (nameCol === -1 && codeCol === -1) return;
    if (attendedCol === -1 && conductedCol === -1) return;

    for (let r = headerIdx + 1; r < rows.length; r += 1) {
      const cells = $(rows[r])
        .find('td, th')
        .toArray()
        .map((c) => cleanText($(c).text()));

      if (cells.length < 3) continue;

      const rawName = nameCol >= 0 ? cells[nameCol] : '';
      const rawCode = codeCol >= 0 ? cells[codeCol] : '';
      const combinedLabel = `${rawCode} ${rawName}`.toLowerCase();

      if (!rawName && !rawCode) continue;
      if (/\b(total|grand total|aggregate|overall|average)\b/.test(combinedLabel)) continue;

      let attended = null;
      let conducted = null;

      // Check for fraction like "24 / 30" in attendedCol or conductedCol
      const attCell = attendedCol >= 0 ? cells[attendedCol] : '';
      const condCell = conductedCol >= 0 ? cells[conductedCol] : '';
      const fracMatch = attCell.match(/(\d+)\s*\/\s*(\d+)/) || condCell.match(/(\d+)\s*\/\s*(\d+)/);

      if (fracMatch) {
        attended = Number(fracMatch[1]);
        conducted = Number(fracMatch[2]);
      } else {
        attended = attendedCol >= 0 ? parseIntStrict(attCell) : null;
        conducted = conductedCol >= 0 ? parseIntStrict(condCell) : null;
      }

      if (attended === null || conducted === null || conducted < attended) continue;

      const code = rawCode || `SUB${subjects.length + 1}`;
      const name = rawName || rawCode;
      const dedupeKey = `${code}::${name}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      subjects.push({
        id: `adamas-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}-${subjects.length}`,
        code,
        name,
        faculty: facultyCol >= 0 && cells[facultyCol] ? cells[facultyCol] : 'Adamas University',
        attended,
        conducted,
        weeklySchedule: { Mon: 1, Tue: 1, Wed: 1, Thu: 1, Fri: 1, Sat: 0 },
      });
    }
  });

  return subjects;

/**
 * Parse weekly timetable from Adamas UMS class routine page.
 * Returns a map of subject code (lowercase) to weeklySchedule object.
 */
function parseTimetable(html) {
  const $ = cheerio.load(html);
  const scheduleMap = {};
  const days = ['mon','tue','wed','thu','fri','sat','sun'];

  $('table').each((_, tableEl) => {
    const $table = $(tableEl);
    const rows = $table.find('tr').toArray();
    if (rows.length < 2) return;

    // Header detection
    const headerCells = $(rows[0])
      .find('th, td')
      .toArray()
      .map((cell) => cleanText($(cell).text()).toLowerCase());

    const codeCol = headerCells.findIndex((h) => /code|sub.*id|course.*id/.test(h));
    if (codeCol === -1) return;

    const dayCols = {};
    days.forEach((day) => {
      const idx = headerCells.findIndex((h) => h.includes(day));
      if (idx >= 0) dayCols[day] = idx;
    });
    if (Object.keys(dayCols).length === 0) return;

    for (let r = 1; r < rows.length; r++) {
      const cells = $(rows[r])
        .find('td, th')
        .toArray()
        .map((c) => cleanText($(c).text()));
      const rawCode = cells[codeCol];
      if (!rawCode) continue;
      const key = rawCode.toLowerCase();
      if (!scheduleMap[key]) {
        scheduleMap[key] = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
      }
      Object.entries(dayCols).forEach(([day, idx]) => {
        const num = parseIntStrict(cells[idx]);
        if (num !== null) {
          const cap = day.charAt(0).toUpperCase() + day.slice(1);
          scheduleMap[key][cap] = num;
        }
      });
    }
  });
  return scheduleMap;
}

}

function extractStudentName(html, fallbackRegNo) {
  const $ = cheerio.load(html);
  const candidates = [
    $('.username').first().text(),
    $('.user-name').first().text(),
    $('.profile-usertitle-name').first().text(),
    $('.navbar-nav .dropdown-user .username').first().text(),
  ]
    .map(cleanText)
    .filter(Boolean);

  if (candidates.length > 0) return candidates[0];
  return `Student (${fallbackRegNo})`;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, portal: BASE_URL });
});

app.get('/api/assistant/status', (_req, res) => {
  res.json({
    ok: true,
    llmEnabled: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/assistant/chat', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      ok: false,
      fallback: true,
      reason: 'GEMINI_API_KEY is not configured.',
    });
  }

  const { message, history = [], attendanceContext = {} } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ ok: false, error: 'Message is required.' });
  }

  const systemText = [
    'You are AttendOptima AI, an academic attendance monitoring and 75% optimum planning assistant.',
    'Always base every number, percentage, class count, and skip recommendation strictly on the JSON attendanceContext provided below. Never invent or guess attendance figures.',
    'Be concise, practical, and highlight key numbers in **bold**.',
    `Live Attendance Context:\n${JSON.stringify(attendanceContext)}`,
  ].join('\n\n');

  const contents = [
    ...history.slice(-6).map((h) => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(h.text || '') }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 450,
          },
        }),
      }
    );

    const data = await resp.json();
    const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!resp.ok || !replyText) {
      return res.json({
        ok: false,
        fallback: true,
        reason: data?.error?.message || 'Empty Gemini response.',
      });
    }

    return res.json({ ok: true, text: replyText.trim(), mode: 'gemini' });
  } catch (err) {
    return res.json({
      ok: false,
      fallback: true,
      reason: err.message,
    });
  }
});

app.post('/api/adamas/login', async (req, res) => {
  const { regNo, password } = req.body || {};
  if (!regNo || !password) {
    return res.status(400).json({ ok: false, error: 'Registration number and password are required.' });
  }

  const jar = new Map();

  try {
    // 1. Fetch login page for CSRF _token & session cookie
    const loginPage = await fetchWithCookies(`${BASE_URL}/student/login`, {}, jar);
    const $login = cheerio.load(loginPage.html);
    const token = $login('input[name="_token"]').val();

    if (!token) {
      return res.status(502).json({
        ok: false,
        error: 'Could not locate CSRF token on Adamas UMS login page.',
      });
    }

    // 2. Submit credentials
    const formBody = new URLSearchParams({
      _token: String(token),
      registration_no: String(regNo).trim(),
      password: String(password),
      login: 'login',
    }).toString();

    const authResult = await fetchWithCookies(
      `${BASE_URL}/student/login`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Origin: BASE_URL,
          Referer: `${BASE_URL}/student/login`,
        },
        body: formBody,
      },
      jar
    );

    const $dash = cheerio.load(authResult.html);
    const stillOnLogin =
      authResult.finalUrl.includes('/student/login') || $dash('form.login-form').length > 0;

    if (stillOnLogin) {
      const alertText = cleanText($dash('.alert-danger, .help-block, .invalid-feedback').first().text());
      return res.status(401).json({
        ok: false,
        error: alertText || 'Invalid registration number or password on Adamas UMS.',
      });
    }

    const studentName = extractStudentName(authResult.html, String(regNo).trim().toUpperCase());

    // 3. Collect candidate links on dashboard (attendance first)
    const links = [];
    $dash('a[href]').each((_, a) => {
      const href = $dash(a).attr('href');
      const label = cleanText($dash(a).text());
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
      try {
        const abs = new URL(href, authResult.finalUrl).toString();
        if (abs.startsWith(BASE_URL)) {
          links.push({ url: abs, label });
        }
      } catch {
        // ignore invalid URLs
      }
    });

    const attendanceLinks = links
      .filter((l) => /attend/i.test(`${l.url} ${l.label}`))
      .filter((l, idx, arr) => arr.findIndex((x) => x.url === l.url) === idx);

    let subjects = parseAttendanceTables(authResult.html);
    let sourceUrl = authResult.finalUrl;

    for (const candidate of attendanceLinks.slice(0, 3)) {
      if (subjects.length > 0) break;
      const attPage = await fetchWithCookies(candidate.url, {}, jar);
      const parsed = parseAttendanceTables(attPage.html);
      if (parsed.length > 0) {
        subjects = parsed;
        sourceUrl = attPage.finalUrl;
        break;
      }
    }

    return res.json({
      ok: true,
      regNo: String(regNo).trim().toUpperCase(),
      studentName,
      sourceUrl,
      subjects,
      attendanceLinks,
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: `Failed to connect to Adamas UMS: ${err.message}`,
    });
  }
});

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Adamas UMS proxy listening on http://localhost:${PORT}`);
});

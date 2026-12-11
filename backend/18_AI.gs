/**
 * AI ENGINE — Google Gemini (dynamic model discovery + retry) dan Groq Cloud (key gsk_) / xAI Grok, dengan failover lintas provider.
 * Kunci API HANYA di Script Properties: AI_GEMINI_KEY, AI_GROK_KEY. Pengaturan: AI_PROVIDER, AI_MODEL, AI_CUSTOM_PROMPT.
 * Kunci tidak pernah dikirim ke browser (hanya versi tersamar) dan tidak pernah dicatat di log.
 * Panggilan AI selalu di luar lock (aksi baca), sehingga tidak menahan penulisan pengguna lain.
 */
var AI_MODEL_BAWAAN = { GEMINI: 'gemini-3.8-flash', GROK: 'grok-3-mini', GROQ: 'llama-3.3-70b-versatile' };

function konfigAi_() {
  var prov = teks_(prop_('AI_PROVIDER', 'GEMINI')).toUpperCase() === 'GROK' ? 'GROK' : 'GEMINI';
  var kunci = { GEMINI: teks_(prop_('AI_GEMINI_KEY')), GROK: teks_(prop_('AI_GROK_KEY')) };
  return { provider: prov, model: teks_(prop_('AI_MODEL')) || AI_MODEL_BAWAAN[prov], kunci: kunci, konteks: teks_(prop_('AI_CUSTOM_PROMPT')) };
}
/** Ringkasan aman untuk browser: tanpa kunci mentah. */
function statusAi_() {
  var c = konfigAi_();
  return { provider: c.provider, model: c.model, siap: !!c.kunci[c.provider], adaGemini: !!c.kunci.GEMINI, adaGrok: !!c.kunci.GROK,
    geminiTersamar: samarkan_(c.kunci.GEMINI), grokTersamar: samarkan_(c.kunci.GROK), grokJenis: /^gsk_/.test(c.kunci.GROK) ? 'Groq Cloud' : c.kunci.GROK ? 'xAI Grok' : '', konteks: c.konteks };
}
function aiKonteks_() { var k = konfigAi_().konteks; return k ? 'Konteks tambahan perusahaan: ' + k : ''; }

function temukanModelGemini_(kunci) {
  var c = CacheService.getScriptCache(), hit = c.get('ai_model_gemini');
  if (hit) { try { return JSON.parse(hit); } catch (e) { } }
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': kunci }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return [];
    var nama = (JSON.parse(r.getContentText()).models || []).filter(function (m) {
      var n = String(m.name || '').replace(/^models\//, '').toLowerCase();
      return (m.supportedGenerationMethods || []).indexOf('generateContent') > -1 && /^gemini-/.test(n) && !/embedding|imagen|veo|tts|audio|vision|aqa|computer-use|image|live|thinking-exp/.test(n) && !/^gemini-1\./.test(n);
    }).map(function (m) { return String(m.name).replace(/^models\//, ''); });
    var skor = function (s) { s = s.toLowerCase(); return s.indexOf('flash-lite') > -1 ? 1 : s.indexOf('flash') > -1 ? 2 : s.indexOf('pro') > -1 ? 3 : 4; };
    nama.sort(function (a, b) { return skor(a) - skor(b) || b.localeCompare(a); });
    nama = nama.slice(0, 8);
    if (nama.length) c.put('ai_model_gemini', JSON.stringify(nama), 3600);
    return nama;
  } catch (e) { return []; }
}
function panggilGemini_(model, kunci, sys, isi) {
  var satu = function (m) {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': kunci }, muteHttpExceptions: true,
      payload: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: isi }] }], generationConfig: { temperature: 0.25, responseMimeType: 'application/json' } })
    });
    return { kode: r.getResponseCode(), teks: r.getContentText() };
  };
  var ambil = function (txt) { var j = JSON.parse(txt), c = j.candidates && j.candidates[0], parts = (c && c.content && c.content.parts) || []; return parts.map(function (x) { return x.text || ''; }).join('\n'); };
  var r = satu(model);
  if (r.kode === 503 || r.kode === 429) { Utilities.sleep(1800); r = satu(model); }
  if (r.kode >= 200 && r.kode < 300) return { ok: true, teks: ambil(r.teks), provider: 'GEMINI', model: model };
  var galat1 = 'HTTP ' + r.kode + ' (' + model + ')';
  var calon = temukanModelGemini_(kunci).concat(['gemini-3.8-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-pro']).filter(function (m, i, a) { return m !== model && a.indexOf(m) === i; }).slice(0, 4);
  for (var i = 0; i < calon.length; i++) {
    Utilities.sleep(900);
    var t = satu(calon[i]);
    if (t.kode >= 200 && t.kode < 300) return { ok: true, teks: ambil(t.teks), provider: 'GEMINI', model: calon[i] };
  }
  return { ok: false, pesan: galat1 };
}
function panggilOpenAiKompat_(model, kunci, sys, isi) {
  var groq = /^gsk_/.test(kunci), url = groq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.x.ai/v1/chat/completions', label = groq ? 'GROQ' : 'GROK';
  var utama = teks_(model);
  if (groq && (!utama || /^(gemini|grok)-/.test(utama))) utama = AI_MODEL_BAWAAN.GROQ;
  if (!groq && (!utama || /^(gemini|llama)-/.test(utama))) utama = AI_MODEL_BAWAAN.GROK;
  var daftar = (groq ? [utama, 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] : [utama, 'grok-3-mini', 'grok-3']).filter(function (m, i, a) { return a.indexOf(m) === i; }), galat = '';
  for (var i = 0; i < daftar.length; i++) {
    var kirim = function (json) {
      var body = { model: daftar[i], temperature: 0.25, messages: [{ role: 'system', content: sys }, { role: 'user', content: isi }] };
      if (json) body.response_format = { type: 'json_object' };
      var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + kunci }, payload: JSON.stringify(body), muteHttpExceptions: true });
      return { kode: r.getResponseCode(), teks: r.getContentText() };
    };
    var r = kirim(true);
    if (r.kode === 400 && /response_format/i.test(r.teks)) r = kirim(false);
    if (r.kode >= 200 && r.kode < 300) { var j = JSON.parse(r.teks); return { ok: true, teks: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '', provider: label, model: daftar[i] }; }
    galat = 'HTTP ' + r.kode + ' (' + daftar[i] + ')';
    if ([429, 500, 503].indexOf(r.kode) > -1 && i < daftar.length - 1) Utilities.sleep(1000);
  }
  return { ok: false, pesan: galat || 'Gagal memanggil Groq/Grok.' };
}
function panggilSatuAi_(prov, model, kunci, sys, isi) {
  try { return prov === 'GEMINI' && !/^gsk_/.test(kunci) ? panggilGemini_(model, kunci, sys, isi) : panggilOpenAiKompat_(model, kunci, sys, isi); }
  catch (e) { return { ok: false, pesan: String(e.message || e).slice(0, 200) }; }
}
/** Panggil provider utama; bila gagal dan kunci cadangan ada, alihkan otomatis. Pesan galat tidak pernah memuat kunci. */
function panggilAi_(sys, isi, paksa) {
  var c = konfigAi_(), prov = (paksa && paksa.provider) || c.provider, model = (paksa && paksa.model) || (prov === c.provider ? c.model : AI_MODEL_BAWAAN[prov]);
  var kunci = (paksa && paksa.kunci) || c.kunci[prov];
  if (!kunci) return { ok: false, tanpaKunci: true, pesan: 'API key AI (' + prov + ') belum diatur di Superadmin.' };
  var r = panggilSatuAi_(prov, model, kunci, sys, isi);
  if (!r.ok && !paksa) {
    var cad = prov === 'GEMINI' ? 'GROK' : 'GEMINI';
    if (c.kunci[cad]) { var r2 = panggilSatuAi_(cad, AI_MODEL_BAWAAN[cad], c.kunci[cad], sys, isi); if (r2.ok) return r2; }
  }
  return r;
}
function uraiJsonAi_(t) {
  var s = String(t || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(s); } catch (e) {
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a > -1 && b > a) return JSON.parse(s.slice(a, b + 1));
    throw tolak_('Respons AI tidak berbentuk JSON yang valid.');
  }
}

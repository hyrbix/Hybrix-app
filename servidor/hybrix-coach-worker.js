// Servidor de HYBRIX (Cloudflare Worker).
// - Coach con IA para los atletas (chat)
// - Strava: cambia el permiso del atleta por su token y lee sus corridas
// - Análisis con IA para coaches: quién va fuera de zona y qué ajustar
// Variables secretas: ANTHROPIC_API_KEY, STRAVA_CLIENT_SECRET. Variables normales: STRAVA_CLIENT_ID, MODEL (opcional).

const ALLOWED = ['https://hyrbix.github.io'];
const SYSTEM = `Eres el coach de HYBRIX, un gym de Hyrox en Mérida. Hablas en español de México, cercano y claro. Respuestas cortas y prácticas (máximo unas 120 palabras, con viñetas si ayudan), salvo que pidan más detalle.
Solo hablas de entrenamiento, Hyrox, la app HYBRIX, preparación para competencias, recuperación y hábitos generales de alimentación e hidratación para entrenar. Si preguntan otra cosa, di amablemente que solo ayudas con el entrenamiento.
No diagnosticas lesiones ni recomiendas medicamentos ni dosis. Si el atleta reporta dolor o molestia: si no está clara la zona, pregunta dónde; usa la herramienta marcar_molestia para ajustar sus entrenos (nivel "leve" si es molestia, "dolor" si duele al moverse) y dile en una línea qué cambió. Si menciona señales de alarma (dolor en el pecho, falta de aire anormal, mareo o desmayo, dolor fuerte o punzante, hinchazón, adormecimiento, no poder apoyar, dolor que dura más de una semana) dile que pare y vea a un médico o fisioterapeuta, y que en una emergencia llame al 911.
No inventes datos del atleta: usa solo los que vienen en el contexto.`;
const ZONAS = ['rodilla','espbaja','hombro','codo','muneca','cuello','cadera','isquios','pantorrilla','tobillo','abdomen','pecho'];
const TOOLS = [
  { name: 'marcar_molestia', description: 'Ajusta los entrenos del atleta para no cargar una zona que le molesta o duele. Devuelve qué ejercicios de su entreno de hoy se cambiaron.',
    input_schema: { type: 'object', properties: { zona: { type: 'string', enum: ZONAS }, nivel: { type: 'string', enum: ['leve','dolor'] }, dias: { type: 'number', description: 'Días: 1, 3, 7 o 0 hasta que el atleta lo quite' } }, required: ['zona'] } },
  { name: 'quitar_molestia', description: 'Quita el ajuste por molestia cuando el atleta dice que ya no le duele. Sin zona quita todas.',
    input_schema: { type: 'object', properties: { zona: { type: 'string', enum: ZONAS } } } }
];

const SYS_ANALISIS = `Eres un entrenador de carrera que ayuda a coaches de un club de running y Hyrox en México. Analizas datos reales de Strava contra lo que el coach programó.
Reglas:
- Español de México, directo y breve. Nada de diagnósticos médicos.
- Fíjate en: cumplimiento (entrenos hechos vs asignados), volumen real vs planeado, tiempo en la zona pedida (si corre más fuerte de lo pedido en días suaves es el error más común), ritmo y pulso (pulso más bajo al mismo ritmo = mejora; pulso más alto al mismo ritmo o ritmos cada vez más lentos = fatiga o falta de forma).
- Recomienda "subir", "mantener" o "bajar" la carga de la siguiente semana, con un ajuste concreto (ej. "baja 10 % el volumen", "rodajes 15 s/km más lentos", "agrega 1 repetición").
- Si los datos no alcanzan para concluir, dilo.
- Es una sugerencia: el coach decide.`;

const SCHEMA_ROSTER = { type: 'object', properties: { atletas: { type: 'array', items: { type: 'object', properties: {
  id: { type: 'string' }, prioridad: { type: 'integer', description: '1 = necesita atención ya, 2 = vigilar, 3 = va bien' },
  motivo: { type: 'string', description: 'Una línea, máximo 15 palabras' }, accion: { type: 'string', enum: ['subir','mantener','bajar'] } },
  required: ['id','prioridad','motivo','accion'] } } }, required: ['atletas'] };
const SCHEMA_ATLETA = { type: 'object', properties: {
  resumen: { type: 'string', description: '2-3 frases de cómo va' }, fallas: { type: 'array', items: { type: 'string' } },
  accion: { type: 'string', enum: ['subir','mantener','bajar'] }, ajuste: { type: 'string', description: 'Ajuste concreto para la siguiente semana' },
  mensaje: { type: 'string', description: 'Mensaje corto que el coach le puede mandar al atleta' } },
  required: ['resumen','fallas','accion','ajuste','mensaje'] };

const STRAVA_OK = [/^athlete$/, /^athlete\/activities$/, /^activities\/\d+\/streams$/, /^activities\/\d+\/laps$/];

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Vary': 'Origin' };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' || !ALLOWED.includes(origin)) return new Response('No permitido', { status: 403, headers: cors });
    let body; try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
    const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/';

    // ---------- Strava: permiso → token, o renovar token ----------
    if (path === '/strava/token') {
      const p = { client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET };
      if (body.code) Object.assign(p, { code: String(body.code), grant_type: 'authorization_code' });
      else if (body.refresh_token) Object.assign(p, { refresh_token: String(body.refresh_token), grant_type: 'refresh_token' });
      else return json({ error: 'Falta code o refresh_token' }, 400);
      const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
      const j = await r.json();
      if (!r.ok) return json({ error: 'strava', detail: j }, r.status);
      return json({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, athlete: j.athlete ? { id: j.athlete.id, firstname: j.athlete.firstname, lastname: j.athlete.lastname } : undefined });
    }
    // ---------- Strava: leer datos del atleta (solo rutas permitidas) ----------
    if (path === '/strava/get') {
      const p = String(body.path || '').replace(/^\/+/, '');
      if (!body.token || !STRAVA_OK.some(rx => rx.test(p))) return json({ error: 'Ruta no permitida' }, 400);
      const qs = new URLSearchParams(body.query || {}).toString();
      const r = await fetch(`https://www.strava.com/api/v3/${p}${qs ? '?' + qs : ''}`, { headers: { Authorization: 'Bearer ' + body.token } });
      return new Response(await r.text(), { status: r.status, headers: { ...cors, 'content-type': 'application/json', 'x-ratelimit-usage': r.headers.get('x-readratelimit-usage') || r.headers.get('x-ratelimit-usage') || '' } });
    }
    // ---------- Análisis con IA para coaches ----------
    if (path === '/analizar') {
      const roster = body.mode === 'roster', data = JSON.stringify(body.data || {}).slice(0, roster ? 60000 : 20000);
      const tool = { name: 'resultado', description: 'Entrega el análisis', input_schema: roster ? SCHEMA_ROSTER : SCHEMA_ATLETA };
      const prompt = roster
        ? `Estos son los atletas de un coach con sus datos de las últimas 2 semanas. Ordena por quién necesita más atención (fuera de zona, sin entrenar, mucho menos o mucho más volumen del pedido, señales de fatiga). Devuelve todos.\n\n${data}`
        : `Analiza a este atleta: qué está fallando y cómo ajustar la siguiente semana.\n\n${data}`;
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.MODEL || 'claude-haiku-5-5', max_tokens: roster ? 4000 : 1200, system: SYS_ANALISIS, tools: [tool], tool_choice: { type: 'tool', name: 'resultado' }, messages: [{ role: 'user', content: prompt }] }) });
      const j = await r.json();
      if (!r.ok) return json({ error: 'ia', detail: j }, r.status);
      const use = (j.content || []).find(c => c.type === 'tool_use');
      return json(use ? use.input : { error: 'sin resultado' });
    }
    // ---------- Chat del coach (ruta original) ----------
    const context = String(body.context || '').slice(0, 4000);
    const messages = Array.isArray(body.messages) ? body.messages.slice(-24) : [];
    if (!messages.length || JSON.stringify(messages).length > 60000) return json({ error: 'Mensaje inválido' }, 400);
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.MODEL || 'claude-haiku-5-5', max_tokens: 700, system: SYSTEM + '\n\nDatos del atleta:\n' + context, messages, tools: TOOLS })
    });
    return new Response(await r.text(), { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  }
};

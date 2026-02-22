const OpenAI = require('openai');
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const { top3ByType, isValidRating, isValidSpeed, getServiceGeo } = require('./qq-services');

function cleanJson(content) {
  return content
    .trim()
    .replace(/^```json\s*/, '')
    .replace(/^```\s*/, '')
    .replace(/```$/, '')
    .trim();
}

async function analyzeRatios({ niche, goals }) {
  try {
    const resp = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: `You are a ratio analysis assistant. Respond with EXACTLY this JSON format (no extra keys, no prose):
{ "balanced": <true|false>,
  "message": "<1-sentence summary>",
  "engagement_balance": {}}
`},
        { role: 'user', content: `Analyze engagement balance for the "${niche}" niche with goals: ${JSON.stringify(goals)}` }
      ]
    });
    const raw = resp.choices[0].message.content;
    const parsed = JSON.parse(cleanJson(raw));
    return parsed;
  } catch {
    // Fallback: assume balanced
    return { balanced: true, message: 'Default: assumed balanced', engagement_balance: {} };
  }
}

async function pickQQServices({ niche, goals, services, geoFilter = 'Global' }) {
  // 1) Filter services by geo, rating, speed
  const validServices = services.filter(s =>
    s.id_service &&
    isValidRating(s) &&
    isValidSpeed(s) &&
    (geoFilter === 'Global' || getServiceGeo(s).toLowerCase() === geoFilter.toLowerCase())
  );

  // 2) Build the GPT prompt list
  const serviceList = validServices.map(s =>
    `ID ${s.id_service}: ${s.public_name} (${s.capabilities.join(', ')}) | ` +
    `Rating: ${s.rating} | Speed: ${s.speed_score}/day | ` +
    `Price: $${s.prices[0].price} | Geo: ${getServiceGeo(s)}`
  ).join('\n');

  // 3) Ask GPT for selection
  try {
    const resp = await openai.chat.completions.create({
      model: 'gpt-4o',
      temperature: 0.0,
      messages: [
        {
          role: 'system',
          content: `Social media growth expert rules for Instagram:
1. REQUIRED: Only choose from these IDs: ${validServices.map(s => s.id_service).join(', ')}
2. MUST select services with "instagram" in platforms
3. PRIORITY: rating ≥4.5 → speed ≥10000/day → lowest price
4. Select 3–5 services for multi-channel strategy
5. GEO TARGET: ${geoFilter}
6. RESPOND WITH EXACT JSON: { "services": [<ids>] }`
        },
        {
          role: 'user',
          content: `Niche: ${niche}\nGoals: ${JSON.stringify(goals)}\nServices:\n${serviceList.slice(0, 3000)}`
        }
      ]
    });

    const rawPick = resp.choices[0].message.content;
    const cleaned = cleanJson(rawPick);
    const { services: picked = [] } = JSON.parse(cleaned);

    // 4) Filter picks against original catalog
    const validIdSet = new Set(validServices.map(s => s.id_service));
    let filtered = picked.filter(id => validIdSet.has(id));
    const dropped = picked.filter(id => !validIdSet.has(id));
    if (dropped.length) {
      console.log(`⚠️ chatgpt-client: dropped invalid picks: ${dropped.join(', ')}`);
    }

    // 5) If under-selects (<3), merge top-3 fallback
    if (filtered.length < 3) {
      const fallback = top3ByType('views', geoFilter)
        .map(s => s.id_service)
        .slice(0, 3);
      filtered = Array.from(new Set([...filtered, ...fallback]));
    }

    return { services: filtered };
  } catch {
    // On error fallback to top-3 views
    const fallback = top3ByType('views', geoFilter)
      .map(s => s.id_service)
      .slice(0, 3);
    return { services: fallback };
  }
}

module.exports = { analyzeRatios, pickQQServices };

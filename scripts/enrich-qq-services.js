// scripts/enrich-qq-services.js
require('dotenv').config();
const fs   = require('fs-extra');
const path = require('path');

async function enrich() {
  const file = path.resolve(__dirname, '../services/qq-services.json');
  const backup = file + '.bak';
  // 1. Read and back up original
  const raw = await fs.readJSON(file);
  await fs.writeFile(backup, JSON.stringify(raw, null, 2));
  console.log(`🔖 Backed up original to ${path.basename(backup)}`);

  // 2. Enrich each service
  const services = raw.services.map(svc => {
    const enriched = { ...svc };
    // speed_score ← prices[0].maximum (if missing)
    if (typeof enriched.speed_score !== 'number') {
      const priceEntry = Array.isArray(svc.prices) && svc.prices[0];
      enriched.speed_score = priceEntry
        ? Number(priceEntry.maximum) || 0
        : 0;
    }
    // rating ← default 4.0 (if missing)
    if (typeof enriched.rating !== 'number') {
      enriched.rating = 4.0;
    }
    return enriched;
  });

  // 3. Write enriched JSON
  raw.services = services;
  await fs.writeJSON(file, raw, { spaces: 2 });
  console.log(`✅ Enriched ${services.length} services with speed_score & rating.`);
}

enrich().catch(err => {
  console.error('❌ Enrich failed:', err);
  process.exit(1);
});

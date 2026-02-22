require('dotenv').config();
const { pickQQServices }       = require('../lib/chatgpt-client');
const { validateGPTSelection } = require('../lib/service-validator');

// Load and normalize your static JSON catalog
const rawCatalog = require('../services/qq-services.json');
const allServices = rawCatalog.services.map(s => ({
  id_service: s.id_service,
  public_name: s.public_name,
  platforms: [String(s.platform || '').toLowerCase()],
  status: 'active',
  geo: s.is_geo ? 'united states' : 'global',
  rating: 4.0,
  speed_score: 1000,
  capabilities: [s.type_name || 'views'],
  prices: (s.prices || []).map(p => ({ price: Number(p.price) || 0 }))
}));

(async () => {
  // 1) Filter to the metrics you care about
  const relevant = allServices.filter(svc =>
    ['views','likes','comments','saves','shares']
      .some(metric => (svc.public_name || '').toLowerCase().includes(metric))
  );
  console.log(`ℹ️ Feeding GPT ${relevant.length} relevant services (out of ${allServices.length})`);

  // 2) Ask GPT to pick
  let chosen = [];
  try {
    const resp = await pickQQServices({
      niche: 'fitness',
      goals: { followers:50, likes:200, comments:20, saves:10, shares:5 },
      services: relevant,
      geoFilter: 'united states'
    });
    chosen = Array.isArray(resp.services) ? resp.services : [];
  } catch (err) {
    console.error('❌ pickQQServices error:', err);
  }
  console.log('🧠 GPT pickQQServices →', chosen);

  // 3) Validate picks (validator expects service objects with id_service)
  const validation = validateGPTSelection(chosen, allServices);
  console.log('🕵️‍♂️ Validation Report:');
  console.table(validation);

  // 4) Fallback if necessary: pick top 3 lowest-price 'views' services
  const hasValid = (validation.valid || []).length > 0;

  if (!hasValid) {
    console.log('❗ All GPT picks invalid → falling back to top 3 “views” services based on price');
    chosen = relevant
      .filter(svc => svc.capabilities.includes('views'))
      .sort((a, b) => a.prices[0].price - b.prices[0].price)
      .slice(0, 3)
      .map(svc => svc.id_service);
  }

  // 5) Final output
  console.log('✅ Final chosen service IDs:', chosen);
})();
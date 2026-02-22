// scripts/test-qq-premium-services.js
const { top3PremiumByType } = require('../lib/qq-services');

['views', 'likes', 'comments'].forEach(type => {
  const top3 = top3PremiumByType(type).map(s => ({
    id:        s.id_service,
    name:      s.public_name,
    unitPrice: s._unitPrice
  }));
  console.log(`Top 3 “premium” ${type} services:`, top3);
});

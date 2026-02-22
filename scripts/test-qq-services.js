// scripts/test-qq-services.js
const { top3ByType } = require('../lib/qq-services');

['views', 'likes', 'comments'].forEach(type => {
  const top3 = top3ByType(type).map(s => ({
    id:        s.id_service,
    name:      s.public_name,
    unitPrice: s.unitPrice,
    speed:     s.speed_score,
    rating:    s.rating
  }));
  console.log(`Top 3 "${type}" services:`, top3);
});

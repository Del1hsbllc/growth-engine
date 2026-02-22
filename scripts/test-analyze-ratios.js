// scripts/test-analyze-ratios.js
require('dotenv').config();
const { analyzeRatios } = require('../lib/chatgpt-client');

(async () => {
  const niche = 'fitness';
  const goals = { followers: 50, likes: 200, comments: 20, saves: 10, shares: 5 };
  try {
    const result = await analyzeRatios({ niche, goals });
    console.log('GPT ratio check →', result);
  } catch (err) {
    console.error('❌ analyzeRatios error:', err);
  }
})();

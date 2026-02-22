// test-fb.js
require('dotenv').config();
const {
  createCampaign,
  createAdSet,
  createAdCreative,
  createAd
} = require('./fb-ad-client');

async function runFbSmokeTest() {
  try {
    // 1) Campaign
    const campaignId = await createCampaign({
      name: `Smoke‐Test Campaign – ${Date.now()}`,
      objective: 'OUTCOME_TRAFFIC',
      status: 'PAUSED',
      buying_type: 'AUCTION',
      special_ad_categories: []
    });
    console.log('✅ Campaign created:', campaignId);

    // 2) Ad Set
    const now         = new Date().toISOString();
    const inThreeDays = new Date(Date.now() + 3*24*60*60*1000).toISOString();
    const adSetId = await createAdSet({
      campaignId,
      daily_budget: 1,             // $1/day
      targeting: {
        geo_locations: { countries: ['US'] }
      },
      start_time: now,
      end_time:   inThreeDays
    });
    console.log('✅ Ad Set created:', adSetId);

    // 3) Creative
    const creativeId = await createAdCreative({
      link_url: 'https://www.instagram.com',   // any valid URL
      message:  '🔥 Smoke‐test from growth‐engine!'
    });
    console.log('✅ Creative created:', creativeId);

    // 4) Ad
    const adId = await createAd({
      name:        `Smoke‐Test Ad – ${Date.now()}`,
      adset_id:    adSetId,
      creative_id: creativeId,    // ← fix is here
      status:      'PAUSED'
    });
    console.log('✅ Ad created:', adId);

  } catch (err) {
    console.error('❌ Smoke-test failed:', err.response?.data || err.message);
    process.exit(1);
  }
}

runFbSmokeTest();

// test-ad.js
require('dotenv').config();
const axios = require('axios');

const token     = process.env.FB_ADS_TOKEN;
const accountId = process.env.FB_ADS_ACCOUNT_ID;
const version   = 'v17.0';

(async function createTestCampaign() {
  const params = {
    access_token:          token,
    name:                  'VSCode Test Campaign',
    objective:             'OUTCOME_ENGAGEMENT',
    status:                'PAUSED',
    buying_type:           'AUCTION',
    special_ad_categories: JSON.stringify([])   // ← stringify here
  };

  console.log(
    '▶️ Final URL:',
    `https://graph.facebook.com/${version}/${accountId}/campaigns?` +
      new URLSearchParams(params).toString()
  );

  try {
    const res = await axios.post(
      `https://graph.facebook.com/${version}/${accountId}/campaigns`,
      null,
      { params }
    );
    console.log('✅ Campaign created:', res.data);
  } catch (err) {
    console.error('❌ Error creating campaign:', err.response?.data || err.message);
  }
})();

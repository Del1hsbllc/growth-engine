// test-ad.js
require('dotenv').config();
const axios = require('axios');

const token     = process.env.FB_ADS_TOKEN;
const accountId = process.env.FB_ADS_ACCOUNT_ID; // must include the 'act_' prefix
const version   = 'v17.0';

(async function createTestCampaign() {
  const params = {
    access_token:          token,
    name:                  'VSCode Test Campaign',
    objective:             'OUTCOME_ENGAGEMENT',   // ← ensure this matches Explorer
    status:                'PAUSED',
    buying_type:           'AUCTION',
    special_ad_categories: []                     // ← required, even if empty
  };

  // DEBUG: show exactly what URL + querystring we’re calling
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

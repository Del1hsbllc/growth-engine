// fb-ad-client.js
require('dotenv').config();
const axios = require('axios');

const ACCESS_TOKEN   = process.env.FB_ADS_TOKEN;
const ACT_ACCOUNT_ID = process.env.FB_ADS_ACCOUNT_ID; // should be "act_<your_ad_account_id>"

async function createCampaign(options) {
  const {
    name,
    objective,
    status = 'PAUSED',
    buying_type = 'AUCTION',
    special_ad_categories = []
  } = options;

  const url = `https://graph.facebook.com/v22.0/${ACT_ACCOUNT_ID}/campaigns`;
  const params = {
    access_token: ACCESS_TOKEN,
    name,
    objective,
    status,
    buying_type,
    special_ad_categories: JSON.stringify(special_ad_categories)
  };

  try {
    const res = await axios.post(url, null, { params });
    return { id: res.data.id };
  } catch (err) {
    console.error('❌ Error creating campaign:', err.response?.data || err.message);
    throw err;
  }
}

module.exports = { createCampaign };

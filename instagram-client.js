// instagram-client.js
const axios = require('axios');
const PAGE_TOKEN = process.env.IG_PAGE_ACCESS_TOKEN;
const IG_ACCOUNT = process.env.IG_BUSINESS_ACCOUNT_ID;
const GRAPH_URL  = 'https://graph.facebook.com/v15.0';

async function sendDirectMessage(recipientIgId, text) {
  try {
    const res = await axios.post(
      `${GRAPH_URL}/${IG_ACCOUNT}/messages`,
      {
        messaging_product: 'instagram',
        recipient: { id: recipientIgId },
        message: { text }
      },
      { params: { access_token: PAGE_TOKEN } }
    );
    console.log('📬 DM sent:', res.data);
  } catch (err) {
    console.error('❌ DM error:', err.response?.data || err.message);
  }
}

module.exports = { sendDirectMessage };

// instagram-client.js
require('dotenv').config();
const axios = require('axios');

const PAGE_TOKEN = process.env.IG_PAGE_ACCESS_TOKEN;
const IG_ACCOUNT = process.env.IG_BUSINESS_ACCOUNT_ID;
const GRAPH_URL  = 'https://graph.facebook.com/v22.0';

if (!PAGE_TOKEN || !IG_ACCOUNT) {
  console.error('❌ Missing IG_PAGE_ACCESS_TOKEN or IG_BUSINESS_ACCOUNT_ID in .env');
  process.exit(1);
}

/**
 * Send a DM over Instagram Messaging API.
 * @param {string} recipientIgId – IG user ID to message
 * @param {string} text – message body
 */
async function sendDirectMessage(recipientIgId, text) {
  const payload = {
    messaging_product: 'instagram',
    recipient: { id: recipientIgId },
    message: { text }
  };

  console.log('✉️  Sending DM to', recipientIgId, 'payload:', payload);

  try {
    const res = await axios.post(
      `${GRAPH_URL}/${IG_ACCOUNT}/messages`,
      payload,
      { params: { access_token: PAGE_TOKEN } }
    );
    console.log('📬 DM sent:', res.data);
  } catch (err) {
    console.error('❌ DM error:', err.response?.data || err.message);
  }
}

module.exports = { sendDirectMessage };

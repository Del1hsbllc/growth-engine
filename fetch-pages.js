// fetch-pages.js
require('dotenv').config();
const axios = require('axios');

async function listPages() {
  const token = process.env.USER_ACCESS_TOKEN;
  if (!token) {
    console.error('❌ Please set USER_ACCESS_TOKEN in your .env (a User token with pages_show_list).');
    process.exit(1);
  }
  try {
    const res = await axios.get('https://graph.facebook.com/v17.0/me/accounts', {
      params: { access_token: token }
    });
    console.log('\n📋 Pages you manage:');
    res.data.data.forEach((p, i) => {
      console.log(`  ${i+1}. ${p.name}  (ID: ${p.id})`);
    });
    console.log('\n✅ pages_show_list call successful.');
  } catch (err) {
    console.error('❌ Error fetching pages:', err.response?.data || err.message);
  }
}

listPages();

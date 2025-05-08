// webhook.js
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const { handleNewMedia } = require('./orchestrator');

const app = express();

// Parse JSON bodies
app.use(bodyParser.json());

// ── Sanity‐check home route ─────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.send('👌 Webhook server online');
});

// 1️⃣ Verification endpoint (GET)
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.INSTAGRAM_VERIFY_TOKEN) {
    console.log('✅ Webhook verified');
    return res.status(200).send(challenge);
  }

  console.warn('⚠️ Webhook verification failed');
  res.sendStatus(403);
});

// 2️⃣ Event receiver (POST)
app.post('/webhook', async (req, res) => {
  console.log('—————— New Webhook POST ——————');
  console.log('Headers:', req.headers);
  console.log('Body:', JSON.stringify(req.body, null, 2));

  // Dispatch each "media" change to orchestrator
  try {
    (req.body.entry || []).forEach(entry => {
      (entry.changes || []).forEach(change => {
        if (change.field === 'media' && change.value) {
          const { ig_id, media_id, permalink } = change.value;
          handleNewMedia({ ig_id, media_id, permalink })
            .catch(err => console.error('❌ handleNewMedia error:', err));
        }
      });
    });
  } catch (err) {
    console.error('❌ Failed to dispatch webhook:', err);
  }

  // Respond immediately to avoid timeouts
  res.sendStatus(200);
});

// Start server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 Webhook server running on http://localhost:${PORT}`);
});

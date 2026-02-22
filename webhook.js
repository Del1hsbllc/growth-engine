
require('dotenv').config();
const express = require('express');
const nodeCrypto = require('crypto');
const { handleNewMedia }        = require('./orchestrator');
const { handleIncomingMessage } = require('./message-handler');

const app = express();

// ── VERIFY SIGNATURE (soft-fail for missing header) ───────────────────────
function verifySignature(req, res, buf) {
  const sig = req.get('x-hub-signature-256');
  if (!sig) {
    console.warn('⚠️ No X-Hub-Signature-256 header — skipping signature check (dev mode)');
    return;
  }
  const expected = 'sha256=' + nodeCrypto
    .createHmac('sha256', process.env.INSTAGRAM_APP_SECRET)
    .update(buf)
    .digest('hex');
  // Use timingSafeEqual to prevent timing attacks
  if (!nodeCrypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new Error('❌ Invalid request signature');
  }
}

// apply JSON parsing with our verifier
app.use(express.json({ verify: verifySignature }));

app.get('/', (req, res) => res.send('👌 Webhook server online'));

// Verification endpoint
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  console.log('--- VERIFICATION REQUEST ---');
  console.log('hub.mode:', mode);
  console.log('hub.verify_token:', token);
  console.log('expected INSTAGRAM_VERIFY_TOKEN:', process.env.INSTAGRAM_VERIFY_TOKEN);
  console.log('hub.challenge:', challenge);
  console.log('----------------------------');

  if (mode === 'subscribe' && token === process.env.INSTAGRAM_VERIFY_TOKEN) {
    console.log('✅ tokens match, sending challenge back');
    return res.status(200).send(challenge);
  }

  console.warn('❌ Webhook verification failed');
  return res.sendStatus(403);
});

// Actual webhook receiver
app.post('/webhook', async (req, res) => {
  try {
    console.log('=== NEW WEBHOOK POST ===');
    console.log('object:', req.body.object);
    console.log('body:', JSON.stringify(req.body, null, 2));
    console.log('headers:', req.headers);
    console.log('=========================');

    // handle feed additions
    if (req.body.object === 'page') {
      for (const entry of req.body.entry || []) {
        for (const change of entry.changes || []) {
          if (change.field === 'feed' && change.value.verb === 'add') {
            const mediaId = change.value.post_id;
            console.log(`🔔 New feed post: ${mediaId}`);
            await handleNewMedia({ media_id: mediaId });
          }
        }
      }
    }
    // handle messaging events
    else if (req.body.object === 'instagram') {
      for (const entry of req.body.entry || []) {
        for (const msgEvent of entry.messaging || []) {
          console.log('💬 Incoming message:', JSON.stringify(msgEvent, null, 2));
          await handleIncomingMessage(msgEvent);
        }
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('❌ Webhook handler error:', err);
    res.sendStatus(500);
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 Webhook server running on http://localhost:${PORT}`);
});

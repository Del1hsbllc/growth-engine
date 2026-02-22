// message-handler.js
require('dotenv').config();
const { sendDirectMessage } = require('./instagram-client');

// Handler for incoming IG messaging events
async function handleIncomingMessage(event) {
  const senderId = event.sender?.id;
  const msg      = event.message?.text;

  // Skip any non-text events (e.g. stickers, attachments)
  if (!senderId || typeof msg !== 'string') {
    console.log('⏭ Unsupported or empty message, skipping.');
    return;
  }

  console.log(`↪️ Echoing back to ${senderId}: "${msg}"`);
  try {
    await sendDirectMessage(senderId, `You said: "${msg}"`);
  } catch (err) {
    console.error('❌ Error sending echo DM:', err.response?.data || err.message);
  }
}

module.exports = { handleIncomingMessage };

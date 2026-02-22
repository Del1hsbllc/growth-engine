require('dotenv').config();
const { sendDirectMessage } = require('./instagram-client');

(async () => {
  // pick any one of your creator IDs
  const CREATOR = '9720603191381080';
  await sendDirectMessage(
    CREATOR,
    'Hey Alice—test DM from your live Page token!'
  );
})();

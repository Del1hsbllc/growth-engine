// fb-ad-client.js
require('dotenv').config();
const axios = require('axios');

const ACCESS_TOKEN   = process.env.FB_ADS_TOKEN;
const ACT_ACCOUNT_ID = process.env.FB_ADS_ACCOUNT_ID; // "act_<your_ad_account_id>"
const FB_PAGE_ID     = process.env.FB_PAGE_ID;       // your Facebook Page ID

async function createCampaign({
  name,
  objective,
  status = 'PAUSED',
  buying_type = 'AUCTION',
  special_ad_categories = []
}) {
  const url    = `https://graph.facebook.com/v22.0/${ACT_ACCOUNT_ID}/campaigns`;
  const params = {
    access_token: ACCESS_TOKEN,
    name,
    objective,
    status,
    buying_type,
    special_ad_categories: JSON.stringify(special_ad_categories),
  };
  const res = await axios.post(url, null, { params });
  return res.data.id;
}

async function createAdSet({
  campaignId,
  daily_budget,
  targeting = {},
  start_time,
  end_time,
  bid_strategy = 'LOWEST_COST_WITHOUT_CAP'
}) {
  const url = `https://graph.facebook.com/v22.0/${ACT_ACCOUNT_ID}/adsets`;

  const igTargeting = {
    ...(targeting.geo_locations && { geo_locations: targeting.geo_locations }),
    publisher_platforms: ['instagram'],
    instagram_positions: ['story'], // or ['feed','story']
    device_platforms: ['mobile']
  };

  const params = {
    access_token:      ACCESS_TOKEN,
    name:              `AS – ${campaignId}`,
    campaign_id:       campaignId,
    daily_budget:      daily_budget * 100, // in cents
    billing_event:     'IMPRESSIONS',
    optimization_goal: 'REACH',
    bid_strategy,
    start_time,
    end_time,
    targeting:         JSON.stringify(igTargeting),
    status:            'PAUSED'
  };
  const res = await axios.post(url, null, { params });
  return res.data.id;
}

async function createAdCreative({ link_url, message }) {
  const url    = `https://graph.facebook.com/v22.0/${ACT_ACCOUNT_ID}/adcreatives`;
  const params = {
    access_token: ACCESS_TOKEN,
    name:          `Creative – ${Date.now()}`,
    object_story_spec: JSON.stringify({
      page_id: FB_PAGE_ID,
      // instagram_actor_id: <removed>,
      link_data: { link: link_url, message }
    })
  };
  const res = await axios.post(url, null, { params });
  return res.data.id;
}

async function createAd({ name, adset_id, creative_id, status = 'PAUSED' }) {
  const url    = `https://graph.facebook.com/v22.0/${ACT_ACCOUNT_ID}/ads`;
  const params = {
    access_token: ACCESS_TOKEN,
    name,
    adset_id,
    creative: JSON.stringify({ creative_id }),
    status
  };
  const res = await axios.post(url, null, { params });
  return res.data.id;
}

module.exports = {
  createCampaign,
  createAdSet,
  createAdCreative,
  createAd
};

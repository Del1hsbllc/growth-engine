
require('dotenv').config();

// ── Shared service catalog (populated below) ─────────────────────────────────
let allServices = [];

// ── QQtube defaults (to match drip-engine.js) ───────────────────────────────
const DEFAULT_BATCH_SIZE = parseInt(process.env.QQTUBE_QUANTITY, 10) || 500;
const CHECK_INTERVAL     = parseInt(process.env.CHECK_INTERVAL_MS, 10) || 60_000;

// Core validators & QQ-services
const { validateGPTSelection } = require('./lib/service-validator');
const { refreshServices, filterValidServices } = require('./lib/qq-services');

// Utilities
const fs = require('fs');
const { setTimeout: wait } = require('timers/promises');
const inquirerPkg = require('inquirer');
const inquirer    = inquirerPkg.default || inquirerPkg;
const schedule    = require('node-schedule');
const axios       = require('axios');

// ── Scheduler jobs registry ─────────────────────────────────────────────────
const jobs = [];  // holds all scheduled jobs so we can cancel on shutdown

// ChatGPT helpers
const { analyzeRatios, pickQQServices } = require('./lib/chatgpt-client');

// Map IG IDs → names
const CREATOR_MAP = {
  '17841466772935550': 'Alice',
  '17841447237704255': 'Bob',
  '17841400209790663': 'Carla',
  '17841467670960074': 'Dan',
  '17841444907901048': 'Eva',
  '17841401626634189': 'Frank',
  '17841401260056291': 'Grace',
  '17841400045270728': 'Henry',
  '17841448422104503': 'Ivy',
  '17841409079374069': 'James'
};
const CREATOR_IDS = process.env.CREATOR_IDS.split(',').map(s => s.trim());

// IG DM helper
const { sendDirectMessage } = require('./instagram-client');

// ── QQTUBE_URL placeholder ───────────────────────────────────────────────────
let QQTUBE_URL;

// ── Drip Engine (real implementation) ───────────────────────────────
const {
  addMicroBatch: _realAddMicroBatch,
  startDripLoop,
  getCurrentStats
} = require('./drip-engine');

// ── Wrapper enforcing per‐service minimums & increments ─────────────
const BATCH_LOG = process.env.TEST_MODE === 'true'
  ? 'batch_log.json'
  : null;

async function addMicroBatch({ serviceId, quantity, phase, metric, url, ...rest }) {
  // 1) find rules
  const svc     = allServices.find(s => +s.id_service === +serviceId);
  const { min: minQty = 0, increment: inc = 1 } = svc?.prices?.[0] || {};

  // 2) enforce min & round to nearest increment
  let toSend = Math.max(quantity, minQty);
  toSend     = Math.ceil(toSend / inc) * inc;

  console.log(
    `🔄 [${phase}:${metric}] Adjusted quantity from ${quantity} → ${toSend}` +
    ` (min=${minQty}, inc=${inc})`
  );

  // 3) in TEST_MODE you still log & simulate
  if (process.env.TEST_MODE === 'true') {
    console.log('[SIM-BATCH]', { phase, metric, serviceId, quantity: toSend, url, ...rest });
    fs.appendFileSync(BATCH_LOG, JSON.stringify({ phase, metric, serviceId, quantity: toSend, url, ...rest }) + '\n');
    return { status: 'simulated' };
  }

  // 4) real call MUST use toSend
  return _realAddMicroBatch({
    serviceId,
    quantity: toSend,   // ← CORRECT: always use the adjusted amount
    url,
    phase,
    metric,
    ...rest
  });
}

// FB/IG webhook subscription
async function ensurePageSubscriptions() {
  try {
    await axios.post(
      `https://graph.facebook.com/v22.0/${process.env.IG_BUSINESS_ACCOUNT_ID}/subscribed_apps`,
      null,
      {
        params: {
          access_token: process.env.IG_PAGE_ACCESS_TOKEN,
          subscribed_fields: 'feed'
        }
      }
    );
    console.log('✅ Subscribed IG account to webhook field: feed');
  } catch (e) {
    console.warn('⚠️ Couldn’t subscribe IG account:', e.response?.data || e.message);
  }
}

// FB Ads, creator stubs, QQ client
const {
  createCampaign,
  createAdSet,
  createAdCreative,
  createAd
} = require('./fb-ad-client');
const { likeWithCreators, commentWithCreators } = require('./creator-client');

/**
 * Fully builds and launches a retargeting Ad:
// ENV validation
const { POST_URL, VIEW_TARGET: VT_RAW, TEST_MODE: TM_RAW } = process.env;
if (
  !POST_URL ||
  !VT_RAW ||
  !process.env.CREATOR_IDS ||
  !process.env.IG_PAGE_ACCESS_TOKEN ||
  !process.env.IG_BUSINESS_ACCOUNT_ID
) {
  console.error('❌ Missing required .env vars');
  process.exit(1);
}

// ENV flags & batch sizes
const TEST_MODE  = TM_RAW === 'true';
const VIEW_TARGET = parseInt(VT_RAW, 10);
const PH1_BATCH  = Math.ceil(VIEW_TARGET * 0.30);
const PH2_BATCH  = Math.ceil(VIEW_TARGET * 0.10);
const PH3_DAY2   = Math.ceil(VIEW_TARGET * 0.30);
const PH3_DAY3   = VIEW_TARGET - (PH1_BATCH + PH2_BATCH + PH3_DAY2);

// Delays configuration
const realDelays = {
  warmup: 30 * 60 * 1000,
  phase1: 10 * 60 * 1000,
  phase2: 60 * 60 * 1000,
  day2:   24 * 60 * 60 * 1000,
  day3:   48 * 60 * 60 * 1000,
};
const testDelays = {
  warmup: 30 * 1000,
  phase1: 10 * 1000,
  phase2: 20 * 1000,
  day2:   30 * 1000,
  day3:   40 * 1000,
};
// Delay helper
const DELAY = phaseKey => {
  const ms = TEST_MODE ? testDelays[phaseKey] : realDelays[phaseKey];
  return wait(ms);
};

// Interactive prompts
async function askPostGoals() {
  return inquirer.prompt([
    { name: 'followers', type: 'number', message: 'Followers to gain?' },
    { name: 'likes',     type: 'number', message: 'Likes goal?' },
    { name: 'comments',  type: 'number', message: 'Comments goal?' },
    { name: 'saves',     type: 'number', message: 'Saves goal?' },
    { name: 'shares',    type: 'number', message: 'Shares goal?' },
  ]);
}

async function askCreators(ids) {
  return inquirer.prompt([{
    name: 'chosen',
    type: 'checkbox',
    message: 'Which creator IDs to include?',
    choices: ids
  }]);
}

function showWarmupChecklist() {
  console.log(
`🔥 Warm-up Checklist:
  • T–30m: 5 alt profiles like & comment
  • T–20m: alts reply to 1–2 DMs each
  • T–10m: schedule story sticker
  • T–5m : finalize post copy & hashtags`
  );
}

// ── Creator reminder scheduler (per-window caps, stops after 2 runs) ─────────────────────
const WINDOW_MS = TEST_MODE
  ? 1 * 60 * 1000           // 1m in test
  : 2 * 60 * 60 * 1000;     // 2h in prod

/**
 * Schedule up to `maxRuns` reminders for each creator, one per WINDOW_MS,
 * then auto-cancel.  Failures in sending won’t abort the engine.
 */
function scheduleCreatorReminders(creators, maxRuns = 2) {
  const now = Date.now();
  const firstRun = TEST_MODE
    ? new Date(now + WINDOW_MS)
    : new Date(Math.ceil(now / WINDOW_MS) * WINDOW_MS);
  const fmt = d => d.toTimeString().slice(0,5);

  creators.forEach(id => {
    const name = CREATOR_MAP[id] || id;
    let runs = 0;

    const job = schedule.scheduleJob(firstRun, async function sendReminder() {
      runs++;
      if (runs > maxRuns) {
        job.cancel();
        console.log(`🛑 Stopping reminders for ${name} after ${maxRuns} runs.`);
        return;
      }

      const windowStart = new Date();
      const windowEnd   = new Date(windowStart.getTime() + WINDOW_MS);
      const label       = `${fmt(windowStart)}–${fmt(windowEnd)}`;

      const msg =
        `Hey ${name}—between ${label} please:\n` +
        `• Up to 8 likes\n` +
        `• Up to 2 comments\n` +
        `• Up to 2 saves\n` +
        `• Up to 2 shares\n` +
        `Spacing actions ≥ 60 s apart.`;

      // ← PROTECTED SEND
      try {
        await sendDirectMessage(id, msg);
        console.log(`✉️ Reminder sent to ${name} (${runs}/${maxRuns}):`, msg);
      } catch (err) {
        console.error(
          `⚠️ Failed to send reminder to ${name} (run ${runs}/${maxRuns})—continuing anyway:`,
          err
        );
      }

      // schedule next window regardless of success/failure
      const nextWindow = new Date(windowStart.getTime() + WINDOW_MS);
      job.reschedule(nextWindow);
    });

    jobs.push(job);
    console.log(
      `🔔 Scheduled ${maxRuns} reminders for ${name}. First run at ${firstRun.toLocaleTimeString()}`
    );
  });
}

// no changes needed here, but keep it nearby for service validation
function validateServiceIds(ids) {
  if (!ids || ids.length === 0) {
    throw new Error('No service IDs provided');
  }
  if (ids.some(id => typeof id !== 'number')) {
    throw new Error('Invalid service ID format');
  }
}

// ── monitorAndInject ──────────────────────────────────────────────────────
/**
 * Poll QQtube stats, inject micro-batches if behind,
 * and stop once we hit the goal or exhaust attempts.
 *
 * @param {string} submissionId
 * @returns {Promise<boolean>}  true = goal reached, false = gave up
 */
async function monitorAndInject(submissionId) {
  const maxAttempts = 10;
  let attempt = 0;
  const _isTest = Boolean(process.env.TEST_MODE);
  void _isTest;

  while (++attempt <= maxAttempts) {
    let stats;
    try {
      stats = await getCurrentStats(submissionId);
    } catch (err) {
      console.error(`❌ [monitor] Error fetching stats (attempt ${attempt}):`, err.message);
      await new Promise(r => setTimeout(r, CHECK_INTERVAL));
      continue;
    }

    const sent       = Number(stats.sent_count)   || 0;
    const want       = Number(stats.wanted_count) || 0;
    const statusName = (stats.status?.name || stats.status || '').toLowerCase();

    console.log(`📊 [monitor] Progress (attempt ${attempt}): ${sent}/${want} delivered (status: ${statusName})`);

    // No goal => done
    if (want === 0) {
      console.log('ℹ️ [monitor] Zero goal—considered complete.');
      return true;
    }

    // Completed or truly hit the goal
    if (statusName === 'completed' || sent >= want) {
      console.log('✅ [monitor] Target reached—stopping monitor loop.');
      return true;
    }

    // Underlying service error => retry
    if (statusName === 'error') {
      console.warn('⚠️ [monitor] QQtube returned "error" status—retrying after delay.');
      await new Promise(r => setTimeout(r, CHECK_INTERVAL));
      continue;
    }

    // Otherwise inject the missing quantity
    const behind = want - sent;
    const toSend = Math.min(behind, DEFAULT_BATCH_SIZE);
    console.log(`⚠️ [monitor] Behind by ${behind}; injecting batch of ${toSend}`);

    try {
      await addMicroBatch({
        serviceId: process.env.QQTUBE_SERVICE_ID,
        quantity:  toSend,
        phase:     'monitor',
        metric:    'views'
      });
    } catch (err) {
      console.error(`❌ [monitor] Error during addMicroBatch:`, err.message);
    }

    await new Promise(r => setTimeout(r, CHECK_INTERVAL));
  }

  console.warn(`⚠️ [monitor] Hit max attempts (${maxAttempts})—giving up.`);
  return false;
}


/**
 * Fully builds and launches a retargeting ad:
 * 1) Campaign (PAUSED)
 * 2) Ad Set (3-day run)
 * 3) Creative (link_data → your Reel)
 * 4) Ad (ACTIVE)
 */
async function launchRetargetAd(mediaId, dailyBudget) {
  // 1) Campaign
  const { id: campaignId } = await createCampaign({
    name:         `Retarget – ${mediaId}`,
    objective:    'OUTCOME_TRAFFIC',
    status:       'PAUSED',
    buying_type:  'AUCTION',
    special_ad_categories: []
  });

  // 2) Ad Set (3 days from now)
  const { id: adSetId } = await createAdSet({
    campaign_id:  campaignId,
    daily_budget: dailyBudget,
    start_time:   new Date().toISOString(),
    end_time:     new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    targeting: {
      custom_audiences:   [{ id: mediaId }],
      publisher_platforms:['instagram'],
      instagram_positions:['feed','story']
    }
  });

  // 3) Creative
  const { id: creativeId } = await createAdCreative({
    page_id:            process.env.FB_PAGE_ID,
    instagram_actor_id: process.env.INSTAGRAM_ACCOUNT_ID,
    link_url:           QQTUBE_URL,
    message:            '🔥 Check out our latest post!'
  });

  // 4) Ad (activate immediately)
  const { id: adId } = await createAd({
    name:        `Ad – ${mediaId}`,
    adset_id:    adSetId,
    creative_id: creativeId,
    status:      'ACTIVE'
  });

  console.log('▶️ Retarget ad launched:', adId);
}

// ─── Phase 2 ───────────────────────────────────────────────────────────────
async function phase2Build(media, chosenIds) {
  await DELAY('phase2');
  console.log(`⏳ [Phase 2] seeding ${PH2_BATCH} views…`);
  await addMicroBatch({
    serviceId: chosenIds[0],
    quantity:  PH2_BATCH,
    url:       QQTUBE_URL,
    phase:     'phase2',
    metric:    'views'
  });

  await likeWithCreators(media.permalink, CREATOR_IDS);
  await commentWithCreators(media.permalink, CREATOR_IDS, [
    'Still climbing! 🚀',
    'Loving the momentum here!',
    'Tag a friend who needs to see this.'
  ]);

  // Phase 2 retarget
  try {
    await launchRetargetAd(media.id, TEST_MODE ? 2 : 10);
  } catch (err) {
    console.error('❌ Phase 2 retarget error:', err);
  }
}

// ─── Phase 3 Day 2 ─────────────────────────────────────────────────────────
async function phase3Day2(media, chosenIds) {
  await DELAY('day2');
  console.log(`⏳ [Phase 3 Day 2] seeding ${PH3_DAY2} views…`);
  await addMicroBatch({
    serviceId: chosenIds[0],
    quantity:  PH3_DAY2,
    url:       QQTUBE_URL,
    phase:     'day2',
    metric:    'views'
  });

  await likeWithCreators(media.permalink, CREATOR_IDS);
  await commentWithCreators(media.permalink, CREATOR_IDS, [
    'Day 2 and still going strong!',
    'This is wild—who else is watching?'
  ]);

  // Phase 3 Day 2 retarget
  try {
    await launchRetargetAd(media.id, TEST_MODE ? 3 : 15);
  } catch (err) {
    console.error('❌ Phase 3 Day 2 retarget error:', err);
  }
}

// ─── Phase 3 Day 3 ─────────────────────────────────────────────────────────
async function phase3Day3(media, chosenIds) {
  await DELAY('day3');
  console.log(`⏳ [Phase 3 Day 3] seeding ${PH3_DAY3} views…`);
  await addMicroBatch({
    serviceId: chosenIds[0],
    quantity:  PH3_DAY3,
    url:       QQTUBE_URL,
    phase:     'day3',
    metric:    'views'
  });

  await likeWithCreators(media.permalink, CREATOR_IDS);
  await commentWithCreators(media.permalink, CREATOR_IDS, [
    'Final wave! Let’s finish strong!',
    'Who’s seen the full story yet?'
  ]);

  // Phase 3 Day 3 retarget
  try {
    await launchRetargetAd(media.id, TEST_MODE ? 5 : 25);
  } catch (err) {
    console.error('❌ Phase 3 Day 3 retarget error:', err);
  }
}

// ── Background engine startup ────────────────────────────────────────────────
async function startBackgroundEngine(media, chosenIds, goals) {
  try {
    // ensure we have a valid list of creator IDs
    validateServiceIds(chosenIds);

    // ensure our URL + service are set
    if (!QQTUBE_URL) {
      throw new Error('QQTUBE_URL not set — did you fetch media before calling startBackgroundEngine?');
    }
    const mainServiceId = Number(process.env.QQTUBE_SERVICE_ID);
    if (!mainServiceId) {
      throw new Error('QQTUBE_SERVICE_ID not configured');
    }

    // 1) Place one big “views” order and grab its submission ID
    const totalViews = goals.views;
    console.log(`📦 Placing main views order of ${totalViews} via service ${mainServiceId}…`);
    const resp = await addMicroBatch({
      serviceId: mainServiceId,
      quantity:  totalViews,
      url:       QQTUBE_URL,
      phase:     'startup',    // for logging clarity
      metric:    'views'
    });

    // 2) Figure out submissionId
    let submissionId;
    if (TEST_MODE) {
      submissionId = 'SIMULATED_SUB_ID';
      console.log('🧪 TEST_MODE: using fake submissionId =', submissionId);
    } else {
      if (!resp.id_service_submission) {
        throw new Error('❌ QQtube did not return id_service_submission');
      }
      submissionId = resp.id_service_submission;
      console.log('📦 Main views order placed, submissionId =', submissionId);
    }

    // 3) Kick off the micro-batch drip loop
    startDripLoop(submissionId);

    // 4) Monitor that “views” submission & inject any gaps
    const finished = await monitorAndInject(submissionId);
    if (finished) {
      console.log('🏁 All views delivered—skipping Phases 2 & 3.');
    } else {
      // 5) If we didn’t hit the full target, continue with Phases 2 & 3…
      console.log('🚀 Monitor didn’t finish—continuing with Phases 2 & 3…');
      await phase2Build(media, chosenIds);
      await phase3Day2(media, chosenIds);
      await phase3Day3(media, chosenIds);
    }

  } catch (e) {
    console.error('❌ Engine startup failed:', e);
    process.exit(1);
  }
}


// kill-switch
process.on('SIGINT', async () => {
  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: '🛑 Abort ALL operations and scheduled jobs?',
    default: false
  }]);
  if (confirm) {
    jobs.forEach(j => j.cancel && j.cancel());
    console.log('🔴 All operations cancelled.');
    process.exit(0);
  }
});

// Main orchestrator
async function handleNewMedia({ media_id }) {

  console.log(`\n🚀 New post triggered: ${media_id}`);

  await ensurePageSubscriptions();

// ── Creator DM Smoke-Test ────────────────────────────────────────────────────
const { testId } = await inquirer.prompt([{
  type: 'input',
  name: 'testId',
  message: 'Enter the creator ID you want to test a DM for:'
}]);
try {
  console.log(`✉️ Sending a test DM to ${testId}…`);
  await sendDirectMessage(testId,
    'Test DM: “Hey there! This is a smoke-test from your growth engine.”'
  );
  console.log('✅ Test DM sent successfully');
} catch (err) {
  console.error('❌ Test DM failed:', err.response?.data || err.message);
}
// ─────────────────────────────────────────────────────────────────────────────


  // ── Fetch media ───────────────────────────────────────────────────────────────
  let media;
  try {
    const resp = await axios.get(
      `https://graph.facebook.com/v22.0/${media_id}`,
      {
        params: {
          fields: 'id,permalink,caption,timestamp',
          access_token: process.env.IG_PAGE_ACCESS_TOKEN
        }
      }
    );
    media = resp.data;
    // assign into our local variable, not into process.env
    QQTUBE_URL = media.permalink;
    console.log("✅ QQTUBE_URL is now:", QQTUBE_URL);
    console.log('ℹ️ Overrode QQTUBE_URL to:', QQTUBE_URL);
    console.log('Fetched media details:', media);
  } catch (e) {
    console.error('❌ Fetch failed:', e.response?.data || e.message);
    return;
  }

  // ── Ask to proceed ────────────────────────────────────────────────────────────
  const { proceed } = await inquirer.prompt([{
    type: 'confirm',
    name: 'proceed',
    message: 'Run growth engine on this post?',
    default: true
  }]);

  if (!proceed) {
    console.log('⏭ Post skipped.');
    return;
  }

  // A) Niche & Goals
  const { niche } = await inquirer.prompt([{
    name: 'niche',
    type: 'input',
    message: 'What niche/category is this post in?'
  }]);
  const goals = await askPostGoals();

// ── Add views so our proportional drip can allocate them ─────────
goals.views = VIEW_TARGET;
// ─────────────────────────────────────────────────────────────────


  // A.1) Geo Targeting
  const { geo } = await inquirer.prompt([{
    name: 'geo',
    type: 'list',
    message: 'Select target geography:',
    choices: ['Global', 'United States', 'Nigeria', 'India', 'Brazil'],
    default: 'Global'
  }]);
  console.log(`🌍 Geo-filtering services for: ${geo}`);

// === SERVICE LOADING, RATIO CHECK, SELECTION & VALIDATION ===================
console.log('🌐 Refreshing service catalog…');
allServices = await refreshServices();

// If Geo is “Global”, include all IG services; otherwise apply geo filter
const validServices = geo.toLowerCase() === 'global'
  ? allServices.filter(s => s.platforms.includes('instagram') && s.status === 'active')
  : filterValidServices(allServices, 'instagram', geo);

if (!validServices.length) {
  console.error('❌ No valid Instagram services available');
  process.exit(1);
}


// B) Ratio check
console.log('🧠 Checking ratios…');
let ratioRes;
try {
  ratioRes = await analyzeRatios({ niche, goals });
} catch (e) {
  console.error('❌ Ratio check error:', e);
  ratioRes = { balanced: true, message: 'Default: assumed balanced' };
}
if (!ratioRes.balanced) {
  console.log(ratioRes.message);
  const { retry } = await inquirer.prompt([{
    type: 'confirm',
    name: 'retry',
    message: 'Ratios unbalanced—retry?',
    default: true
  }]);
  if (retry) return handleNewMedia({ media_id });
  console.log('⚠️ Proceeding with unbalanced goals.');
} else {
  console.log('✅ Ratios balanced:', ratioRes.message);
}

  // C) Service selection & validation
let chosenIds;
try {
  console.log('🧠 Requesting GPT service picks…');
  const { services: picks } = await pickQQServices({
    niche,
    goals,
    services: validServices,
    geoFilter: geo
  });
  console.log('🧠 GPT pickQQServices →', picks);

  // 1️⃣ Pre-filter any stray IDs
  const validIdSet = new Set(validServices.map(s => s.id_service));
  const filteredPicks = picks.filter(id => validIdSet.has(id));
  const dropped = picks.filter(id => !validIdSet.has(id));
  if (dropped.length) {
    console.log(`⚠️ Dropped invalid GPT picks: ${dropped.join(', ')}`);
  }
  console.log('✅ GPT picks after catalog filter →', filteredPicks);

  // 2️⃣ **Now** pass the full objects array into validateGPTSelection**
  const validation = validateGPTSelection(
    filteredPicks,
    validServices         // ← array of service objects, each has id_service
  );
  console.log('🕵️‍♂️ Validation Report:');
  console.table(validation);

  // 3️⃣ Decide final picks or fallback
  if (validation.valid.length === 0) {
    console.log(
      '❗ All GPT picks invalid → falling back to top 3 “views” Instagram services based on price'
    );
    chosenIds = validServices
      .filter(s => s.capabilities.includes('views'))
      .sort((a, b) => a.prices[0].price - b.prices[0].price)
      .slice(0, 3)
      .map(s => s.id_service);
  } else {
    chosenIds = validation.valid;
  }

  console.log('✅ Final chosen service IDs:', chosenIds);

    // ── Facebook Ads Engagement Mixer ─────────────────────────────
  console.log('🔄 Mixing ad budgets based on engagement goals…');
  // Allocate a portion of your daily budget per metric
  const totalBudget = TEST_MODE ? 5 : 50; // example daily budget
  const budgetPerMetric = {};
  const metrics = ['likes','comments','saves','shares'];
  const metricWeights = { likes: goals.likes, comments: goals.comments, saves: goals.saves, shares: goals.shares };
  const weightSum = metrics.reduce((sum, m) => sum + metricWeights[m], 0);
  metrics.forEach(m => {
    budgetPerMetric[m] = Math.round((metricWeights[m] / weightSum) * totalBudget);
  });

  // Create paused campaigns per metric
  for (const m of metrics) {
    try {
      const ad = await createCampaign({
        name: `Ad Mixer – ${m} – ${media.id}`,
        objective: 'OUTCOME_ENGAGEMENT',
        status: 'ACTIVE',
        daily_budget: budgetPerMetric[m],
        targeting: { custom_audience: media.id }
      });
      console.log(`✅ Mixer ad for ${m} created (budget $${budgetPerMetric[m]}):`, ad.id);
    } catch (err) {
      console.error(`❌ Failed to create mixer ad for ${m}:`, err.message);
    }
  }
  // ───────────────────────────────────────────────────────────────


  // 4️⃣ Final sanity check (should now be no-ops)
  const bad = chosenIds.filter(id => !validIdSet.has(id));
  if (bad.length) {
    console.warn(`⚠️ Removing invalid service IDs: ${bad.join(', ')}`);
    chosenIds = chosenIds.filter(id => validIdSet.has(id));
    console.log('✅ Filtered valid chosen service IDs:', chosenIds);
  }

} catch (err) {
  console.error('❌ Service selection failed:', err);
  process.exit(1);
}
// ==============================================================================
// ── Build & filter per-metric service pools (only from validServices) ─────────
const metrics = ['views','likes','comments','saves','shares','followers'];
const metricServices = {};

for (const metric of metrics) {
  // 1) gather all active IG services that support this metric, sorted by price
  const candidates = validServices
    .filter(svc => svc.capabilities.includes(metric))
    .sort((a, b) => a.prices[0].price - b.prices[0].price);

  // 2) take the top 3 cheapest
  const topThree = candidates.slice(0, 3);

  // 3) no more “drop if goal < min” — just include them all and rely
  //    on addMicroBatch() to bump your order up to each svc’s min/inc
  const filtered = topThree;

  // 4) record just their IDs
  metricServices[metric] = filtered.map(svc => svc.id_service);
}

console.log('✅ Filtered metric pools (let addMicroBatch handle mins & incs):', metricServices);
// ─────────────────────────────────────────────────────────────────────────────

// === Phase bucket definitions & helper (now that 'goals' is in scope) ===
const phaseBuckets = {
  phase1: PH1_BATCH,
  phase2: PH2_BATCH,
  day2:   PH3_DAY2,
  day3:   PH3_DAY3
};
const allMetrics = metrics; // reuse array
const totalGoals = Object.values(goals).reduce((sum, v) => sum + v, 0);

function computeQty(metric, phaseKey) {
  return Math.ceil(
    phaseBuckets[phaseKey] * (goals[metric] / totalGoals)
  );
}

// ── Drip one phase across metrics, delegating min/inc to addMicroBatch ─────────
async function seedPhase(phaseKey) {
  console.log('🔍 seedPhase sees QQTUBE_URL =', QQTUBE_URL);
  const total   = phaseBuckets[phaseKey];
  const postUrl = QQTUBE_URL;  // ← make sure this is set once at startup
  console.log(`⏳ [${phaseKey}] Dripping total ${total} across metrics`);

  for (const metric of allMetrics) {
    const qty      = computeQty(metric, phaseKey);

    // drop any services you’ve disabled on your end
    const services = metricServices[metric].filter(sid => {
  const svc = allServices.find(s => +s.id_service === +sid);
  return svc && svc.status === 'active';
});


    if (!services.length || qty === 0) continue;

    // split evenly; wrapper will enforce each service’s min/inc
    const raw = Math.ceil(qty / services.length);

    for (const sid of services) {
      console.log(`   • requested ${raw} ${metric} via ${sid}`);
      console.log(`→ about to drip ${phaseKey}:${metric} via addMicroBatch`);

      try {
        await addMicroBatch({
          serviceId: sid,
          quantity:  raw,
          phase:     phaseKey,
          metric,
          url:       postUrl
        });
      } catch (err) {
        console.error(
          `⚠️ [${phaseKey}:${metric}] addMicroBatch failed for service ${sid}:`,
          err.message || err
        );
        // continue on to next service
      }
    }
  }

  console.log(
    `✅ [${phaseKey}] Phase complete (errors logged but loop didn’t abort).`
  );
}

// ─────────────────────────────────────────────────────────────────────────────

// D) Warm-up + DMs
let { chosen: creatorIds } = await askCreators(CREATOR_IDS);

// If none selected, default to all
if (!creatorIds || creatorIds.length === 0) {
  console.log('⚠️ No creators selected—defaulting to all available creators.');
  creatorIds = CREATOR_IDS;
}

showWarmupChecklist();
const waitAmt = TEST_MODE ? testDelays.warmup/1000 : realDelays.warmup/60000;
console.log(`⏱ Waiting ${waitAmt}${TEST_MODE ? 's' : 'min'}…`);
await DELAY('warmup');

// 1) Schedule reminders **only in production**
if (!TEST_MODE) {
  console.log(
    `🔔 Scheduling reminders for: ${creatorIds.map(id => CREATOR_MAP[id] || id).join(', ')}`
  );
  scheduleCreatorReminders(creatorIds, /* maxRuns= */ 2);
} else {
  console.log('⚠️ Skipping creator reminders in TEST_MODE');
}

// 2) Run all drip phases
await seedPhase('phase1');
await DELAY('phase2');
await seedPhase('phase2');
await DELAY('day2');
await seedPhase('day2');
await DELAY('day3');
await seedPhase('day3');

// 3) Kick off the background engine
console.log('✅ Drip phases complete. Starting background engine…');
await startBackgroundEngine(media, chosenIds, goals);

// 4) Clean up reminder jobs (if any) and exit
if (jobs.length) {
  jobs.forEach(j => j.cancel && j.cancel());
  console.log('🛑 All scheduled reminder jobs cancelled.');
}

console.log('🎉 All phases (and background engine) complete.');
process.exit(0);
}

// CLI entrypoint
if (require.main === module) {
  handleNewMedia({ media_id: process.env.TEST_MEDIA || '' })
    .catch(err => {
      console.error(
        '❌ Orchestrator startup failed:',
        err.response?.data || err.message
      );
    });
}

module.exports = { handleNewMedia };


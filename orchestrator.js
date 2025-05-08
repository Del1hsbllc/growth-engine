// orchestrator.js
require('dotenv').config();
const { setTimeout: wait } = require('timers/promises');
const inquirerPkg = require('inquirer');
const inquirer    = inquirerPkg.default || inquirerPkg;
const schedule    = require('node-schedule');

// Instagram DM client
const { sendDirectMessage } = require('./instagram-client');

// ——— Lazy-load drip-engine API to avoid circular warnings ——————————
let startDripLoop, addMicroBatch, getCurrentStats;
function loadDripEngine() {
  const de = require('./drip-engine');
  startDripLoop   = de.startDripLoop;
  addMicroBatch   = de.addMicroBatch;
  getCurrentStats = de.getCurrentStats;
}

// FB Ads client
const { createCampaign } = require('./fb-ad-client');

// Creator engagement stubs
const { likeWithCreators, commentWithCreators, shareWithCreators } = require('./creator-client');

// QQtube direct submission for per-second drips
const { addSubmission } = require('./qq-client');

// ── ENV VALIDATION ────────────────────────────────────────────────────────────
const { POST_URL, VIEW_TARGET: VT_RAW, CREATOR_IDS: CR_RAW, TEST_MODE: TM_RAW } = process.env;
if (!POST_URL || !VT_RAW || !CR_RAW) {
  console.error('❌ Missing POST_URL, VIEW_TARGET or CREATOR_IDS in .env');
  process.exit(1);
}
const TEST_MODE   = TM_RAW === 'true';
const VIEW_TARGET = parseInt(VT_RAW, 10);
const CREATORS    = CR_RAW.split(',').map(s => s.trim());

// ── BATCH SIZES ───────────────────────────────────────────────────────────────
const PH1_BATCH = Math.ceil(VIEW_TARGET * 0.30);
const PH2_BATCH = Math.ceil(VIEW_TARGET * 0.10);
const PH3_DAY2  = Math.ceil(VIEW_TARGET * 0.30);
const PH3_DAY3  = VIEW_TARGET - (PH1_BATCH + PH2_BATCH + PH3_DAY2);

// ── DELAYS (includes automated warm-up) ────────────────────────────────────────
const realDelays = {
  warmup: 30 * 60 * 1000, // 30 minutes
  phase1: 10 * 60 * 1000, // 10 minutes
  phase2: 60 * 60 * 1000, // 60 minutes
  day2:   24 * 60 * 60 * 1000,
  day3:   48 * 60 * 60 * 1000
};
const testDelays = {
  warmup: 30 * 1000,  // 30 seconds
  phase1: 10 * 1000,  // 10 seconds
  phase2: 20 * 1000,  // 20 seconds
  day2:   30 * 1000,  // 30 seconds
  day3:   40 * 1000   // 40 seconds
};
const DELAY = key => wait(TEST_MODE ? testDelays[key] : realDelays[key]);

// ── INTERACTIVE & REMINDER HELPERS ───────────────────────────────────────────
async function askPostGoals() {
  return inquirer.prompt([
    { name: 'followers', message: 'Followers to gain?', type: 'number' },
    { name: 'likes',     message: 'Likes goal?',      type: 'number' },
    { name: 'comments',  message: 'Comments goal?',   type: 'number' },
    { name: 'saves',     message: 'Saves goal?',      type: 'number' },
    { name: 'shares',    message: 'Shares goal?',     type: 'number' }
  ]);
}
async function askCreators(allIds) {
  return inquirer.prompt([
    { name: 'chosen', message: 'Which creator IDs to include?', type: 'checkbox', choices: allIds }
  ]);
}
function showWarmupChecklist() {
  console.log(`\n🔥 Warm-up Checklist:`);
  console.log(`  • T–30m: 5 alt profiles like & comment`);
  console.log(`  • T–20m: alts reply to 1–2 DMs each`);
  console.log(`  • T–10m: schedule story sticker`);
  console.log(`  • T–5m : finalize post copy & hashtags\n`);
}
function formatTime(d) {
  return d.toTimeString().slice(0,5);
}

// ── CREATOR REMINDERS VIA INSTAGRAM DM ──────────────────────────────────────
function scheduleCreatorBatches(creators) {
  const start = new Date();
  const end   = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  schedule.scheduleJob(start, () => {
    creators.forEach(async id => {
      const msg =
        `Hey! 👋 Between ${formatTime(start)} and ${formatTime(end)}, please:\n` +
        `• ≤8 likes\n` +
        `• ≤2 comments\n` +
        `• ≤2 saves\n` +
        `• ≤2 shares\n` +
        `• ≤1 DM\n` +
        `(pace ≥60s/action)`;
      // send real Instagram DM
      await sendDirectMessage(id, msg);
    });
  });
}

// ── PER-SECOND MICRO-BATCH INJECTION ─────────────────────────────────────────
async function dripBySecond(totalViews, durationSec) {
  const interval = (durationSec * 1000) / totalViews;
  process.stdout.write(`Dripping ${totalViews} views over ${durationSec}s: `);
  for (let i = 0; i < totalViews; i++) {
    await wait(interval);
    await addSubmission(1);
    process.stdout.write('.');
  }
  console.log(' ✓');
}

// ── BACKGROUND PHASES & MONITOR ─────────────────────────────────────────────
async function phase1Seed()   { /* unchanged */ }
async function phase2Build()  { /* unchanged */ }
async function phase3Day2()   { /* unchanged */ }
async function phase3Day3()   { /* unchanged */ }
async function monitorAndInject() { /* unchanged */ }

function startBackgroundEngine() {
  loadDripEngine();
  startDripLoop();
  monitorAndInject();
  phase2Build();
  phase3Day2();
  phase3Day3();
}

// ── Orchestrates a new post: prompt → warm-up → drips → background ──────────
async function handleNewMedia() {
  console.log('\n🚀 New post triggered');

  loadDripEngine();

  // 1) Prompt for targets & creators
  await askPostGoals();
  const { chosen } = await askCreators(CREATORS);

  // 2) Show checklist & automated warm-up
  showWarmupChecklist();
  const waitVal = TEST_MODE
    ? testDelays.warmup / 1000  // in seconds
    : realDelays.warmup / 60000; // in minutes
  const unit = TEST_MODE ? 's' : 'min';
  console.log(`⏱ Waiting ${waitVal}${unit} for warm-up period...`);
  await DELAY('warmup');

  // 3) Schedule creator reminders
  scheduleCreatorBatches(chosen);

  // 4) Phase 1 per-second drip
  console.log(`Seeding ${PH1_BATCH} views over phase1 window...`);
  await dripBySecond(PH1_BATCH, (TEST_MODE ? testDelays.phase1 : realDelays.phase1) / 1000);

  // 5) Kick off background engine
  console.log('✅ Warm-up and Phase 1 complete. Starting background engine...');
  startBackgroundEngine();
}

// Auto-run when invoked directly
if (require.main === module) {
  handleNewMedia().catch(console.error);
}

module.exports = { handleNewMedia };

// lib/service-validator.js
const path = require('path');
require(path.resolve(__dirname, '../services/qq-services.json')); // ensure catalog exists at load time

/**
 * Validates GPT-selected service IDs against a list of pre-filtered, valid services.
 * @param {number[]} selectedIds  IDs returned by GPT
 * @param {object[]} validServices List of valid service objects with id_service field
 * @returns {{ valid: number[], invalid: { id: number, reason: string }[] }}
 */
function validateGPTSelection(selectedIds, validServices) {
  const validIdSet = new Set(validServices.map(s => s.id_service));
  const report = { valid: [], invalid: [] };

  selectedIds.forEach(id => {
    if (validIdSet.has(id)) {
      report.valid.push(id);
    } else {
      report.invalid.push({ id, reason: 'Service not found in valid catalog' });
    }
  });

  return report;
}

module.exports = { validateGPTSelection };
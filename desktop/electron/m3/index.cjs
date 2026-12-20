'use strict';

/**
 * Natero M3 Domain Barrel Export (#14, #15, #16, #17, #51, #52, #53, #54)
 */

const workspaceSchema = require('./workspace-schema.cjs');
const workspaceAcl = require('./workspace-acl.cjs');
const ceoCopilot = require('./ceo-copilot.cjs');
const templates = require('./templates.cjs');
const fleetOps = require('./fleet-ops.cjs');
const automation = require('./automation.cjs');
const knowledge = require('./knowledge.cjs');
const inputMedia = require('./input-media.cjs');

module.exports = {
  ...workspaceSchema,
  ...workspaceAcl,
  ...ceoCopilot,
  ...templates,
  ...fleetOps,
  ...automation,
  ...knowledge,
  ...inputMedia,
};

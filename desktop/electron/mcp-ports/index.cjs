'use strict';

// SPDX-License-Identifier: Apache-2.0

const connectorRegistry = require('./connector-registry.cjs');
const designSystemPort = require('./design-system-port.cjs');
const qaTrackerPort = require('./qa-tracker-port.cjs');
const docsCommsPort = require('./docs-comms-port.cjs');

module.exports = {
  ...connectorRegistry,
  ...designSystemPort,
  ...qaTrackerPort,
  ...docsCommsPort,
};

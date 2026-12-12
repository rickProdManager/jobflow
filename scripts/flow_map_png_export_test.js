#!/usr/bin/env node
// Verifies pure Flow-map PNG export helpers without writing an image file.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const sandbox = { console, state: { applications: [], events: [] } };
vm.createContext(sandbox);

["js/config.js", "js/utils.js", "js/analytics.js"].forEach((file) => {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox);
});

const dimensions = sandbox.flowMapSvgDimensions("0 0 1600 900");
assert.equal(dimensions.width, 1600);
assert.equal(dimensions.height, 900);
assert.equal(sandbox.flowMapSvgDimensions("invalid"), null);
assert.equal(sandbox.flowMapPngScale(dimensions), 3);
assert.equal(sandbox.flowMapPngScale({ width: 5200, height: 900 }), 1);
assert.equal(sandbox.flowMapPngFilename("2026-12-10"), "job-flow-one-page-2026-12-10.png");
assert.equal(sandbox.flowMapPngDataUrl("<svg />"), "data:image/svg+xml;charset=utf-8,%3Csvg%20%2F%3E");
assert.match(sandbox.flowMapExportStyle("roomy"), /font-size: 28px/);
assert.match(sandbox.flowMapExportStyle("comfortable"), /font-size: 16px/);

const analyticsSource = fs.readFileSync(path.join(root, "js/analytics.js"), "utf8");
assert.match(analyticsSource, /data-download-flow-png/);
assert.match(analyticsSource, /data:image\/svg\+xml/);
assert.match(analyticsSource, /image\/png/);
assert.doesNotMatch(analyticsSource, /image\/jpeg/);

console.log("Flow map PNG export test passed");

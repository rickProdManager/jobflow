#!/usr/bin/env node
// Verifies lifecycle analytics use each application exactly once in its current state.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const sandbox = { console, state: { applications: [], events: [] } };
vm.createContext(sandbox);

["js/config.js", "js/utils.js", "js/models.js", "js/router.js", "js/analytics.js"].forEach((file) => {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox);
});
sandbox.visibleEvents = (events) => events.filter((event) => event.type !== "job_saved");

const application = (id, stage = "Applied", pathName = "direct") => ({
  id,
  companyName: `Example ${id}`,
  jobTitle: "Example role",
  applicationPath: pathName,
  stage,
  createdAt: "2026-01-01",
});
const event = (applicationId, type, occurredAt, extra = {}) => ({
  id: `${applicationId}-${type}-${occurredAt}`,
  applicationId,
  type,
  occurredAt,
  createdAt: `${occurredAt}T12:00:00Z`,
  ...extra,
});

const applications = [
  application("awaiting"),
  application("interview", "Applied", "referral"),
  application("cancelled"),
  application("screen", "Technical Screen", "headhunter"),
  application("offer", "Offer", "referral"),
  application("accepted", "Accepted"),
  application("rejected"),
  application("abandoned"),
  application("withdrawn", "Withdrawn"),
];
const scheduled = event("interview", "interview_scheduled", "2026-01-03", { scheduledFor: "2026-01-10" });
const cancelledScheduled = event("cancelled", "interview_scheduled", "2026-01-03", { scheduledFor: "2026-01-10" });
const events = [
  ...applications.map((app) => event(app.id, "application_submitted", "2026-01-01")),
  scheduled,
  cancelledScheduled,
  event("cancelled", "interview_cancelled", "2026-01-04", { scheduledEventId: cancelledScheduled.id, scheduledFor: "2026-01-10" }),
  event("rejected", "rejected", "2026-01-15"),
  event("abandoned", "abandoned_no_response", "2026-01-12"),
  event("accepted", "offer_accepted", "2026-01-20"),
];

sandbox.__testApplications = applications;
sandbox.__testEvents = events;
vm.runInContext("state.applications = __testApplications; state.events = __testEvents;", sandbox);

assert.equal(sandbox.currentPipelineState(applications[0]), "awaiting_review");
assert.equal(sandbox.currentPipelineState(applications[1]), "active_interviews");
assert.equal(sandbox.currentPipelineState(applications[2]), "awaiting_review", "a cancelled interview must not create an active interview process");
assert.equal(sandbox.currentPipelineState(applications[3]), "active_interviews");
assert.equal(sandbox.currentPipelineState(applications[4]), "offer");
assert.equal(sandbox.currentPipelineState(applications[5]), "accepted");
assert.equal(sandbox.currentPipelineState(applications[6]), "rejected");
assert.equal(sandbox.currentPipelineState(applications[7]), "abandoned");
assert.equal(sandbox.currentPipelineState(applications[8]), "withdrawn");
assert.equal(
  sandbox.applicationFlowRoute(applications[1]).find((step) => step.id === "in_progress").label,
  "Advanced to initial screening",
  "the Flow map must describe this as a cumulative advancement, not a current in-progress state",
);

const inventory = sandbox.pipelineInventory(applications);
assert.equal(inventory.reduce((total, state) => total + state.count, 0), applications.length, "current inventory must reconcile to the selected application total");
assert.equal(inventory.find((state) => state.id === "awaiting_review").count, 2);
assert.equal(inventory.find((state) => state.id === "active_interviews").count, 2);

const sourceRows = sandbox.sourceEffectiveness(applications);
assert.equal(sourceRows.find((row) => row.label === "Referral").interviewRate, 50, "source interview rate must use applications, not interview events");

const timing = sandbox.stageTimingMetrics(applications);
assert.equal(timing.firstInterview.count, 1, "cancelled interviews must not be included in timing");
assert.equal(timing.firstInterview.median, 9);
assert.equal(timing.recordedOutcome.count, 3);
assert.equal(timing.recordedOutcome.median, 14);
assert.match(sandbox.renderPipelineFunnel(inventory, applications.length), /Awaiting review/);
assert.match(sandbox.renderSourceEffectiveness(sourceRows), /Reached interview/);
assert.match(sandbox.renderStageTiming(timing), /To first interview/);

const interviewTimelineRows = sandbox.interviewScheduleTimelineRows(applications);
assert.deepEqual(
  interviewTimelineRows.map((row) => row.app.id),
  ["interview"],
  "the interview timeline must include only applications with non-cancelled interviews",
);
assert.equal(interviewTimelineRows[0].interviews[0].date, "2026-01-10", "the interview timeline must use the planned interview date");
assert.match(sandbox.renderInterviewScheduleTimeline(applications), /Interview 1/);
assert.match(sandbox.renderInterviewScheduleTimeline(applications), /Application submitted/);
assert.match(sandbox.renderInterviewScheduleTimeline(applications), /day.*so far/);
const activeInterviewDuration = sandbox.interviewProcessDuration(applications[1], "2026-01-20");
assert.equal(activeInterviewDuration.days, 19);
assert.equal(activeInterviewDuration.isOngoing, true);
const rejectedDuration = sandbox.interviewProcessDuration(applications[6], "2026-01-20");
assert.equal(rejectedDuration.days, 14);
assert.equal(rejectedDuration.isOngoing, false);

const rejectedInterviewApplication = application("rejected-interview", "Rejected");
sandbox.__testApplications = [rejectedInterviewApplication];
sandbox.__testEvents = [
  event("rejected-interview", "application_submitted", "2026-01-01"),
  event("rejected-interview", "interview_scheduled", "2026-01-03", { scheduledFor: "2026-01-10" }),
  event("rejected-interview", "rejected", "2026-01-15"),
];
vm.runInContext("state.applications = __testApplications; state.events = __testEvents;", sandbox);
const rejectedInterviewRows = sandbox.interviewScheduleTimelineRows([rejectedInterviewApplication]);
assert.equal(rejectedInterviewRows[0].rejection.date, "2026-01-15", "a recorded rejection must retain its date");
assert.match(sandbox.renderInterviewScheduleTimeline([rejectedInterviewApplication]), /Rejected/);
const interviewTimelineMapRoutes = sandbox.buildInterviewTimelineMapRoutes([rejectedInterviewApplication], { anonymizeCompanies: true });
assert.deepEqual(
  Array.from(interviewTimelineMapRoutes[0].steps, (step) => step.label),
  ["Application submitted", "Interview 1", "Rejected"],
  "the interview map must show submission, interviews, and a dated rejection endpoint",
);
assert.match(sandbox.renderInterviewTimelineMap([rejectedInterviewApplication], { anonymizeCompanies: true }), /Company A/);

const flowCountApplications = [applications[0], applications[1], rejectedInterviewApplication];
const flowCountEvents = [
  scheduled,
  event("rejected-interview", "interview_scheduled", "2026-01-03", { scheduledFor: "2026-01-10" }),
  event("rejected-interview", "rejected", "2026-01-15"),
];
sandbox.__testApplications = flowCountApplications;
sandbox.__testEvents = flowCountEvents;
vm.runInContext("state.applications = __testApplications; state.events = __testEvents;", sandbox);
const flowWithHistoricalInterview = sandbox.buildApplicationFlow(flowCountApplications);
assert.equal(
  flowWithHistoricalInterview.nodes.find((node) => node.id === "in_progress").value,
  2,
  "initial screening must cumulatively count both active and terminal interview processes",
);
assert.equal(
  sandbox.applicationFlowRoute(applications[0]).some((step) => step.id === "in_progress"),
  false,
  "applications without a recorded interview must remain at Submitted",
);

const abandonedInterviewApplication = application("abandoned-interview", "Abandoned");
sandbox.__testApplications = [abandonedInterviewApplication];
sandbox.__testEvents = [
  event("abandoned-interview", "application_submitted", "2026-01-01"),
  event("abandoned-interview", "interview_scheduled", "2026-01-03", { scheduledFor: "2026-01-10" }),
  event("abandoned-interview", "abandoned_no_response", "2026-01-16"),
];
vm.runInContext("state.applications = __testApplications; state.events = __testEvents;", sandbox);
const abandonedInterviewRows = sandbox.interviewScheduleTimelineRows([abandonedInterviewApplication]);
assert.equal(abandonedInterviewRows[0].abandonment.date, "2026-01-16", "a recorded abandonment must retain its date");
assert.match(sandbox.renderInterviewScheduleTimeline([abandonedInterviewApplication]), /Abandoned/);
const abandonedTimelineMapRoutes = sandbox.buildInterviewTimelineMapRoutes([abandonedInterviewApplication]);
assert.deepEqual(
  Array.from(abandonedTimelineMapRoutes[0].steps, (step) => step.label),
  ["Application submitted", "Interview 1", "Abandoned"],
  "the interview map must show a dated abandonment endpoint",
);

const sortApplications = [
  { ...application("first"), createdAt: "2026-01-02" },
  { ...application("interview-heavy"), createdAt: "2026-01-05" },
  { ...application("last"), createdAt: "2026-01-10" },
];
const sortEvents = [
  event("interview-heavy", "interview_scheduled", "2026-01-06", { scheduledFor: "2026-01-12" }),
  event("interview-heavy", "interview_scheduled", "2026-01-07", { scheduledFor: "2026-01-19" }),
];
sandbox.__testApplications = sortApplications;
sandbox.__testEvents = sortEvents;
vm.runInContext("state.applications = __testApplications; state.events = __testEvents;", sandbox);
const timelineRows = sortApplications.map((app) => {
  const steps = sandbox.applicationFlowRoute(app);
  return { app, steps, interviewCount: steps.filter((step) => step.phase === "interview").length };
});

vm.runInContext('state.timelineSort = "first-applied";', sandbox);
assert.deepEqual(
  [...timelineRows].sort(sandbox.compareApplicationTimelineRows).map((row) => row.app.id),
  ["first", "interview-heavy", "last"],
  "first-applied sort must order routes from earliest submission to latest",
);
vm.runInContext('state.timelineSort = "most-interviews";', sandbox);
assert.equal(
  [...timelineRows].sort(sandbox.compareApplicationTimelineRows)[0].app.id,
  "interview-heavy",
  "most-interviews sort must place the route with the most interview rounds first",
);
assert.equal(sandbox.validTimelineSort("most-interviews"), "most-interviews");
assert.equal(sandbox.validTimelineSort("unexpected"), "latest-activity");
assert.equal(sandbox.validFlowMapView("interview-timeline"), "interview-timeline");
assert.equal(sandbox.validFlowMapView("unexpected"), "flow");

console.log("Analytics test passed");

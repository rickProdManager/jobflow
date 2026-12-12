// Analytics view rendering, metrics, timelines, and SVG charts.

let flowMapResizeBound = false;
let flowMapResizeTimer = null;

function renderAnalytics() {
  const apps = analyticsApplications();
  const events = analyticsEvents(apps);
  const segmentCounts = countApplicationsBySegment(apps, state.analyticsSegment);
  const conversion = conversionMetrics(apps, events);
  const stale = apps.filter((app) => !isClosed(applicationStage(app)) && daysSince(lastActivityDate(app.id)) >= STALE_AFTER_DAYS).length;
  const withAnyDocs = apps.filter((app) => hasAnyDocument(app)).length;
  const withResume = apps.filter((app) => app.resumeName || app.resumePath).length;
  const withCoverLetter = apps.filter((app) => app.coverLetterName || app.coverLetterPath).length;
  const missingDocs = apps.filter((app) => !hasAnyDocument(app)).length;
  const tailoredDocs = apps.filter((app) => app.tailoredDocuments).length;
  const cadence = pipelineCadenceMetrics(apps);
  const salary = salaryAnalytics(apps);
  const privateAnalytics = privateAnalyticsMetrics(apps);

  document.getElementById("analyticsView").innerHTML = `
    <div class="page-header">
      <div>
        <p class="eyebrow">Dates become signal</p>
        <h2>Analytics</h2>
      </div>
    </div>
    <div class="panel analytics-filter-panel">
      <div class="analytics-controls">
        <label>
          Segment
          <select id="analyticsSegment">
            ${["stage", "path", "workMode", "tailored"].map((segment) => `<option value="${segment}" ${segment === state.analyticsSegment ? "selected" : ""}>${analyticsSegmentLabel(segment)}</option>`).join("")}
          </select>
        </label>
        <label>
          From
          <input id="analyticsFrom" type="date" value="${escapeHtml(state.analyticsFrom)}" />
        </label>
        <label>
          To
          <input id="analyticsTo" type="date" value="${escapeHtml(state.analyticsTo)}" />
        </label>
        <label>
          Chart
          <select id="analyticsChart">
            <option value="bars" ${state.analyticsChart === "bars" ? "selected" : ""}>Bars</option>
            <option value="donut" ${state.analyticsChart === "donut" ? "selected" : ""}>Donut</option>
            <option value="flow" ${state.analyticsChart === "flow" ? "selected" : ""}>Flow</option>
          </select>
        </label>
      </div>
    </div>
    <div class="layout-grid analytics-grid">
      <div class="panel panel-wide private-analytics-panel">
        <div class="panel-heading">
          <div>
            <h3>Current pipeline</h3>
            <p class="meta">Every selected application appears once, in its current state.</p>
          </div>
          <span class="analytics-total-badge">${apps.length} total</span>
        </div>
        ${renderPipelineFunnel(privateAnalytics.inventory, apps.length)}
      </div>
      <div class="panel private-analytics-panel">
        <div class="panel-heading">
          <div>
            <h3>Active pipeline aging</h3>
            <p class="meta">Time since submission for applications that still need attention.</p>
          </div>
        </div>
        ${renderPipelineAging(privateAnalytics.aging)}
      </div>
      <div class="panel private-analytics-panel">
        <div class="panel-heading">
          <div>
            <h3>Stage timing</h3>
            <p class="meta">Elapsed time among applications that reached the recorded milestone.</p>
          </div>
        </div>
        ${renderStageTiming(privateAnalytics.timing)}
      </div>
      <div class="panel panel-wide private-analytics-panel">
        <div class="panel-heading">
          <div>
            <h3>Source effectiveness</h3>
            <p class="meta">Interview and active-pipeline rates by application path.</p>
          </div>
        </div>
        ${renderSourceEffectiveness(privateAnalytics.sources)}
      </div>
      <div class="panel">
        <div class="panel-heading">
          <h3>${analyticsChartTitle()}</h3>
          ${state.analyticsChart === "flow" ? `<button type="button" class="mini-button" data-open-flow-map>Open full map</button>` : ""}
        </div>
        <div class="chart">${renderSelectedChart(segmentCounts, apps)}</div>
      </div>
      <div class="panel">
        <h3>Totals</h3>
        <div class="stats-grid">
          ${statCard(apps.length, "Applications")}
          ${statCard(events.length, "Activities")}
        </div>
      </div>
      <div class="panel">
        <h3>Outcomes</h3>
        <div class="stats-grid">
          ${statCard(conversion.applied, "Submitted")}
          ${statCard(conversion.interviewScheduled, "Interview scheduled")}
          ${statCard(conversion.interviewed, "Interviewed")}
          ${statCard(conversion.offers, "Offers")}
          ${statCard(conversion.accepted, "Accepted")}
          ${statCard(conversion.rejected, "Rejected")}
          ${statCard(conversion.abandoned, "Abandoned")}
          ${statCard(conversion.withdrawn, "Withdrawn")}
        </div>
      </div>
      <div class="panel">
        <h3>Age metrics</h3>
        ${renderAgeMetrics(apps)}
      </div>
      <div class="panel">
        <h3>Salary</h3>
        ${renderSalaryAnalytics(salary)}
      </div>
      <div class="panel">
        <h3>Activity cadence</h3>
        ${renderCadenceMetrics(cadence)}
      </div>
      <div class="panel panel-wide">
        <h3>Application timelines</h3>
        ${renderApplicationDurationBreakdown(apps)}
      </div>
      <div class="panel panel-wide private-analytics-panel">
        <div class="panel-heading">
          <div>
            <h3>Interview timeline</h3>
            <p class="meta">Applications that advanced to initial screening. Each bubble shows the planned interview date when available.</p>
          </div>
        </div>
        ${renderInterviewScheduleTimeline(apps)}
      </div>
      <div class="panel panel-wide document-coverage-panel">
        <h3>Document coverage</h3>
        <div class="stats-grid document-coverage-grid">
          ${statCard(withAnyDocs, "With documents")}
          ${statCard(withResume, "Resume tracked")}
          ${statCard(withCoverLetter, "Cover letter tracked")}
          ${statCard(tailoredDocs, "Marked tailored")}
          ${statCard(missingDocs, "Missing documents")}
          ${statCard(stale, "Stale active apps")}
        </div>
      </div>
      <div class="panel panel-wide">
        <h3>Submissions by week</h3>
        <div class="chart">${renderLineChart(submissionsByWeek(apps, events))}</div>
      </div>
    </div>
  `;

  bindAnalyticsControls();
}

function renderFlowMap() {
  bindFlowMapResponsiveSizing();
  const container = document.getElementById("flow-mapView");
  if (state.activeView !== "flow-map") {
    container.innerHTML = "";
    return;
  }

  const applications = analyticsApplications();
  const isFitLayout = state.flowMapLayout === "fit";
  const usesCompanyAliases = state.flowMapPrivacyMode;
  const isInterviewTimelineView = state.flowMapView === "interview-timeline";
  const canDownloadPng = isInterviewTimelineView || isFitLayout;
  container.innerHTML = `
    <div class="flow-map-page">
      <div class="page-header flow-map-header">
        <div>
          <p class="eyebrow">Application routes</p>
          <h2>${isInterviewTimelineView ? "Interview timeline map" : isFitLayout ? "One-page flow map" : "Detailed flow map"}</h2>
          <p class="meta">${isInterviewTimelineView ? "One route per application, with the submission, planned interview, and recorded outcome dates." : isFitLayout ? "Share-ready layout that uses the full page height without horizontal scrolling." : "Scrollable layout for inspecting individual routes in detail."}</p>
        </div>
        <div class="flow-map-actions">
          <div class="flow-map-layout-toggle" aria-label="Map view">
            <button type="button" class="mini-button ${!isInterviewTimelineView ? "is-active" : ""}" data-flow-map-view="flow" aria-pressed="${!isInterviewTimelineView}">Flow map</button>
            <button type="button" class="mini-button ${isInterviewTimelineView ? "is-active" : ""}" data-flow-map-view="interview-timeline" aria-pressed="${isInterviewTimelineView}">Interview timeline</button>
          </div>
          ${isInterviewTimelineView ? "" : `
            <div class="flow-map-layout-toggle" aria-label="Flow map layout">
              <button type="button" class="mini-button ${isFitLayout ? "is-active" : ""}" data-flow-map-layout="fit" aria-pressed="${isFitLayout}">Fit to one page</button>
              <button type="button" class="mini-button ${!isFitLayout ? "is-active" : ""}" data-flow-map-layout="review" aria-pressed="${!isFitLayout}">Scrollable review</button>
            </div>
          `}
          <div class="flow-map-layout-toggle" aria-label="Company label privacy">
            <button type="button" class="mini-button ${!usesCompanyAliases ? "is-active" : ""}" data-flow-map-privacy="names" aria-pressed="${!usesCompanyAliases}">Full names</button>
            <button type="button" class="mini-button ${usesCompanyAliases ? "is-active" : ""}" data-flow-map-privacy="aliases" aria-pressed="${usesCompanyAliases}">Company aliases</button>
          </div>
          <button type="button" class="mini-button flow-map-export-button" data-download-flow-png ${canDownloadPng ? "" : "disabled aria-disabled=\"true\" title=\"Switch to Fit to one page to download a PNG.\""}>Download PNG</button>
          <button type="button" class="mini-button" data-close-flow-map>Back to Analytics</button>
        </div>
      </div>
      <div class="flow-map-canvas ${isFitLayout || isInterviewTimelineView ? "flow-map-canvas-fit" : ""}">
        ${isInterviewTimelineView ? renderInterviewTimelineMap(applications, {
          anonymizeCompanies: usesCompanyAliases,
        }) : renderFlowChart(applications, {
          layout: state.flowMapLayout,
          anonymizeCompanies: usesCompanyAliases,
        })}
      </div>
      <p class="flow-export-status" data-flow-export-status role="status" aria-live="polite"></p>
    </div>
  `;

  document.querySelector("[data-close-flow-map]").addEventListener("click", () => {
    state.activeView = "analytics";
    pushHistoryState();
    render();
  });

  document.querySelectorAll("[data-flow-map-layout]").forEach((button) => {
    button.addEventListener("click", () => {
      state.flowMapLayout = validFlowMapLayout(button.dataset.flowMapLayout);
      pushHistoryState();
      render();
    });
  });

  document.querySelectorAll("[data-flow-map-view]").forEach((button) => {
    button.addEventListener("click", () => {
      state.flowMapView = validFlowMapView(button.dataset.flowMapView);
      pushHistoryState();
      render();
    });
  });

  document.querySelectorAll("[data-flow-map-privacy]").forEach((button) => {
    button.addEventListener("click", () => {
      state.flowMapPrivacyMode = button.dataset.flowMapPrivacy === "aliases";
      pushHistoryState();
      render();
    });
  });

  document.querySelector("[data-download-flow-png]")?.addEventListener("click", () => {
    downloadFlowMapPng();
  });
}

async function downloadFlowMapPng() {
  const button = document.querySelector("[data-download-flow-png]");
  const flowSvg = document.querySelector("#flow-mapView .flow-chart-fit");
  if (!button || button.disabled || !flowSvg) {
    setFlowMapExportStatus("Switch to Fit to one page before downloading the map.");
    return;
  }

  const dimensions = flowMapSvgDimensions(flowSvg.getAttribute("viewBox"));
  if (!dimensions) {
    setFlowMapExportStatus("The map could not be prepared for download. Please try again.");
    return;
  }

  button.disabled = true;
  button.textContent = "Preparing PNG…";
  setFlowMapExportStatus("Preparing PNG…");

  try {
    const markup = flowMapPngMarkup(flowSvg, dimensions);
    const sourceUrl = flowMapPngDataUrl(markup);
    const image = await loadFlowMapPngImage(sourceUrl);
    const scale = flowMapPngScale(dimensions);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(dimensions.width * scale);
    canvas.height = Math.round(dimensions.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const png = await canvasPngBlob(canvas);
    triggerPngDownload(png, flowMapPngFilename());
    setFlowMapExportStatus("PNG download started.");
  } catch (error) {
    console.error("Unable to export the Flow map PNG.", error);
    setFlowMapExportStatus("The PNG could not be created. Please try again.");
  } finally {
    button.disabled = false;
    button.textContent = "Download PNG";
  }
}

function flowMapSvgDimensions(viewBox) {
  const values = String(viewBox || "").trim().split(/\s+/).map(Number);
  const width = values[2];
  const height = values[3];
  return Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
    ? { width, height }
    : null;
}

function flowMapPngScale({ width, height }) {
  return Math.min(3, Math.max(1, Math.floor(4800 / Math.max(width, height))));
}

function flowMapPngMarkup(flowSvg, dimensions) {
  const copy = flowSvg.cloneNode(true);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(dimensions.width));
  copy.setAttribute("height", String(dimensions.height));
  copy.removeAttribute("style");

  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = flowMapExportStyle(flowMapExportPresentation(flowSvg));
  copy.insertBefore(style, copy.firstChild);
  return new XMLSerializer().serializeToString(copy);
}

function flowMapPngDataUrl(markup) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

function flowMapExportPresentation(flowSvg) {
  if (flowSvg.classList.contains("flow-chart-interview-timeline")) return "interview-timeline";
  if (flowSvg.classList.contains("flow-chart-roomy")) return "roomy";
  if (flowSvg.classList.contains("flow-chart-comfortable")) return "comfortable";
  return "compact";
}

function flowMapExportStyle(presentation) {
  const typography = {
    roomy: { label: 28, detail: 24, count: 22 },
    comfortable: { label: 16, detail: 13, count: 14 },
    compact: { label: 14, detail: 11, count: 12 },
    "interview-timeline": { label: 16, detail: 13, count: 13, date: 13 },
  }[presentation] || { label: 14, detail: 11, count: 12 };

  return `
    text { font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .flow-link { opacity: 0.28; stroke-linecap: round; }
    .flow-node { fill: #ffffff; stroke: #d9dedb; stroke-width: 1; }
    .flow-node-label { fill: #1d2329; font-size: ${typography.label}px; font-weight: 800; dominant-baseline: alphabetic; }
    .flow-node-detail { fill: #65717d; font-size: ${typography.detail}px; font-weight: 750; dominant-baseline: alphabetic; }
    .flow-node-count { fill: #65717d; font-size: ${typography.count}px; font-weight: 800; dominant-baseline: alphabetic; }
    .flow-node-date { fill: #65717d; font-size: ${typography.date || typography.detail}px; font-weight: 750; dominant-baseline: alphabetic; }
    .timeline-map-node-submitted { fill: #f4f8fd; stroke: #cad8ea; }
    .timeline-map-node-interview { fill: #fff9e8; stroke: #f0d68b; }
    .timeline-map-node-rejected { fill: #fcf1ef; stroke: #e3bbb5; }
    .timeline-map-node-abandoned { fill: #f3f5f6; stroke: #cfd6da; }
  `;
}

function loadFlowMapPngImage(sourceUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The exported map image could not be loaded"));
    image.src = sourceUrl;
  });
}

function canvasPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The PNG could not be encoded"));
    }, "image/png");
  });
}

function triggerPngDownload(blob, filename) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
}

function flowMapPngFilename(dateString = localDateInput()) {
  return state.flowMapView === "interview-timeline"
    ? `job-flow-interview-timeline-${dateString}.png`
    : `job-flow-one-page-${dateString}.png`;
}

function setFlowMapExportStatus(message) {
  const status = document.querySelector("[data-flow-export-status]");
  if (status) status.textContent = message;
}

function renderBars(counts, max) {
  const entries = Object.entries(counts);
  if (!entries.length) return `<p class="empty">No data yet.</p>`;

  return entries.map(([label, value]) => `
    <div class="bar-row">
      <span>${escapeHtml(label)}</span>
      <div class="bar-track"><div class="bar-fill" style="width: ${(value / max) * 100}%"></div></div>
      <strong>${value}</strong>
    </div>
  `).join("");
}

function renderAgeMetrics(applications = state.applications) {
  const active = applications.filter((app) => !isClosed(applicationStage(app)));
  if (!active.length) return `<p class="empty">No active applications yet.</p>`;

  const activeAges = active.map((app) => daysSince(applicationStartDate(app)));
  const silenceAges = active.map((app) => daysSince(lastActivityDate(app.id)));
  const averageAge = Math.round(activeAges.reduce((sum, age) => sum + age, 0) / activeAges.length);
  const oldestActive = Math.max(...activeAges);
  const averageSilence = Math.round(silenceAges.reduce((sum, age) => sum + age, 0) / silenceAges.length);
  const longestSilence = Math.max(...silenceAges);

  return `
    <div class="stats-grid">
      ${statCard(active.length, "Active applications")}
      ${statCard(formatAgeValue(averageAge), "Avg age")}
      ${statCard(formatAgeValue(oldestActive), "Oldest active")}
      ${statCard(formatAgeValue(averageSilence), "Avg since action")}
      ${statCard(formatAgeValue(longestSilence), "Longest silence")}
    </div>
  `;
}

function renderCadenceMetrics(cadence) {
  if (!cadence.transitions.length) {
    return `<p class="empty">Add more dated actions to calculate cadence.</p>`;
  }

  return `
    <div class="stats-grid">
      ${statCard(formatAgeValue(cadence.averageGap), "Avg between actions")}
      ${statCard(formatAgeValue(cadence.fastestGap), "Fastest gap")}
      ${statCard(formatAgeValue(cadence.slowestGap), "Slowest gap")}
    </div>
  `;
}

function renderSalaryAnalytics(salary) {
  if (!salary.count) return `<p class="empty">No structured salary data yet.</p>`;

  return `
    <div class="stats-grid">
      ${statCard(formatSalary(salary.averageMin), "Avg minimum")}
      ${statCard(formatSalary(salary.averageMax), "Avg maximum")}
      ${statCard(formatSalary(salary.highestMax), "Highest maximum")}
      ${statCard(salary.count, "With salary")}
    </div>
  `;
}

function renderApplicationDurationBreakdown(applications) {
  const allRows = applications
    .filter(matchesTimelineStatusFilter)
    .map((app) => {
      const steps = applicationFlowRoute(app);
      return {
        app,
        steps,
        interviewCount: steps.filter((step) => step.phase === "interview").length,
      };
    })
    .sort(compareApplicationTimelineRows);
  const maxPage = Math.max(0, Math.ceil(allRows.length / TIMELINE_PAGE_SIZE) - 1);
  if (state.timelinePage > maxPage) state.timelinePage = maxPage;

  const pageStart = state.timelinePage * TIMELINE_PAGE_SIZE;
  const rows = allRows.slice(pageStart, pageStart + TIMELINE_PAGE_SIZE);

  return `
    ${renderTimelineStatusFilter(allRows.length)}
    ${rows.length ? `<div class="timeline-route-list">
      ${rows.map(renderTimelineRouteRow).join("")}
    </div>` : `<p class="empty">No applications match this status yet.</p>`}
    ${renderTimelinePagination(allRows.length, pageStart, rows.length)}
  `;
}

function renderInterviewScheduleTimeline(applications) {
  const rows = interviewScheduleTimelineRows(applications);
  if (!rows.length) return `<p class="empty">No recorded interviews yet.</p>`;

  return `
    <div class="interview-schedule-list">
      ${rows.map((row) => {
        const stage = applicationStage(row.app);
        return `
          <article
            class="interview-schedule-row timeline-row-link"
            role="button"
            tabindex="0"
            data-timeline-application="${escapeHtml(row.app.id)}"
            aria-label="${escapeHtml(`Open ${row.app.companyName} ${row.app.jobTitle}`)}"
          >
            <div class="timeline-row-summary">
              <h3>${escapeHtml(row.app.jobTitle)}</h3>
              <p class="timeline-row-meta">
                <span class="employer-badge">${escapeHtml(row.app.companyName)}</span>
                <span class="timeline-status-pill ${stageClass(stage)}">${escapeHtml(flowOutcomeLabel(stage))}</span>
                <span class="interview-duration-chip">${escapeHtml(interviewProcessDurationLabel(row.duration))}</span>
              </p>
            </div>
            <div class="interview-schedule-scroll" aria-label="${escapeHtml(`${row.app.jobTitle} interview dates`)}">
              <div class="interview-schedule-track">
                <span class="interview-schedule-entry">
                  <span class="interview-schedule-marker interview-schedule-marker-submitted">Application submitted</span>
                  <span class="interview-schedule-date">${escapeHtml(formatDate(row.submittedDate))}</span>
                </span>
                ${row.interviews.map((interview) => `
                  <span class="interview-schedule-entry">
                    <span class="interview-schedule-marker">Interview ${interview.round}</span>
                    <span class="interview-schedule-date">${escapeHtml(formatDate(interview.date))}</span>
                  </span>
                `).join("")}
                ${row.rejection ? `
                  <span class="interview-schedule-entry">
                    <span class="interview-schedule-marker interview-schedule-marker-rejected">Rejected</span>
                    <span class="interview-schedule-date">${escapeHtml(formatDate(row.rejection.date))}</span>
                  </span>
                ` : ""}
                ${row.abandonment ? `
                  <span class="interview-schedule-entry">
                    <span class="interview-schedule-marker interview-schedule-marker-abandoned">Abandoned</span>
                    <span class="interview-schedule-date">${escapeHtml(formatDate(row.abandonment.date))}</span>
                  </span>
                ` : ""}
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function interviewScheduleTimelineRows(applications) {
  return applications
    .map((app) => {
      const interviews = interviewScheduleEventsFor(app);
      return {
        app,
        interviews,
        submittedDate: applicationStartDate(app),
        duration: interviewProcessDuration(app),
        rejection: interviewTimelineRejection(app),
        abandonment: interviewTimelineAbandonment(app),
      };
    })
    .filter((row) => row.interviews.length)
    .sort((left, right) => {
      const firstDateDifference = left.interviews[0].date.localeCompare(right.interviews[0].date);
      if (firstDateDifference) return firstDateDifference;
      return `${left.app.companyName} ${left.app.jobTitle}`.localeCompare(`${right.app.companyName} ${right.app.jobTitle}`);
    });
}

function interviewProcessDuration(application, today = localDateInput()) {
  const submittedDate = applicationStartDate(application);
  const stage = applicationStage(application);
  const isOngoing = !isClosed(stage);
  const terminalDate = interviewTimelineTerminalDate(application);
  const endDate = isOngoing ? today : terminalDate || lastActivityDate(application.id) || today;
  return {
    days: submittedDate && endDate ? Math.max(0, daysBetween(submittedDate, endDate)) : 0,
    isOngoing,
  };
}

function interviewTimelineTerminalDate(application) {
  const terminalTypes = ["offer_accepted", "rejected", "abandoned_no_response"];
  const terminalEvent = visibleEvents(eventsFor(application.id))
    .filter((event) => terminalTypes.includes(event.type))
    .sort((left, right) => `${right.occurredAt}-${right.createdAt || ""}`.localeCompare(`${left.occurredAt}-${left.createdAt || ""}`))[0];
  return dateOnly(terminalEvent?.occurredAt);
}

function interviewTimelineRejection(application) {
  return interviewTimelineEventOfType(application, "rejected");
}

function interviewTimelineAbandonment(application) {
  return interviewTimelineEventOfType(application, "abandoned_no_response");
}

function interviewTimelineEventOfType(application, type) {
  const event = visibleEvents(eventsFor(application.id))
    .filter((candidate) => candidate.type === type)
    .sort((left, right) => `${right.occurredAt}-${right.createdAt || ""}`.localeCompare(`${left.occurredAt}-${left.createdAt || ""}`))[0];
  const date = dateOnly(event?.occurredAt);
  return date ? { id: event.id, date } : null;
}

function interviewProcessDurationLabel(duration) {
  const days = duration.days;
  return `${days} day${days === 1 ? "" : "s"} ${duration.isOngoing ? "so far" : "total"}`;
}

function interviewScheduleEventsFor(application) {
  const events = visibleEvents(eventsFor(application.id));
  const scheduled = events
    .filter((event) => event.type === "interview_scheduled" && interviewCompletionStatus(event, events) !== "cancelled")
    .map((event) => ({
      id: event.id,
      date: dateOnly(event.scheduledFor || event.occurredAt),
      createdAt: event.createdAt || "",
    }))
    .filter((event) => event.date);
  const scheduledDates = new Set(scheduled.map((event) => event.date));
  const standaloneCompleted = events
    .filter((event) => event.type === "interview_completed")
    .map((event) => ({
      id: event.id,
      date: dateOnly(event.occurredAt),
      createdAt: event.createdAt || "",
    }))
    .filter((event) => event.date && !scheduledDates.has(event.date));

  return [...scheduled, ...standaloneCompleted]
    .sort((left, right) => `${left.date}-${left.createdAt}-${left.id}`.localeCompare(`${right.date}-${right.createdAt}-${right.id}`))
    .map((event, index) => ({ ...event, round: index + 1 }));
}

function renderInterviewTimelineMap(applications, options = {}) {
  const routes = buildInterviewTimelineMapRoutes(applications, options);
  if (!routes.length) return `<p class="empty">No recorded interviews yet.</p>`;

  const nodeWidth = 224;
  const nodeHeight = 112;
  const columnGap = 68;
  const rowGap = 38;
  const inset = 40;
  const maxSteps = Math.max(...routes.map((route) => route.steps.length));
  const chartWidth = Math.max(1120, inset * 2 + maxSteps * nodeWidth + Math.max(0, maxSteps - 1) * columnGap);
  const chartHeight = Math.max(280, inset * 2 + routes.length * nodeHeight + Math.max(0, routes.length - 1) * rowGap);

  const links = routes.flatMap((route, rowIndex) => route.steps.slice(1).map((step, stepIndex) => {
    const sourceX = inset + stepIndex * (nodeWidth + columnGap) + nodeWidth;
    const targetX = inset + (stepIndex + 1) * (nodeWidth + columnGap);
    const centerY = inset + rowIndex * (nodeHeight + rowGap) + nodeHeight / 2;
    const curve = Math.max(36, columnGap * 0.72);
    const color = step.kind === "rejected" ? "#b95d54" : step.kind === "abandoned" ? "#65717d" : step.kind === "interview" ? "#c7922f" : "#315b8f";
    return `<path class="flow-link timeline-map-link" d="M ${sourceX} ${centerY} C ${sourceX + curve} ${centerY}, ${targetX - curve} ${centerY}, ${targetX} ${centerY}" stroke="${color}" stroke-width="4" fill="none"><title>${escapeHtml(`${route.displayCompany}: ${route.steps[stepIndex].label} to ${step.label}`)}</title></path>`;
  }));
  const nodes = routes.flatMap((route, rowIndex) => route.steps.map((step, stepIndex) => {
    const x = inset + stepIndex * (nodeWidth + columnGap);
    const y = inset + rowIndex * (nodeHeight + rowGap);
    const labelLines = interviewTimelineMapLabelLines(step.label);
    const labelY = y + 31;
    const title = [step.label, step.detail, step.duration, step.date ? formatDate(step.date) : ""].filter(Boolean).join(" · ");
    return `
      <g class="timeline-map-node-group">
        <title>${escapeHtml(title)}</title>
        <rect class="flow-node timeline-map-node timeline-map-node-${step.kind}" x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="10" />
        <text class="flow-node-label" x="${x + 16}" y="${labelY}">${labelLines.map((line, lineIndex) => `<tspan x="${x + 16}" dy="${lineIndex ? 18 : 0}">${escapeHtml(line)}</tspan>`).join("")}</text>
        ${step.detail ? `<text class="flow-node-detail" x="${x + 16}" y="${y + 75}">${escapeHtml(truncateLabel(step.detail, 28))}</text>` : ""}
        ${step.date ? `<text class="flow-node-date" x="${x + 16}" y="${y + 94}">${escapeHtml(formatDate(step.date))}</text>` : ""}
        ${step.duration ? `<text class="flow-node-duration" x="${x + nodeWidth - 16}" y="${y + 94}" text-anchor="end">${escapeHtml(step.duration)}</text>` : ""}
      </g>
    `;
  }));
  const caption = options.anonymizeCompanies
    ? "Company names are replaced with generated aliases. Each route begins with its application date and ends with a recorded rejection or abandonment date when one exists."
    : "Each route begins with its application date and ends with a recorded rejection or abandonment date when one exists. Interview dates are planned dates when recorded.";

  return `
    <div class="flow-wrapper interview-timeline-map-wrapper">
      <div class="flow-scroll flow-scroll-fit">
        <svg class="chart-svg flow-chart flow-chart-fit flow-chart-interview-timeline" viewBox="0 0 ${chartWidth} ${chartHeight}" style="--flow-width: ${chartWidth}px" role="img" aria-label="Interview timeline map with ${routes.length} application routes, including application, interview, and recorded outcome dates">
          ${links.join("")}
          ${nodes.join("")}
        </svg>
      </div>
      <p class="flow-caption">${caption}</p>
    </div>
  `;
}

function buildInterviewTimelineMapRoutes(applications, options = {}) {
  const companyAliases = options.anonymizeCompanies ? flowCompanyAliases(applications) : null;
  return interviewScheduleTimelineRows(applications).map((row) => {
    const displayCompany = flowCompanyDisplayName(row.app, companyAliases);
    return {
      ...row,
      displayCompany,
      steps: [
        {
          kind: "submitted",
          label: "Application submitted",
          detail: displayCompany,
          date: row.submittedDate,
          duration: interviewProcessDurationLabel(row.duration),
        },
        ...row.interviews.map((interview) => ({
          kind: "interview",
          label: `Interview ${interview.round}`,
          detail: displayCompany,
          date: interview.date,
        })),
        ...(row.rejection ? [{
          kind: "rejected",
          label: "Rejected",
          detail: displayCompany,
          date: row.rejection.date,
        }] : []),
        ...(row.abandonment ? [{
          kind: "abandoned",
          label: "Abandoned",
          detail: displayCompany,
          date: row.abandonment.date,
        }] : []),
      ],
    };
  });
}

function interviewTimelineMapLabelLines(label) {
  if (label === "Application submitted") return ["Application", "submitted"];
  return [label];
}

function renderTimelineRouteRow(row) {
  const stage = applicationStage(row.app);
  return `
    <article
      class="timeline-route-row timeline-row-link"
      role="button"
      tabindex="0"
      data-timeline-application="${escapeHtml(row.app.id)}"
      aria-label="${escapeHtml(`Open ${row.app.companyName} ${row.app.jobTitle}`)}"
    >
      <div class="timeline-row-summary">
        <h3>${escapeHtml(row.app.jobTitle)}</h3>
        <p class="timeline-row-meta">
          <span class="employer-badge">${escapeHtml(row.app.companyName)}</span>
          <span class="timeline-status-pill ${stageClass(stage)}">${escapeHtml(flowOutcomeLabel(stage))}</span>
        </p>
      </div>
      <div class="timeline-route-scroll" aria-label="${escapeHtml(`${row.app.jobTitle} application path`)}">
        <div class="timeline-route-track">
          ${row.steps.map((step, index) => `
            ${index ? `<span class="timeline-route-arrow" aria-hidden="true">→</span>` : ""}
            <span class="timeline-route-step-wrap">
              <span class="timeline-route-step timeline-route-step-${timelineRouteStepKind(step)}">${escapeHtml(step.label)}</span>
              ${step.date ? `<span class="timeline-route-step-date">${escapeHtml(formatShortDate(step.date))}</span>` : ""}
            </span>
          `).join("")}
        </div>
      </div>
    </article>
  `;
}

function timelineRouteStepKind(step) {
  return step.phase === "source" ? "path" : step.phase;
}

function renderTimelinePagination(total, pageStart, visibleCount) {
  if (total <= TIMELINE_PAGE_SIZE) return "";

  const pageEnd = pageStart + visibleCount;
  const hasPrevious = state.timelinePage > 0;
  const hasNext = pageEnd < total;

  return `
    <div class="timeline-pagination">
      <p>Showing ${pageStart + 1}-${pageEnd} of ${total}</p>
      <div class="timeline-pagination-actions">
        ${hasPrevious ? `<button type="button" class="mini-button" data-timeline-page="previous">Previous</button>` : ""}
        ${hasNext ? `<button type="button" class="mini-button" data-timeline-page="next">Next</button>` : ""}
      </div>
    </div>
  `;
}

function renderTimelineStatusFilter(count) {
  const options = [
    ["all", "All"],
    ["in-progress", "In Progress"],
    ["rejected", "Rejected"],
    ["abandoned", "Abandoned"],
  ];

  return `
    <div class="timeline-filter-bar">
      <div class="timeline-filter-actions">
        <div class="timeline-filter" role="group" aria-label="Timeline status filter">
          ${options.map(([value, label]) => `
            <button
              type="button"
              class="timeline-filter-button ${state.timelineStatusFilter === value ? "active" : ""}"
              data-timeline-filter="${value}"
              aria-pressed="${state.timelineStatusFilter === value}"
            >
              ${label}
            </button>
          `).join("")}
        </div>
        <label class="timeline-sort-control">
          <span>Sort</span>
          <select id="timelineSort" aria-label="Sort application timelines">
            <option value="latest-activity" ${state.timelineSort === "latest-activity" ? "selected" : ""}>Latest activity</option>
            <option value="first-applied" ${state.timelineSort === "first-applied" ? "selected" : ""}>First applied</option>
            <option value="most-interviews" ${state.timelineSort === "most-interviews" ? "selected" : ""}>Most interviews</option>
          </select>
        </label>
      </div>
      <p>${count} ${count === 1 ? "application" : "applications"}</p>
    </div>
  `;
}

function compareApplicationTimelineRows(left, right) {
  if (state.timelineSort === "first-applied") {
    return compareApplicationStartDates(left.app, right.app);
  }
  if (state.timelineSort === "most-interviews") {
    const interviewDifference = right.interviewCount - left.interviewCount;
    if (interviewDifference) return interviewDifference;
    return compareApplicationStartDates(left.app, right.app);
  }
  return compareApplicationsForList(left.app, right.app);
}

function compareApplicationStartDates(left, right) {
  const leftDate = applicationStartDate(left) || "9999-12-31";
  const rightDate = applicationStartDate(right) || "9999-12-31";
  if (leftDate !== rightDate) return leftDate.localeCompare(rightDate);
  return `${left.companyName} ${left.jobTitle}`.localeCompare(`${right.companyName} ${right.jobTitle}`);
}

function matchesTimelineStatusFilter(app) {
  const stage = applicationStage(app);
  if (state.timelineStatusFilter === "in-progress") return !isClosed(stage);
  if (state.timelineStatusFilter === "rejected") return stage === "Rejected";
  if (state.timelineStatusFilter === "abandoned") return stage === "Abandoned";
  return true;
}

function bindAnalyticsControls() {
  document.getElementById("analyticsSegment").addEventListener("change", (event) => {
    state.analyticsSegment = event.target.value;
    replaceHistoryState();
    renderAnalytics();
  });
  document.getElementById("analyticsFrom").addEventListener("change", (event) => {
    state.analyticsFrom = event.target.value;
    state.timelinePage = 0;
    replaceHistoryState();
    renderAnalytics();
  });
  document.getElementById("analyticsTo").addEventListener("change", (event) => {
    state.analyticsTo = event.target.value;
    state.timelinePage = 0;
    replaceHistoryState();
    renderAnalytics();
  });
  document.getElementById("analyticsChart").addEventListener("change", (event) => {
    state.analyticsChart = event.target.value;
    replaceHistoryState();
    renderAnalytics();
  });

  document.querySelector("[data-open-flow-map]")?.addEventListener("click", () => {
    state.activeView = "flow-map";
    pushHistoryState();
    render();
  });

  document.querySelectorAll("[data-timeline-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.timelineStatusFilter = button.dataset.timelineFilter;
      state.timelinePage = 0;
      replaceHistoryState();
      renderAnalytics();
    });
  });

  document.getElementById("timelineSort")?.addEventListener("change", (event) => {
    state.timelineSort = validTimelineSort(event.target.value);
    state.timelinePage = 0;
    replaceHistoryState();
    renderAnalytics();
  });

  document.querySelectorAll("[data-timeline-page]").forEach((button) => {
    button.addEventListener("click", () => {
      state.timelinePage += button.dataset.timelinePage === "next" ? 1 : -1;
      state.timelinePage = Math.max(0, state.timelinePage);
      replaceHistoryState();
      renderAnalytics();
    });
  });

  document.querySelectorAll("[data-timeline-application]").forEach((row) => {
    const openApplication = () => {
      const app = state.applications.find((candidate) => candidate.id === row.dataset.timelineApplication);
      const label = app ? `Showing ${app.companyName}` : "Showing selected application";
      setApplicationDashboardFilter([row.dataset.timelineApplication], label);
    };

    row.addEventListener("click", openApplication);
    row.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      openApplication();
    });
  });
}

function analyticsApplications() {
  return state.applications.filter((app) => {
    if (isWithinAnalyticsRange(app.createdAt)) return true;

    const hasEventInRange = state.events.some((event) => (
      event.applicationId === app.id && isWithinAnalyticsRange(event.occurredAt)
    ));
    if (hasEventInRange) return true;

    return false;
  });
}

function analyticsEvents(applications) {
  const appIds = new Set(applications.map((app) => app.id));
  return visibleEvents(state.events).filter((event) => appIds.has(event.applicationId) && isWithinAnalyticsRange(event.occurredAt));
}

function isWithinAnalyticsRange(dateString) {
  if (!dateString) return true;
  if (state.analyticsFrom && dateString < state.analyticsFrom) return false;
  if (state.analyticsTo && dateString > state.analyticsTo) return false;
  return true;
}

function countApplicationsBySegment(applications, segment) {
  return applications.reduce((acc, app) => {
    let key = app[segment] || "Unknown";
    if (segment === "stage") key = applicationStage(app);
    if (segment === "path") key = applicationPathLabel(app);
    if (segment === "tailored") key = app.tailoredDocuments ? "Tailored" : "Not tailored";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function hasAnyDocument(app) {
  return Boolean(
    app.resumeName ||
    app.resumePath ||
    app.coverLetterName ||
    app.coverLetterPath ||
    app.portfolioPath
  );
}

function analyticsSegmentLabel(segment) {
  return {
    stage: "Stage",
    path: "Application path",
    workMode: "Work mode",
    tailored: "Document tailoring",
  }[segment] || segment;
}

function analyticsChartTitle() {
  if (state.analyticsChart === "flow") return "Application flow";
  return `Applications by ${analyticsSegmentLabel(state.analyticsSegment).toLowerCase()}`;
}

function conversionMetrics(applications, events) {
  const appIdsWithSubmittedEvents = new Set(events.filter((event) => event.type === "application_submitted").map((event) => event.applicationId));
  const appIdsWithScheduledInterviewEvents = new Set(events.filter((event) => event.type === "interview_scheduled").map((event) => event.applicationId));
  const appIdsWithCompletedInterviewEvents = new Set([
    ...events.filter((event) => event.type === "interview_completed"),
    ...events.filter((event) => event.type === "interview_scheduled" && interviewCompletionStatus(event) === "completed"),
  ].map((event) => event.applicationId));
  const appIdsWithOfferEvents = new Set(events.filter((event) => event.type === "offer_received").map((event) => event.applicationId));
  const appIdsWithAcceptedOfferEvents = new Set(events.filter((event) => event.type === "offer_accepted").map((event) => event.applicationId));
  const appIdsWithRejectedEvents = new Set(events.filter((event) => event.type === "rejected").map((event) => event.applicationId));
  const appIdsWithAbandonedEvents = new Set(events.filter((event) => event.type === "abandoned_no_response").map((event) => event.applicationId));

  return {
    applied: applications.filter((app) => applicationStage(app) === "Applied" || appIdsWithSubmittedEvents.has(app.id)).length,
    interviewScheduled: applications.filter((app) => appIdsWithScheduledInterviewEvents.has(app.id)).length,
    interviewed: applications.filter((app) => ["Final Interview", "Offer", "Accepted"].includes(applicationStage(app)) || appIdsWithCompletedInterviewEvents.has(app.id)).length,
    offers: applications.filter((app) => ["Offer", "Accepted"].includes(applicationStage(app)) || appIdsWithOfferEvents.has(app.id) || appIdsWithAcceptedOfferEvents.has(app.id)).length,
    accepted: applications.filter((app) => applicationStage(app) === "Accepted" || appIdsWithAcceptedOfferEvents.has(app.id)).length,
    rejected: applications.filter((app) => applicationStage(app) === "Rejected" || appIdsWithRejectedEvents.has(app.id)).length,
    abandoned: applications.filter((app) => applicationStage(app) === "Abandoned" || appIdsWithAbandonedEvents.has(app.id)).length,
    withdrawn: applications.filter((app) => applicationStage(app) === "Withdrawn").length,
  };
}

const PIPELINE_STATES = [
  { id: "awaiting_review", label: "Awaiting review", color: "#315b8f" },
  { id: "active_interviews", label: "Active interviews", color: "#c7922f" },
  { id: "offer", label: "Offer", color: "#2f6f5e" },
  { id: "accepted", label: "Accepted", color: "#24735c" },
  { id: "rejected", label: "Rejected", color: "#b95d54" },
  { id: "abandoned", label: "Abandoned", color: "#65717d" },
  { id: "withdrawn", label: "Withdrawn", color: "#6f5d8c" },
];

function privateAnalyticsMetrics(applications) {
  return {
    inventory: pipelineInventory(applications),
    aging: pipelineAging(applications),
    sources: sourceEffectiveness(applications),
    timing: stageTimingMetrics(applications),
  };
}

function pipelineInventory(applications) {
  const counts = Object.fromEntries(PIPELINE_STATES.map((state) => [state.id, 0]));
  applications.forEach((application) => {
    counts[currentPipelineState(application)] += 1;
  });
  return PIPELINE_STATES.map((state) => ({ ...state, count: counts[state.id] }));
}

function currentPipelineState(application) {
  const stage = applicationStage(application);
  if (stage === "Accepted") return "accepted";
  if (stage === "Rejected") return "rejected";
  if (stage === "Abandoned") return "abandoned";
  if (stage === "Withdrawn") return "withdrawn";
  if (stage === "Offer") return "offer";
  if (["Recruiter Screen", "Technical Screen", "Final Interview"].includes(stage)) return "active_interviews";

  const hasInterview = visibleEvents(eventsFor(application.id)).some((event) => (
    event.type === "interview_completed"
    || (event.type === "interview_scheduled" && interviewCompletionStatus(event) !== "cancelled")
  ));
  return hasInterview ? "active_interviews" : "awaiting_review";
}

function pipelineAging(applications) {
  const activeStates = new Set(["awaiting_review", "active_interviews", "offer"]);
  const grouped = PIPELINE_STATES
    .filter((state) => activeStates.has(state.id))
    .map((state) => ({ ...state, ages: [] }));
  const groupById = new Map(grouped.map((state) => [state.id, state]));

  applications.forEach((application) => {
    const group = groupById.get(currentPipelineState(application));
    if (group) group.ages.push(Math.max(0, daysSince(applicationStartDate(application))));
  });

  return grouped.map((state) => ({
    ...state,
    count: state.ages.length,
    median: medianNumber(state.ages),
    oldest: state.ages.length ? Math.max(...state.ages) : 0,
  }));
}

function sourceEffectiveness(applications) {
  const groups = new Map();

  applications.forEach((application) => {
    const label = applicationPathLabel(application);
    const group = groups.get(label) || { label, count: 0, interviewed: 0, active: 0 };
    const events = visibleEvents(eventsFor(application.id));
    const hasInterview = events.some((event) => (
      event.type === "interview_completed"
      || (event.type === "interview_scheduled" && interviewCompletionStatus(event) !== "cancelled")
    ));
    const currentState = currentPipelineState(application);
    group.count += 1;
    if (hasInterview) group.interviewed += 1;
    if (["awaiting_review", "active_interviews", "offer"].includes(currentState)) group.active += 1;
    groups.set(label, group);
  });

  return [...groups.values()]
    .map((group) => ({
      ...group,
      interviewRate: percentage(group.interviewed, group.count),
      activeRate: percentage(group.active, group.count),
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

function stageTimingMetrics(applications) {
  const firstInterviewDays = [];
  const recordedOutcomeDays = [];

  applications.forEach((application) => {
    const startDate = applicationStartDate(application);
    const events = visibleEvents(eventsFor(application.id));
    const firstInterview = events
      .filter((event) => event.type === "interview_completed" || (event.type === "interview_scheduled" && interviewCompletionStatus(event) !== "cancelled"))
      .map((event) => dateOnly(event.scheduledFor || event.occurredAt))
      .filter(Boolean)
      .sort()[0];
    const firstOutcome = events
      .filter((event) => ["rejected", "abandoned_no_response", "offer_accepted"].includes(event.type))
      .map((event) => dateOnly(event.occurredAt))
      .filter(Boolean)
      .sort()[0];

    const interviewDays = daysFromStart(startDate, firstInterview);
    const outcomeDays = daysFromStart(startDate, firstOutcome);
    if (interviewDays !== null) firstInterviewDays.push(interviewDays);
    if (outcomeDays !== null) recordedOutcomeDays.push(outcomeDays);
  });

  return {
    firstInterview: timingSeries(firstInterviewDays),
    recordedOutcome: timingSeries(recordedOutcomeDays),
  };
}

function daysFromStart(startDate, endDate) {
  if (!startDate || !endDate) return null;
  const days = daysBetween(startDate, endDate);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

function timingSeries(days) {
  return {
    count: days.length,
    median: medianNumber(days),
    buckets: [
      { label: "0–7d", count: days.filter((day) => day <= 7).length },
      { label: "8–14d", count: days.filter((day) => day >= 8 && day <= 14).length },
      { label: "15–30d", count: days.filter((day) => day >= 15 && day <= 30).length },
      { label: "31+d", count: days.filter((day) => day >= 31).length },
    ],
  };
}

function medianNumber(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function percentage(numerator, denominator) {
  return denominator ? Math.round((numerator / denominator) * 100) : 0;
}

function renderPipelineFunnel(inventory, total) {
  if (!total) return `<p class="empty">No applications in the selected range.</p>`;
  return `
    <div class="pipeline-funnel" role="list" aria-label="Current pipeline inventory totaling ${total} applications">
      ${inventory.map((state) => {
        const share = percentage(state.count, total);
        return `
          <div class="pipeline-funnel-row" role="listitem">
            <div class="pipeline-funnel-label"><span>${escapeHtml(state.label)}</span><strong>${state.count}</strong></div>
            <div class="pipeline-funnel-track" aria-hidden="true"><span style="width:${Math.max(state.count ? 6 : 0, share)}%; background:${state.color}"></span></div>
            <span class="pipeline-funnel-share">${share}%</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderPipelineAging(rows) {
  const greatestAge = Math.max(1, ...rows.map((row) => row.oldest));
  return `
    <div class="aging-chart" role="list" aria-label="Active pipeline aging">
      ${rows.map((row) => `
        <div class="aging-row" role="listitem">
          <div class="aging-row-heading"><span>${escapeHtml(row.label)}</span><strong>${row.count}</strong></div>
          <div class="aging-track" aria-hidden="true"><span style="width:${(row.oldest / greatestAge) * 100}%; background:${row.color}"></span></div>
          <p class="meta">Median ${row.count ? `${row.median}d` : "—"} · Oldest ${row.count ? `${row.oldest}d` : "—"}</p>
        </div>
      `).join("")}
    </div>
  `;
}

function renderSourceEffectiveness(rows) {
  if (!rows.length) return `<p class="empty">No source data in the selected range.</p>`;
  return `
    <div class="source-effectiveness" role="list" aria-label="Application path effectiveness">
      ${rows.map((row) => `
        <div class="source-effectiveness-row" role="listitem">
          <div class="source-effectiveness-heading"><strong>${escapeHtml(row.label)}</strong><span class="meta">${row.count} application${row.count === 1 ? "" : "s"}</span></div>
          <div class="source-rate-group">
            <div><span>Reached interview</span><strong>${row.interviewRate}%</strong><div class="source-rate-track" aria-hidden="true"><span class="source-rate-interview" style="width:${row.interviewRate}%"></span></div></div>
            <div><span>Still active</span><strong>${row.activeRate}%</strong><div class="source-rate-track" aria-hidden="true"><span class="source-rate-active" style="width:${row.activeRate}%"></span></div></div>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function renderStageTiming(metrics) {
  return `
    <div class="stage-timing-grid">
      ${renderTimingSeries("To first interview", metrics.firstInterview, "#c7922f")}
      ${renderTimingSeries("To recorded outcome", metrics.recordedOutcome, "#65717d")}
    </div>
  `;
}

function renderTimingSeries(label, series, color) {
  const largestBucket = Math.max(1, ...series.buckets.map((bucket) => bucket.count));
  return `
    <section class="timing-series" aria-label="${escapeHtml(label)} timing">
      <div class="timing-series-heading"><strong>${escapeHtml(label)}</strong><span class="meta">${series.count ? `Median ${series.median}d · ${series.count} recorded` : "No recorded dates"}</span></div>
      <div class="timing-buckets">
        ${series.buckets.map((bucket) => `
          <div class="timing-bucket">
            <div class="timing-bucket-bar" aria-hidden="true"><span style="height:${(bucket.count / largestBucket) * 100}%; background:${color}"></span></div>
            <strong>${bucket.count}</strong><span>${bucket.label}</span>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function pipelineCadenceMetrics(applications) {
  const transitions = applications.flatMap(applicationTransitions);

  if (!transitions.length) {
    return {
      transitions: [],
      averageGap: 0,
      fastestGap: 0,
      slowestGap: 0,
    };
  }

  const gaps = transitions.map((transition) => transition.days);
  return {
    transitions,
    averageGap: Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length),
    fastestGap: Math.min(...gaps),
    slowestGap: Math.max(...gaps),
  };
}

function salaryAnalytics(applications) {
  const salaryRows = applications
    .map(salaryFieldsForApp)
    .filter((salary) => salary.min || salary.max);

  if (!salaryRows.length) {
    return {
      count: 0,
      averageMin: 0,
      averageMax: 0,
      highestMax: 0,
    };
  }

  const minimums = salaryRows.map((salary) => Number(salary.min || salary.max)).filter(Boolean);
  const maximums = salaryRows.map((salary) => Number(salary.max || salary.min)).filter(Boolean);

  return {
    count: salaryRows.length,
    averageMin: Math.round(minimums.reduce((sum, value) => sum + value, 0) / minimums.length),
    averageMax: Math.round(maximums.reduce((sum, value) => sum + value, 0) / maximums.length),
    highestMax: Math.max(...maximums),
  };
}

function applicationTransitions(app) {
  const points = applicationTimelinePoints(app);
  return points.slice(1).map((point, index) => {
    const previous = points[index];
    return {
      from: previous,
      to: point,
      days: daysBetween(previous.date, point.date),
    };
  });
}

function applicationTimelinePoints(app) {
  const points = [];

  visibleEvents(eventsFor(app.id)).forEach((event) => {
    points.push({
      label: eventDisplayLabel(event),
      date: dateOnly(event.occurredAt),
      sortKey: `${dateOnly(event.occurredAt)}T01:00:00.000Z-${event.createdAt || ""}`,
    });
  });

  return points
    .filter((point) => point.date)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

function renderSelectedChart(counts, applications = state.applications) {
  if (state.analyticsChart === "flow") return renderFlowChart(applications);
  if (state.analyticsChart === "donut") return renderDonutChart(counts);
  return renderBars(counts, Math.max(1, ...Object.values(counts)));
}

function renderDonutChart(counts) {
  const entries = Object.entries(counts);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  if (!total) return `<p class="empty">No data yet.</p>`;

  const colors = ["#2f6f5e", "#315b8f", "#e7b84f", "#b95d54", "#65717d", "#6f5d8c"];
  let offset = 25;
  const slices = entries.map(([label, value], index) => {
    const amount = (value / total) * 100;
    const slice = `<circle r="52" cx="70" cy="70" pathLength="100" fill="transparent" stroke="${colors[index % colors.length]}" stroke-width="24" stroke-linecap="butt" stroke-dasharray="${amount} ${100 - amount}" stroke-dashoffset="${offset}" />`;
    offset -= amount;
    return slice;
  }).join("");

  const legend = entries.map(([label, value], index) => `
    <p class="meta">
      <span style="color:${colors[index % colors.length]}">■</span>
      <span>${escapeHtml(label)}</span>
      <strong>${value}</strong>
    </p>
  `).join("");

  return `
    <svg class="chart-svg" viewBox="0 0 320 150" role="img" aria-label="Donut chart">
      <g transform="rotate(-90 70 70)">${slices}</g>
      <text x="70" y="66" text-anchor="middle" class="chart-value">${total}</text>
      <text x="70" y="84" text-anchor="middle" class="chart-label">total</text>
      <foreignObject x="150" y="10" width="160" height="130">
        <div xmlns="http://www.w3.org/1999/xhtml">${legend}</div>
      </foreignObject>
    </svg>
  `;
}

function renderFlowChart(applications, options = {}) {
  if (!applications.length) return `<p class="empty">No application flow data yet.</p>`;

  const layout = options.layout || "embedded";
  const detailed = layout === "review";
  const fitToPage = layout === "fit";
  const anonymizeCompanies = Boolean(options.anonymizeCompanies);
  const flow = buildApplicationFlow(applications, { anonymizeCompanies });
  const columns = flowColumnsFor(flow.nodes);
  const largestNodeValue = Math.max(1, ...flow.nodes.map((node) => node.value));
  const flowPresentation = flowMapPresentation(flow.nodes, layout);
  const fitSizing = flowFitSizing(flowPresentation);
  const flowBypassSpace = fitToPage && flow.nodes.some((node) => node.phase === "progress")
    ? fitSizing.bypassSpace
    : 0;
  const linkUnit = fitToPage
    ? Math.min(8, Math.max(0.45, 32 / largestNodeValue))
    : detailed
    ? Math.min(11, Math.max(0.5, 42 / largestNodeValue))
    : Math.min(6, Math.max(0.35, 22 / largestNodeValue));
  const baseNodeHeight = fitToPage ? fitSizing.nodeHeight : detailed ? 56 : 36;
  const portGap = fitToPage ? fitSizing.portGap : detailed ? 24 : 4;
  const nodeWidth = fitToPage ? fitSizing.nodeWidth : detailed ? 160 : 104;
  const columnGap = fitToPage ? fitSizing.columnGap : detailed ? 300 : 44;
  const nodeGap = fitToPage ? fitSizing.nodeGap : detailed ? 32 : 8;
  const activeLinkStyle = {
    minimumWidth: fitToPage ? fitSizing.activeLinkMinimum : 2,
    widthMultiplier: fitToPage ? fitSizing.activeLinkMultiplier : 1,
  };
  const nodeHeights = flowNodeHeights(flow.nodes, flow.links, linkUnit, portGap, baseNodeHeight, activeLinkStyle);
  const tallestColumn = Math.max(...columns.map((column) => {
    const entries = flow.nodes.filter((node) => node.column === column.id);
    return flowColumnHeight(entries, nodeHeights, nodeGap, detailed);
  }));
  const chartWidth = Math.max(
    fitToPage ? 980 : detailed ? 2500 : 620,
    48 + columns.length * nodeWidth + Math.max(0, columns.length - 1) * columnGap + flowBypassSpace
  );
  const interviewRouteMinimumHeight = layout === "embedded"
    ? 0
    : flowInterviewRouteMinimumHeight(flow.nodes, nodeHeights);
  const chartHeight = Math.max(
    fitToPage ? fitSizing.chartHeight : detailed ? 500 : 176,
    56 + tallestColumn,
    interviewRouteMinimumHeight
  );
  const nodes = layoutFlowNodes(flow.nodes, columns, nodeWidth, nodeHeights, nodeGap, chartHeight, columnGap, {
    detailed,
    fitToPage,
    flowBypassSpace,
  });
  if (layout !== "embedded") {
    alignFlowInterviewRoutesByOutcome(nodes, chartHeight);
    alignFlowInterviewContinuations(nodes);
  }
  nodes.forEach((node) => { node.flowPresentation = flowPresentation; });
  const links = layoutFlowLinks(nodes, flow.links, linkUnit, portGap, chartHeight, activeLinkStyle);
  const caption = anonymizeCompanies
    ? "Company names and role titles are replaced with generated aliases for safer sharing. Aliases stay consistent within this map: Company A through Company Z, then Company AA, Company AB, and so on. Advanced to initial screening counts every process with a recorded, non-cancelled interview, including processes later rejected or abandoned."
    : fitToPage
    ? "One-page view spreads each stage across the full height of the page. Use it for screenshots, printing, and sharing; switch to Scrollable review to inspect individual routes more closely."
    : "Advanced to initial screening counts every process with a recorded, non-cancelled interview, including processes later rejected or abandoned. Hover a band to see the applications it represents; interview stages are numbered, while completed interviews remain in Application timelines.";

  return `
    <div class="flow-wrapper">
      <div class="flow-scroll ${fitToPage ? "flow-scroll-fit" : ""}">
        <svg class="chart-svg flow-chart ${detailed ? "flow-chart-detailed" : ""} ${fitToPage ? `flow-chart-fit flow-chart-${flowPresentation}` : ""}" viewBox="0 0 ${chartWidth} ${chartHeight}" style="--flow-width: ${chartWidth}px" role="img" aria-label="${fitToPage ? "Application Flow map, fit to one page" : "Application Flow map"}. Advanced to initial screening counts every process with a recorded, non-cancelled interview, including terminal outcomes.">
          ${links.map(renderFlowLink).join("")}
          ${nodes.map(renderFlowNode).join("")}
        </svg>
      </div>
      <p class="flow-caption">${caption}</p>
    </div>
  `;
}

function bindFlowMapResponsiveSizing() {
  if (flowMapResizeBound) return;

  window.addEventListener("resize", () => {
    if (state.activeView !== "flow-map") return;
    window.clearTimeout(flowMapResizeTimer);
    flowMapResizeTimer = window.setTimeout(() => {
      if (state.activeView === "flow-map") render();
    }, 120);
  });
  flowMapResizeBound = true;
}

function flowMapPresentation(nodes, layout) {
  if (layout !== "fit") return "compact";

  const viewportWidth = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
  const interviewRouteCount = new Set(nodes
    .filter((node) => node.phase === "interview" && node.applicationId)
    .map((node) => node.applicationId)).size;

  // CSS viewport widths are smaller than screenshot pixels on high-density
  // displays. Route density is the primary readability constraint; only use
  // the compact map on a genuinely narrow viewport or a dense interview set.
  if (viewportWidth >= 700 && interviewRouteCount <= 4) return "roomy";
  if (viewportWidth >= 700 && interviewRouteCount <= 7) return "comfortable";
  return "compact";
}

function flowFitSizing(presentation) {
  if (presentation === "roomy") {
    return { nodeHeight: 140, nodeWidth: 240, portGap: 28, columnGap: 56, nodeGap: 38, bypassSpace: 96, chartHeight: 1180, activeLinkMinimum: 7, activeLinkMultiplier: 1.3 };
  }
  if (presentation === "comfortable") {
    return { nodeHeight: 78, nodeWidth: 180, portGap: 20, columnGap: 64, nodeGap: 30, bypassSpace: 132, chartHeight: 800, activeLinkMinimum: 5, activeLinkMultiplier: 1.15 };
  }
  return { nodeHeight: 56, nodeWidth: 148, portGap: 16, columnGap: 72, nodeGap: 24, bypassSpace: 144, chartHeight: 720, activeLinkMinimum: 2, activeLinkMultiplier: 1 };
}

const FLOW_MILESTONES = {
  in_progress: { id: "in_progress", label: "Advanced to initial screening", phase: "progress", order: 0 },
  offer_received: { label: "Offer received", phase: "offer", order: 0 },
  rejected: { label: "Rejected", phase: "outcome", order: 0 },
  offer_accepted: { label: "Accepted", phase: "outcome", order: 1 },
  withdrawn: { label: "Withdrawn", phase: "outcome", order: 2 },
  abandoned: { label: "Abandoned", phase: "outcome", order: 3 },
};

const FLOW_INTERVIEW_EDGE_INSET = 96;
const FLOW_INTERVIEW_LANE_GAP = 28;

function buildApplicationFlow(applications, options = {}) {
  const nodeById = new Map();
  const linkById = new Map();
  const companyAliases = options.anonymizeCompanies ? flowCompanyAliases(applications) : null;
  let advancedToInitialScreeningCount = 0;

  applications.forEach((app) => {
    const displayCompany = flowCompanyDisplayName(app, companyAliases);
    const route = applicationFlowRoute(app, { displayCompany });
    const reachedInitialScreening = route.some((node) => node.phase === "interview");
    if (reachedInitialScreening) advancedToInitialScreeningCount += 1;
    route.forEach((node) => nodeById.set(node.id, node));

    route.slice(1).forEach((target, index) => {
      const source = route[index];
      const id = `${source.id}->${target.id}`;
      const link = linkById.get(id) || {
        id,
        sourceId: source.id,
        targetId: target.id,
        value: 0,
        applications: [],
      };
      link.value += 1;
      link.applications.push({
        companyName: displayCompany,
        jobTitle: options.anonymizeCompanies ? "" : app.jobTitle,
      });
      linkById.set(id, link);
    });
  });

  const links = [...linkById.values()];
  const unpositionedNodes = [...nodeById.values()];
  const maximumInterviewStep = Math.max(0, ...unpositionedNodes
    .filter((node) => node.phase === "interview")
    .map((node) => node.interviewRound));
  const nodes = unpositionedNodes.map((node) => {
    const incoming = links.filter((link) => link.targetId === node.id).reduce((sum, link) => sum + link.value, 0);
    const outgoing = links.filter((link) => link.sourceId === node.id).reduce((sum, link) => sum + link.value, 0);
    return {
      ...node,
      column: flowNodeColumn(node, maximumInterviewStep),
      value: node.id === "in_progress" ? advancedToInitialScreeningCount : Math.max(incoming, outgoing),
    };
  });

  return { nodes, links };
}

function applicationFlowRoute(app, options = {}) {
  const path = applicationPathLabel(app);
  const events = visibleEvents(eventsFor(app.id));
  const eventTypes = new Set(events.map((event) => event.type));
  const submittedDate = firstFlowEventDate(events, ["application_submitted"]) || dateOnly(app.createdAt);
  const route = [
    { id: `source:${path}`, label: path, phase: "source", order: flowSourceOrder(path) },
    { id: "submitted", label: "Submitted", phase: "submitted", date: submittedDate, order: 0 },
  ];
  const stage = applicationStage(app);
  const outcome = latestFlowOutcome(app, eventTypes, stage);
  const interviews = interviewScheduleEventsFor(app);

  if (interviews.length) route.push({ ...FLOW_MILESTONES.in_progress, date: progressFlowDate(events, submittedDate) });
  interviews.forEach((event, index) => {
    const round = index + 1;
    route.push({
      id: `interview:${round}:${app.id}`,
      label: `Interview ${round}`,
      detail: options.displayCompany || app.companyName,
      phase: "interview",
      date: event.date,
      interviewRound: round,
      applicationId: app.id,
      flowOutcome: outcome,
      order: 0,
    });
  });
  if (eventTypes.has("offer_received") || stage === "Offer") {
    route.push({ id: "offer_received", ...FLOW_MILESTONES.offer_received, date: firstFlowEventDate(events, ["offer_received"]) || dateOnly(app.updatedAt) });
  }
  if (outcome) route.push({ id: outcome, ...FLOW_MILESTONES[outcome], date: latestFlowOutcomeDate(events, outcome) || dateOnly(app.updatedAt) });

  return route;
}

function flowCompanyAliases(applications) {
  const companyKeys = [...new Set(applications.map(flowCompanyKey))]
    .sort((a, b) => a.localeCompare(b));
  return new Map(companyKeys.map((key, index) => [key, flowCompanyAlias(index)]));
}

function flowCompanyKey(app) {
  return app.companyName?.trim() || `application:${app.id}`;
}

function flowCompanyDisplayName(app, aliases) {
  if (!aliases) return app.companyName;
  return aliases.get(flowCompanyKey(app)) || "Company";
}

function flowCompanyAlias(index) {
  let value = index;
  let suffix = "";

  do {
    suffix = String.fromCharCode(65 + (value % 26)) + suffix;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);

  return `Company ${suffix}`;
}

function firstFlowEventDate(events, types) {
  const firstEvent = events
    .filter((event) => types.includes(event.type))
    .sort((a, b) => `${a.occurredAt}-${a.createdAt || ""}`.localeCompare(`${b.occurredAt}-${b.createdAt || ""}`))[0];
  return dateOnly(firstEvent?.occurredAt);
}

function progressFlowDate(events, fallbackDate) {
  const progressTypes = [
    "follow_up_sent",
    "recruiter_replied",
    "internal_contact_replied",
    "thank_you_sent",
    "interview_scheduled",
  ];
  return firstFlowEventDate(events, progressTypes) || fallbackDate;
}

function latestFlowOutcomeDate(events, outcome) {
  const type = {
    offer_accepted: "offer_accepted",
    rejected: "rejected",
    abandoned: "abandoned_no_response",
  }[outcome];
  if (!type) return "";

  const matching = events
    .filter((event) => event.type === type)
    .sort((a, b) => `${b.occurredAt}-${b.createdAt || ""}`.localeCompare(`${a.occurredAt}-${a.createdAt || ""}`));
  return dateOnly(matching[0]?.occurredAt);
}

function latestFlowOutcome(app, eventTypes, stage) {
  const outcomeByEvent = {
    offer_accepted: "offer_accepted",
    rejected: "rejected",
    abandoned_no_response: "abandoned",
  };
  const latestOutcomeEvent = visibleEvents(eventsFor(app.id))
    .filter((event) => outcomeByEvent[event.type])
    .sort((a, b) => `${b.occurredAt}-${b.createdAt || ""}`.localeCompare(`${a.occurredAt}-${a.createdAt || ""}`))[0];

  if (latestOutcomeEvent) return outcomeByEvent[latestOutcomeEvent.type];
  if (eventTypes.has("offer_accepted")) return "offer_accepted";

  return {
    Accepted: "offer_accepted",
    Rejected: "rejected",
    Abandoned: "abandoned",
    Withdrawn: "withdrawn",
  }[stage] || "";
}

function flowSourceOrder(path) {
  return { Direct: 0, Referral: 1, Headhunter: 2 }[path] ?? 9;
}

function flowNodeColumn(node, maximumInterviewStep) {
  if (node.phase === "source") return 0;
  if (node.phase === "submitted") return 1;
  if (node.phase === "progress") return 2;
  if (node.phase === "interview") return 2 + node.interviewRound;
  if (node.phase === "offer") return 3 + maximumInterviewStep;
  if (node.phase === "outcome") return 4 + maximumInterviewStep;
  return 0;
}

function flowColumnsFor(nodes) {
  return [...new Set(nodes.map((node) => node.column))]
    .sort((a, b) => a - b)
    .map((id) => ({ id }));
}

function flowColumnX(columnIndex, nodeWidth, columnGap, flowBypassSpace = 0) {
  const bypassOffset = columnIndex >= 2 ? flowBypassSpace : 0;
  return 24 + columnIndex * (nodeWidth + columnGap) + bypassOffset;
}

function flowNodeGap(entries, baseGap, detailed) {
  if (!detailed || entries.length < 2) return baseGap;
  if (entries.every((node) => node.phase === "source")) return 120;
  if (entries.every((node) => node.phase === "interview")) return 64;
  return 40;
}

function flowLinkWidth(link, linkUnit, activeLinkStyle = {}) {
  if (!flowLinkIsActivePath(link)) return Math.max(2, link.value * linkUnit);

  return Math.max(
    activeLinkStyle.minimumWidth || 2,
    link.value * linkUnit * (activeLinkStyle.widthMultiplier || 1)
  );
}

function flowLinkIsActivePath(link) {
  return link.targetId === "in_progress" || link.targetId?.startsWith("interview:");
}

function flowPortSpan(links, linkUnit, portGap, activeLinkStyle) {
  if (!links.length) return 0;
  return links.reduce((sum, link) => sum + flowLinkWidth(link, linkUnit, activeLinkStyle), 0) + (links.length - 1) * portGap;
}

function flowNodeHeights(nodes, links, linkUnit, portGap, baseNodeHeight, activeLinkStyle) {
  return new Map(nodes.map((node) => {
    const incoming = links.filter((link) => link.targetId === node.id);
    const outgoing = links.filter((link) => link.sourceId === node.id);
    const portSpan = Math.max(
      flowPortSpan(incoming, linkUnit, portGap, activeLinkStyle),
      flowPortSpan(outgoing, linkUnit, portGap, activeLinkStyle)
    );
    return [node.id, Math.max(baseNodeHeight, Math.ceil(portSpan + 20))];
  }));
}

function flowColumnHeight(entries, nodeHeights, gap, detailed) {
  const nodeTotal = entries.reduce((sum, node) => sum + nodeHeights.get(node.id), 0);
  return nodeTotal + Math.max(0, entries.length - 1) * flowNodeGap(entries, gap, detailed);
}

function flowInterviewRouteMinimumHeight(nodes, nodeHeights) {
  const laneHeights = new Map();
  nodes
    .filter((node) => node.phase === "interview" && node.applicationId)
    .forEach((node) => {
      const currentHeight = laneHeights.get(node.applicationId) || 0;
      laneHeights.set(node.applicationId, Math.max(currentHeight, nodeHeights.get(node.id) || 0));
    });

  if (!laneHeights.size) return 0;

  const totalLaneHeight = [...laneHeights.values()].reduce((sum, height) => sum + height, 0);
  return 24 + 30 + FLOW_INTERVIEW_EDGE_INSET * 2
    + totalLaneHeight
    + Math.max(0, laneHeights.size - 1) * FLOW_INTERVIEW_LANE_GAP;
}

function layoutFlowNodes(nodes, columns, nodeWidth, nodeHeights, gap, chartHeight, columnGap, options = {}) {
  const top = 24;
  const bottom = 30;

  return columns.flatMap((column, columnIndex) => {
    const entries = nodes
      .filter((node) => node.column === column.id)
      .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
    const entryGap = flowNodeGap(entries, gap, options.detailed);
    const totalHeight = flowColumnHeight(entries, nodeHeights, gap, options.detailed);
    const availableHeight = chartHeight - top - bottom;
    const spreadColumn = options.fitToPage && flowColumnUsesFullHeight(entries);
    const spreadGap = spreadColumn
      ? Math.max(entryGap, (availableHeight - entries.reduce((sum, node) => sum + nodeHeights.get(node.id), 0)) / (entries.length - 1))
      : entryGap;
    let y = spreadColumn
      ? top
      : top + Math.max(0, (availableHeight - totalHeight) / 2);

    return entries.map((node) => {
      const nodeHeight = nodeHeights.get(node.id);
      const positioned = {
        ...node,
        x: flowColumnX(columnIndex, nodeWidth, columnGap, options.flowBypassSpace),
        y,
        width: nodeWidth,
        height: nodeHeight,
      };
      y += nodeHeight + spreadGap;
      return positioned;
    });
  });
}

function flowColumnUsesFullHeight(entries) {
  return entries.length > 1 && entries.every((node) => (
    node.phase === "source" || node.phase === "outcome"
  ));
}

function alignFlowInterviewRoutesByOutcome(nodes, chartHeight) {
  const interviewNodes = nodes.filter((node) => node.phase === "interview" && node.applicationId);
  if (!interviewNodes.length) return;

  const nodesByApplication = new Map();
  interviewNodes.forEach((node) => {
    const laneNodes = nodesByApplication.get(node.applicationId) || [];
    laneNodes.push(node);
    nodesByApplication.set(node.applicationId, laneNodes);
  });

  const lanes = [...nodesByApplication.entries()]
    .map(([applicationId, laneNodes]) => ({
      applicationId,
      nodes: laneNodes,
      height: Math.max(...laneNodes.map((node) => node.height)),
      outcome: laneNodes[0].flowOutcome,
      anchorY: Math.min(...laneNodes.map((node) => node.y)),
    }))
    .sort((a, b) => a.anchorY - b.anchorY || a.applicationId.localeCompare(b.applicationId));

  // A rejected route with fewer interview steps must sit above a longer rejected
  // route. That lets every later interview connector continue below the shorter
  // route instead of crossing it.
  const rejected = lanes
    .filter((lane) => lane.outcome === "rejected")
    .sort(compareFlowInterviewLanes);
  const abandoned = lanes.filter((lane) => ["abandoned", "withdrawn"].includes(lane.outcome));
  const active = lanes.filter((lane) => !rejected.includes(lane) && !abandoned.includes(lane));
  // Keep the outer edges clear for direct Submitted → outcome routes. Interview
  // lanes are ordered by outcome, but share one evenly spaced interior sequence.
  const top = 24 + FLOW_INTERVIEW_EDGE_INSET;
  const bottom = chartHeight - 30 - FLOW_INTERVIEW_EDGE_INSET;
  const laneGap = FLOW_INTERVIEW_LANE_GAP;
  const orderedLanes = [...rejected, ...active, ...abandoned];
  const routesHeight = orderedLanes.reduce((sum, lane) => sum + lane.height, 0)
    + Math.max(0, orderedLanes.length - 1) * laneGap;
  let cursor = top + Math.max(0, (bottom - top - routesHeight) / 2);

  orderedLanes.forEach((lane) => {
    positionFlowInterviewLane(lane, cursor);
    cursor += lane.height + laneGap;
  });
}

function compareFlowInterviewLanes(left, right) {
  return left.nodes.length - right.nodes.length
    || left.anchorY - right.anchorY
    || left.applicationId.localeCompare(right.applicationId);
}

function positionFlowInterviewLane(lane, y) {
  const centerY = y + lane.height / 2;
  lane.nodes.forEach((node) => {
    node.y = centerY - node.height / 2;
  });
}

function alignFlowInterviewContinuations(nodes) {
  const continuationNodes = nodes.filter((node) => (
    node.phase === "interview" && node.interviewRound > 2 && node.applicationId
  ));
  if (!continuationNodes.length) return;

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  continuationNodes.forEach((node) => {
    const interviewTwo = nodeById.get(`interview:2:${node.applicationId}`);
    if (!interviewTwo) return;

    const interviewTwoCenterY = interviewTwo.y + interviewTwo.height / 2;
    node.y = interviewTwoCenterY - node.height / 2;
  });
}

function layoutFlowLinks(nodes, links, linkUnit, portGap, chartHeight, activeLinkStyle) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const progressNode = nodes.find((node) => node.id === "in_progress");
  const laidOutLinks = links.map((link) => ({
    ...link,
    source: nodeById.get(link.sourceId),
    target: nodeById.get(link.targetId),
    width: flowLinkWidth(link, linkUnit, activeLinkStyle),
  }));
  laidOutLinks.forEach((link) => {
    if (!progressNode || link.source.phase !== "submitted" || link.target.phase !== "outcome") return;
    link.progressBypassY = flowDirectOutcomeBypassY(link, progressNode, chartHeight);
    const sourceX = link.source.x + link.source.width;
    const targetX = link.target.x;
    link.progressBypassStartX = Math.min(
      targetX - 96,
      sourceX + Math.max(36, Math.min(72, (progressNode.x - sourceX) * 0.22))
    );
    link.progressBypassEndX = Math.max(
      link.progressBypassStartX + 96,
      Math.min(targetX - 48, progressNode.x + progressNode.width + 48)
    );
  });
  laidOutLinks.forEach((link) => { link.color = flowLinkColor(link); });

  nodes.forEach((node) => {
    const outgoing = laidOutLinks
      .filter((link) => link.sourceId === node.id)
      .sort((a, b) => a.target.y - b.target.y || a.target.order - b.target.order);
    const incoming = laidOutLinks
      .filter((link) => link.targetId === node.id)
      .sort((a, b) => a.source.y - b.source.y || a.source.order - b.source.order);
    positionFlowPorts(outgoing, node, "sourceY", portGap);
    positionFlowPorts(incoming, node, "targetY", portGap);
  });

  return laidOutLinks;
}

function positionFlowPorts(links, node, property, portGap) {
  const totalWidth = links.reduce((sum, link) => sum + link.width, 0) + Math.max(0, links.length - 1) * portGap;
  let cursor = node.y + (node.height - totalWidth) / 2;

  links.forEach((link) => {
    link[property] = cursor + link.width / 2;
    cursor += link.width + portGap;
  });
}

function flowLinkColor(link) {
  if (link.target.phase === "interview") return "#c7922f";
  if (link.target.phase === "outcome") {
    return {
      offer_accepted: "#2f6f5e",
      rejected: "#b95d54",
      abandoned: "#65717d",
      withdrawn: "#6f5d8c",
    }[link.target.id] || "#2f6f5e";
  }
  return {
    submitted: "#315b8f",
    progress: "#4e769d",
    offer: "#2f6f5e",
    outcome: "#2f6f5e",
  }[link.target.phase] || "#65717d";
}

function renderFlowLink(link) {
  if (Number.isFinite(link.progressBypassY)) return renderFlowProgressBypassLink(link);

  const curve = Math.max(56, (link.target.x - (link.source.x + link.source.width)) * 0.34);
  return `
    <path
      class="flow-link"
      d="M ${link.source.x + link.source.width} ${link.sourceY} C ${link.source.x + link.source.width + curve} ${link.sourceY}, ${link.target.x - curve} ${link.targetY}, ${link.target.x} ${link.targetY}"
      fill="none"
      stroke="${link.color}"
      stroke-width="${link.width}"
    ><title>${escapeHtml(flowLinkTitle(link))}</title></path>
  `;
}

function flowDirectOutcomeBypassY(link, progressNode, chartHeight) {
  const routeAboveProgress = link.target.id === "rejected" || link.target.id === "offer_accepted"
    ? true
    : link.target.id === "abandoned" || link.target.id === "withdrawn"
      ? false
      : link.target.y + link.target.height / 2 < progressNode.y + progressNode.height / 2;
  const edgeClearance = Math.max(30, link.width / 2 + 10);

  return routeAboveProgress
    ? edgeClearance
    : chartHeight - edgeClearance;
}

function renderFlowProgressBypassLink(link) {
  const sourceX = link.source.x + link.source.width;
  const targetX = link.target.x;
  const progressBypassY = link.progressBypassY;
  const startControlX = link.progressBypassStartX;
  const endControlX = link.progressBypassEndX;

  return `
    <path
      class="flow-link"
      d="M ${sourceX} ${link.sourceY} C ${startControlX} ${progressBypassY}, ${endControlX} ${progressBypassY}, ${targetX} ${link.targetY}"
      fill="none"
      stroke="${link.color}"
      stroke-width="${link.width}"
    ><title>${escapeHtml(flowLinkTitle(link))}</title></path>
  `;
}

function flowLinkTitle(link) {
  const names = link.applications
    .slice(0, 4)
    .map((app) => app.jobTitle ? `${app.companyName} — ${app.jobTitle}` : app.companyName)
    .join("\n");
  const remaining = link.applications.length - 4;
  const suffix = remaining > 0 ? "\nand more" : "";
  return `${link.source.label} → ${link.target.label}${names ? `\n${names}${suffix}` : ""}`;
}

function renderFlowNode(node) {
  const labelLines = flowNodeLabelLines(node.label);
  const roomy = node.flowPresentation === "roomy";
  const comfortable = node.flowPresentation === "comfortable";
  const labelLineHeight = roomy ? 33 : comfortable ? 22 : 17;
  const showsCount = node.phase !== "interview";
  const labelY = node.y + (node.detail
    ? Math.round(node.height * (roomy ? 0.38 : comfortable ? 0.4 : 0.42))
    : labelLines.length === 1
      ? Math.round(node.height * (roomy ? 0.62 : 0.6))
      : Math.round(node.height * 0.35));
  const detailY = node.y + node.height - (roomy ? 22 : comfortable ? 11 : 7);
  const countY = node.y + (roomy ? 40 : comfortable ? 22 : 17);

  return `
    <g>
      <rect class="flow-node" x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="${roomy ? 14 : 8}" />
      ${labelLines.map((line, index) => `<text class="flow-node-label" x="${node.x + (roomy ? 22 : 10)}" y="${labelY + index * labelLineHeight}">${escapeHtml(line)}</text>`).join("")}
      ${node.detail ? `<text class="flow-node-detail" x="${node.x + (roomy ? 22 : 10)}" y="${detailY}">${escapeHtml(truncateLabel(node.detail, 17))}</text>` : ""}
      ${showsCount ? `<text class="flow-node-count" x="${node.x + node.width - (roomy ? 22 : 10)}" y="${countY}" text-anchor="end">${node.value}</text>` : ""}
      <title>${escapeHtml(`${node.label}${node.detail ? ` — ${node.detail}` : ""}: ${node.value}`)}</title>
    </g>
  `;
}

function flowNodeLabelLines(label) {
  return {
    "Advanced to initial screening": ["Advanced to", "initial screening"],
    "Offer received": ["Offer", "received"],
    Headhunter: ["Head", "hunter"],
  }[label] || [truncateLabel(label, 18)];
}

function flowOutcomeLabel(stage) {
  return stage === "Applied" ? "In Progress" : stage;
}

function truncateLabel(label, maxLength) {
  if (label.length <= maxLength) return label;
  return `${label.slice(0, maxLength - 1)}...`;
}

function renderLineChart(counts) {
  const entries = Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) return `<p class="empty">No submissions yet.</p>`;

  const width = 520;
  const height = 180;
  const padding = 34;
  const visibleLabelIndexes = lineChartLabelIndexes(entries.length, width, padding);
  const max = Math.max(1, ...entries.map(([, value]) => value));
  const points = entries.map(([, value], index) => {
    const x = padding + (index * (width - padding * 2)) / Math.max(1, entries.length - 1);
    const y = height - padding - (value / max) * (height - padding * 2);
    return { x, y, value };
  });
  const path = points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" ");

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Submissions by week line chart">
      <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#d9dedb" />
      <line x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}" stroke="#d9dedb" />
      <path d="${path}" fill="none" stroke="#2f6f5e" stroke-width="3" />
      ${points.map((point, index) => `
        <g>
          <title>${formatShortDate(entries[index][0])}: ${point.value} submission${point.value === 1 ? "" : "s"}</title>
          <circle cx="${point.x}" cy="${point.y}" r="5" fill="#315b8f" />
          <text x="${point.x}" y="${point.y - 10}" text-anchor="middle" class="chart-value">${point.value}</text>
          ${visibleLabelIndexes.has(index) ? `<text x="${point.x}" y="${height - 10}" text-anchor="middle" class="chart-label">${formatShortDate(entries[index][0])}</text>` : ""}
        </g>
      `).join("")}
    </svg>
  `;
}

function lineChartLabelIndexes(entryCount, width, padding) {
  const minimumLabelSpacing = 64;
  const maximumLabels = Math.max(2, Math.floor((width - padding * 2) / minimumLabelSpacing) + 1);
  const labelCount = Math.min(entryCount, maximumLabels);

  return new Set(Array.from({ length: labelCount }, (_, index) => (
    Math.round((index * (entryCount - 1)) / Math.max(1, labelCount - 1))
  )));
}

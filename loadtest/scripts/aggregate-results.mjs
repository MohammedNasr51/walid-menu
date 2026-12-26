import fs from "node:fs";
import path from "node:path";

const RESULTS_DIR = process.argv[2] || path.resolve("loadtest/results");

function readJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function fmt(val, digits = 1) {
  if (typeof val !== "number" || !Number.isFinite(val)) return "N/A";
  return val.toFixed(digits);
}

function evaluateRun(meta, k6, res) {
  const menuP95 = k6?.metrics?.menu_read_duration?.["p(95)"];
  const menuP99 = k6?.metrics?.menu_read_duration?.["p(99)"];
  const dashP95 = k6?.metrics?.dashboard_op_duration?.["p(95)"];
  const dashP99 = k6?.metrics?.dashboard_op_duration?.["p(99)"];
  const errRate = k6?.metrics?.unexpected_error_rate?.rate ?? 1;
  const errCount = k6?.metrics?.unexpected_errors?.count ?? 0;
  const rate429 = k6?.metrics?.rate_limited_429?.count ?? 0;
  const successReqs = k6?.metrics?.successful_requests?.count ?? 0;
  const totalReqs = k6?.metrics?.http_reqs?.count ?? 0;
  const totalRps = k6?.metrics?.http_reqs?.rate ?? 0;
  const effectiveRps = totalReqs > 0 ? totalRps * (successReqs / totalReqs) : 0;
  const droppedIterations = k6?.metrics?.dropped_iterations?.count ?? 0;

  const peakMemMiB = res?.peakMemMiB ?? null;
  const memBudgetMiB = res?.memBudgetMiB ?? meta?.apiMemBudgetMiB ?? null;
  const peakMemPct = peakMemMiB !== null && memBudgetMiB ? (peakMemMiB / memBudgetMiB) * 100 : null;
  const peakCpuPct = res?.peakCpuPct ?? null;
  const oomKilled = Boolean(res?.oomKilled);
  const restartCount = res?.restartCount ?? 0;

  const reasons = [];
  if (typeof menuP95 === "number" && menuP95 >= 500) reasons.push(`menu p95 ${fmt(menuP95)}ms >= 500ms`);
  if (typeof dashP95 === "number" && dashP95 >= 1000) reasons.push(`dash p95 ${fmt(dashP95)}ms >= 1000ms`);
  if (errRate >= 0.01) reasons.push(`errRate ${fmt(errRate * 100, 2)}% >= 1%`);
  if (oomKilled || restartCount > 0) reasons.push(`OOM=${oomKilled}, restarts=${restartCount}`);
  if (peakMemPct !== null && peakMemPct >= 80) reasons.push(`peakRAM ${fmt(peakMemPct)}% >= 80%`);

  return {
    runId: meta?.runId || "unknown",
    profile: meta?.profileLabel || "unknown",
    mode: meta?.mode || k6?.mode || "unknown",
    repeat: meta?.repeat ?? 1,
    vus: meta?.targetVUs ?? k6?.targetVUs ?? 0,
    achievedRps: effectiveRps,
    rawRps: totalRps,
    menuP95,
    menuP99,
    dashP95,
    dashP99,
    unexpectedErrors: errCount,
    unexpectedErrorRatePct: errRate * 100,
    rateLimited429: rate429,
    droppedIterations,
    peakMemMiB,
    memBudgetMiB,
    peakMemPct,
    peakCpuPct,
    oomKilled,
    restartCount,
    peakHostLoad1: res?.peakHostLoad1 ?? null,
    passed: reasons.length === 0,
    reasons,
  };
}

function main() {
  if (!fs.existsSync(RESULTS_DIR)) {
    console.error(`Results directory not found: ${RESULTS_DIR}`);
    process.exit(1);
  }

  const dirs = fs
    .readdirSync(RESULTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const rows = [];
  for (const dir of dirs) {
    const full = path.join(RESULTS_DIR, dir);
    const meta = readJson(path.join(full, "run-meta.json"));
    const k6 = readJson(path.join(full, "k6-summary.json"));
    const res = readJson(path.join(full, "resources-summary.json"));
    if (!meta && !k6) continue;
    rows.push(evaluateRun(meta || { runId: dir }, k6, res));
  }

  const modeOrder = { warm_single: 1, cold_cache: 2, burst: 3, sustained: 4 };
  rows.sort((a, b) => {
    if (a.profile !== b.profile) return a.profile.localeCompare(b.profile);
    const ma = modeOrder[a.mode] ?? 99;
    const mb = modeOrder[b.mode] ?? 99;
    if (ma !== mb) return ma - mb;
    if (a.vus !== b.vus) return a.vus - b.vus;
    return a.repeat - b.repeat;
  });

  const lines = [
    "| RAM profile | Mode / Repeat | VUs | Achieved RPS (excl. 429) | Menu p95 / p99 (ms) | Dashboard p95 / p99 (ms) | Unexpected errors | 429s | Peak RAM (MiB / % budget) | Peak CPU (%) | OOM / restarts | Pass / Fail |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ];

  for (const r of rows) {
    const passText = r.passed ? "PASS" : `FAIL (${r.reasons.join("; ")})`;
    lines.push(
      `| ${r.profile} | ${r.mode} #${r.repeat} | ${r.vus} | ${fmt(r.achievedRps, 2)} | ${fmt(r.menuP95)} / ${fmt(r.menuP99)} | ${fmt(r.dashP95)} / ${fmt(r.dashP99)} | ${r.unexpectedErrors} (${fmt(r.unexpectedErrorRatePct, 2)}%) | ${r.rateLimited429} | ${fmt(r.peakMemMiB)} / ${fmt(r.peakMemPct)}% | ${fmt(r.peakCpuPct)}% | ${r.oomKilled ? "OOM" : "no"} / ${r.restartCount} | ${passText} |`,
    );
  }

  const markdown = lines.join("\n") + "\n";
  fs.writeFileSync(path.join(RESULTS_DIR, "summary-table.md"), markdown);
  fs.writeFileSync(path.join(RESULTS_DIR, "summary.json"), JSON.stringify(rows, null, 2));
  console.log(markdown);
}

main();

#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${1:?Usage: sample-resources.sh <container_name> <output_dir> <mem_budget_mib>}"
OUT_DIR="${2:?Usage: sample-resources.sh <container_name> <output_dir> <mem_budget_mib>}"
MEM_BUDGET_MIB="${3:-768}"
INTERVAL_SEC="${SAMPLE_INTERVAL_SEC:-2}"

mkdir -p "$OUT_DIR"
CSV_FILE="$OUT_DIR/resources.csv"
SUMMARY_FILE="$OUT_DIR/resources-summary.json"

echo "timestamp_utc,container_cpu_pct,mem_used_mib,mem_limit_mib,mem_pct,pids,restart_count,oom_killed,status,host_load1,host_mem_avail_mib" > "$CSV_FILE"

to_mib() {
  local raw="$1"
  awk -v s="$raw" 'BEGIN {
    val = s + 0;
    if (s ~ /GiB$/) printf "%.2f", val * 1024;
    else if (s ~ /GB$/) printf "%.2f", val * 953.674;
    else if (s ~ /MiB$/) printf "%.2f", val;
    else if (s ~ /MB$/) printf "%.2f", val * 0.953674;
    else if (s ~ /KiB$/) printf "%.2f", val / 1024;
    else if (s ~ /kB$/) printf "%.2f", val / 1048.576;
    else printf "%.2f", val / 1048576;
  }'
}

write_summary() {
  awk -F',' -v budget="$MEM_BUDGET_MIB" '
    NR == 1 { next }
    {
      samples++
      cpu = $2 + 0
      mem = $3 + 0
      restarts = $7 + 0
      load1 = $10 + 0
      if (cpu > max_cpu) max_cpu = cpu
      sum_cpu += cpu
      if (mem > max_mem) max_mem = mem
      sum_mem += mem
      if (restarts > max_restarts) max_restarts = restarts
      if ($8 == "true") oom = "true"
      if (load1 > max_load1) max_load1 = load1
    }
    END {
      if (oom == "") oom = "false"
      avg_cpu = (samples > 0) ? sum_cpu / samples : 0
      avg_mem = (samples > 0) ? sum_mem / samples : 0
      pct_budget = (budget > 0) ? (max_mem / budget) * 100 : 0
      printf "{\n"
      printf "  \"samples\": %d,\n", samples
      printf "  \"memBudgetMiB\": %.2f,\n", budget
      printf "  \"peakMemMiB\": %.2f,\n", max_mem
      printf "  \"avgMemMiB\": %.2f,\n", avg_mem
      printf "  \"peakMemPctOfBudget\": %.2f,\n", pct_budget
      printf "  \"peakCpuPct\": %.2f,\n", max_cpu
      printf "  \"avgCpuPct\": %.2f,\n", avg_cpu
      printf "  \"restartCount\": %d,\n", max_restarts
      printf "  \"oomKilled\": %s,\n", oom
      printf "  \"peakHostLoad1\": %.2f\n", max_load1
      printf "}\n"
    }
  ' "$CSV_FILE" > "$SUMMARY_FILE"
}

trap 'write_summary; exit 0' TERM INT EXIT

while true; do
  TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  STATS=$(docker stats --no-stream --format "{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}},{{.PIDs}}" "$CONTAINER_NAME" 2>/dev/null || echo "0%,0MiB / 0MiB,0%,0")
  INSPECT=$(docker inspect --format "{{.RestartCount}},{{.State.OOMKilled}},{{.State.Status}}" "$CONTAINER_NAME" 2>/dev/null || echo "0,false,missing")

  CPU_RAW=$(echo "$STATS" | cut -d',' -f1 | tr -d '%')
  MEM_PAIR=$(echo "$STATS" | cut -d',' -f2)
  MEM_USED_RAW=$(echo "$MEM_PAIR" | awk -F'/' '{gsub(/ /,"",$1); print $1}')
  MEM_LIM_RAW=$(echo "$MEM_PAIR" | awk -F'/' '{gsub(/ /,"",$2); print $2}')
  MEM_PCT=$(echo "$STATS" | cut -d',' -f3 | tr -d '%')
  PIDS=$(echo "$STATS" | cut -d',' -f4)

  MEM_USED_MIB=$(to_mib "$MEM_USED_RAW")
  MEM_LIM_MIB=$(to_mib "$MEM_LIM_RAW")

  RESTARTS=$(echo "$INSPECT" | cut -d',' -f1)
  OOM=$(echo "$INSPECT" | cut -d',' -f2)
  STATUS=$(echo "$INSPECT" | cut -d',' -f3)

  HOST_LOAD1=$(awk '{print $1}' /proc/loadavg 2>/dev/null || echo "0")
  HOST_MEM_AVAIL_MIB=$(awk '/MemAvailable:/ {printf "%.2f", $2/1024}' /proc/meminfo 2>/dev/null || echo "0")

  echo "${TS},${CPU_RAW},${MEM_USED_MIB},${MEM_LIM_MIB},${MEM_PCT},${PIDS},${RESTARTS},${OOM},${STATUS},${HOST_LOAD1},${HOST_MEM_AVAIL_MIB}" >> "$CSV_FILE"
  sleep "$INTERVAL_SEC"
done

#!/usr/bin/env bash
set -euo pipefail

# Runs all configured benchmark stages sequentially for a single VPS RAM profile.
# Usage: run-profile.sh <profile_id> <profile_label> <mem_mib> <v8_old_space_mib>

PROFILE_ID="${1:?Missing profile_id}"
PROFILE_LABEL="${2:?Missing profile_label}"
MEM_MIB="${3:?Missing mem_mib}"
V8_MAX_OLD_SPACE_MIB="${4:?Missing v8_old_space_mib}"

CPU_LIMIT="${CPU_LIMIT:-1.0}"
WARMUP_SECONDS="${WARMUP_SECONDS:-60}"
STEADY_SECONDS="${STEADY_SECONDS:-120}"
REPEATS="${REPEATS:-2}"
VU_STAGES="${VU_STAGES:-25,50,100,200}"
INCLUDE_COLD_CACHE="${INCLUDE_COLD_CACHE:-true}"
INCLUDE_BURST="${INCLUDE_BURST:-true}"
INCLUDE_SUSTAINED="${INCLUDE_SUSTAINED:-false}"
DOCKER_NETWORK_ARG="${DOCKER_NETWORK_ARG:-}"

RESULTS_ROOT="${RESULTS_ROOT:-loadtest/results}"
IMAGE_TAG="${IMAGE_TAG:-waleed-api-loadtest:local}"
CONTAINER_NAME="waleed-api-${PROFILE_ID}"

start_api_container() {
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true

  # shellcheck disable=SC2086
  docker run -d \
    --name "$CONTAINER_NAME" \
    --restart no \
    --memory "${MEM_MIB}m" \
    --memory-swap "${MEM_MIB}m" \
    --cpus "${CPU_LIMIT}" \
    -p 127.0.0.1:4000:4000 \
    $DOCKER_NETWORK_ARG \
    -e NODE_ENV=production \
    -e PORT=4000 \
    -e NODE_OPTIONS="--max-old-space-size=${V8_MAX_OLD_SPACE_MIB}" \
    -e MONGODB_URI="$CONTAINER_MONGODB_URI" \
    -e JWT_SECRET="$LOADTEST_JWT_SECRET" \
    -e CLIENT_ORIGINS="https://loadtest-menu.example.invalid,https://loadtest-dashboard.example.invalid" \
    -e PUBLIC_MENU_URL="https://loadtest-menu.example.invalid/loadtest-patisserie" \
    -e COOKIE_SAME_SITE=none \
    "$IMAGE_TAG" >/dev/null

  # Wait for /api/health
  local ok=0
  for _ in $(seq 1 30); do
    if curl -sf http://127.0.0.1:4000/api/health >/dev/null 2>&1; then
      ok=1
      break
    fi
    sleep 1
  done
  if [ "$ok" -ne 1 ]; then
    echo "ERROR: API container ${CONTAINER_NAME} failed health check."
    docker logs "$CONTAINER_NAME" | tail -n 50 || true
    return 1
  fi
}

stop_api_container() {
  local run_dir="$1"
  docker logs "$CONTAINER_NAME" > "${run_dir}/container.log" 2>&1 || true
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
}

run_single_stage() {
  local mode="$1"
  local vus="$2"
  local repeat="$3"
  local warmup="$4"
  local steady="$5"

  local run_id="${PROFILE_ID}_${mode}_vus${vus}_r${repeat}"
  local run_dir="${RESULTS_ROOT}/${run_id}"
  mkdir -p "$run_dir"

  echo "============================================================"
  echo "Starting run: ${run_id} (RAM=${MEM_MIB}MiB, CPU=${CPU_LIMIT}, VUs=${vus}, warmup=${warmup}s, steady=${steady}s)"
  echo "============================================================"

  # Reset transient loadtest orders & audit logs between runs for identical fixtures
  MONGODB_URI="$HOST_MONGODB_URI" node loadtest/scripts/cleanup.mjs --between-runs

  # Fresh container per run so memory measurements and cache state start cleanly
  start_api_container

  cat > "${run_dir}/run-meta.json" <<EOF
{
  "runId": "${run_id}",
  "profileId": "${PROFILE_ID}",
  "profileLabel": "${PROFILE_LABEL}",
  "apiMemBudgetMiB": ${MEM_MIB},
  "v8MaxOldSpaceMiB": ${V8_MAX_OLD_SPACE_MIB},
  "cpuLimit": "${CPU_LIMIT}",
  "mode": "${mode}",
  "targetVUs": ${vus},
  "repeat": ${repeat},
  "warmupSeconds": ${warmup},
  "steadySeconds": ${steady}
}
EOF

  # Start background resource sampler
  bash loadtest/scripts/sample-resources.sh "$CONTAINER_NAME" "$run_dir" "$MEM_MIB" &
  local sampler_pid=$!

  # Run k6 outside the API container; never fail the entire suite if soft thresholds trip
  set +e
  API_BASE_URL="http://127.0.0.1:4000" \
  FIXTURES_PATH="$(pwd)/loadtest/fixtures.json" \
  LOADTEST_OWNER_PASSWORD="$LOADTEST_OWNER_PASSWORD" \
  DASHBOARD_ORIGIN="https://loadtest-dashboard.example.invalid" \
  BENCHMARK_MODE="$mode" \
  TARGET_VUS="$vus" \
  WARMUP_SECONDS="$warmup" \
  STEADY_SECONDS="$steady" \
  K6_SUMMARY_OUT="${run_dir}/k6-summary.json" \
  k6 run --no-color loadtest/k6/benchmark.js > "${run_dir}/k6-stdout.log" 2>&1
  local k6_exit=$?
  set -e

  echo "k6 exited with code ${k6_exit} for ${run_id}"
  kill -TERM "$sampler_pid" >/dev/null 2>&1 || true
  wait "$sampler_pid" >/dev/null 2>&1 || true

  stop_api_container "$run_dir"
}

IFS=',' read -ra STAGES <<< "$VU_STAGES"
for rep in $(seq 1 "$REPEATS"); do
  for vus in "${STAGES[@]}"; do
    vus_trimmed="$(echo "$vus" | xargs)"
    [ -z "$vus_trimmed" ] && continue
    run_single_stage "warm_single" "$vus_trimmed" "$rep" "$WARMUP_SECONDS" "$STEADY_SECONDS"
  done
done

if [ "$INCLUDE_COLD_CACHE" = "true" ]; then
  for rep in $(seq 1 "$REPEATS"); do
    run_single_stage "cold_cache" "50" "$rep" "$WARMUP_SECONDS" "$STEADY_SECONDS"
  done
fi

if [ "$INCLUDE_BURST" = "true" ]; then
  run_single_stage "burst" "200" "1" "15" "60"
fi

if [ "$INCLUDE_SUSTAINED" = "true" ]; then
  run_single_stage "sustained" "100" "1" "60" "600"
fi

#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$BACKEND_DIR"

python manage.py migrate --skip-checks
python manage.py seed_dag_planner_demo --skip-checks

cat <<'EOF'

Demo sample input for login API:
POST http://localhost:8000/api/auths/email-otp/login/
{
  "email": "planner.demo@example.com",
  "password": "PlannerDemo123!",
  "wallet_address": "0x1111111111111111111111111111111111111111"
}

Then open UI page:
http://localhost:3000/proposals/dag-planner
EOF

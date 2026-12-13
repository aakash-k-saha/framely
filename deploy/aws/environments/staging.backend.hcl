# terraform init -reconfigure -backend-config=environments/staging.backend.hcl -backend-config="bucket=<state_bucket from bootstrap>"
key          = "framely/staging.tfstate"
region       = "ap-south-1"
encrypt      = true
use_lockfile = true

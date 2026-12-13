# terraform init -reconfigure -backend-config=environments/prod.backend.hcl -backend-config="bucket=<state_bucket from bootstrap>"
key          = "framely/prod.tfstate"
region       = "ap-south-1"
encrypt      = true
use_lockfile = true

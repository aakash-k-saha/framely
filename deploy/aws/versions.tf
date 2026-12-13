# Framely hosting on AWS, one copy per environment (staging, prod), in Mumbai (PRD 7.1, D-17).
# Usage: the Hosting section of README.md.
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.75" }
    random = { source = "hashicorp/random", version = "~> 3.9" }
  }
  # State lives in the S3 bucket that bootstrap/ creates, one key per environment:
  # terraform init -backend-config=environments/<env>.backend.hcl
  backend "s3" {}
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { app = "framely", environment = var.environment, managed_by = "terraform" }
  }
}

data "aws_availability_zones" "available" { state = "available" }
data "aws_caller_identity" "current" {}

locals {
  name = "framely-${var.environment}"
  azs  = slice(data.aws_availability_zones.available.names, 0, 2)
}

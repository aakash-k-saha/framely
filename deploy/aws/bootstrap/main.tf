# Run once per AWS account, from a laptop with admin access, before the first deploy:
#   cd deploy/aws/bootstrap && terraform init && terraform apply -var github_repo=<owner>/framely
# Creates the private, encrypted, versioned bucket for Terraform state, and the role GitHub Actions
# takes (through OpenID Connect, so no AWS key is stored in GitHub) to deploy staging and prod.
# Its own state stays on the laptop that ran it (terraform.tfstate here; it holds no secrets).
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.75" }
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "github_repo" {
  description = "owner/name of the GitHub repository that deploys, e.g. aakash-k-saha/framely."
  type        = string
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { app = "framely", managed_by = "terraform-bootstrap" }
  }
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "state" {
  bucket = "framely-terraform-state-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "aws:kms" }
  }
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

# Only workflow jobs that run in the repository's "staging" or "prod" GitHub environment can take this role.
# Give "prod" required reviewers in GitHub, so a production deploy waits for a person.
resource "aws_iam_role" "deploy" {
  name = "framely-github-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = { "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com" }
        StringLike = {
          "token.actions.githubusercontent.com:sub" = [
            "repo:${var.github_repo}:environment:staging",
            "repo:${var.github_repo}:environment:prod",
          ]
        }
      }
    }]
  })
}

# Terraform creates networks, roles, databases and buckets, so the deploy role needs broad rights.
# It can only be used from the two GitHub environments above.
resource "aws_iam_role_policy_attachment" "deploy" {
  role       = aws_iam_role.deploy.name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}

output "state_bucket" {
  description = "Put in environments/*.backend.hcl and the TF_STATE_BUCKET GitHub variable."
  value       = aws_s3_bucket.state.bucket
}

output "deploy_role_arn" {
  description = "Put in the AWS_DEPLOY_ROLE_ARN GitHub variable."
  value       = aws_iam_role.deploy.arn
}

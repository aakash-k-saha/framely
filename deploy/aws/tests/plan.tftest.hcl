# terraform test: plans staging and prod against a mocked AWS, so a mistake in the files shows up
# without an AWS account. Run from deploy/aws: terraform init -backend=false && terraform test
mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["ap-south-1a", "ap-south-1b", "ap-south-1c"] }
  }
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_resource "aws_ses_domain_dkim" {
    defaults = { dkim_tokens = ["a", "b", "c"] }
  }
  mock_resource "aws_ses_domain_identity" {
    defaults = { arn = "arn:aws:ses:ap-south-1:123456789012:identity/framely.app" }
  }
  mock_resource "aws_acm_certificate" {
    defaults = { arn = "arn:aws:acm:ap-south-1:123456789012:certificate/x" }
  }
  mock_resource "aws_s3_bucket" {
    defaults = { arn = "arn:aws:s3:::framely-test-photos" }
  }
  mock_resource "aws_iam_openid_connect_provider" {
    defaults = { arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" }
  }
  mock_resource "aws_secretsmanager_secret" {
    defaults = { arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:x" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/x" }
  }
  mock_resource "aws_sns_topic" {
    defaults = { arn = "arn:aws:sns:ap-south-1:123456789012:x" }
  }
  mock_resource "aws_lb_target_group" {
    defaults = { arn = "arn:aws:elasticloadbalancing:ap-south-1:123456789012:targetgroup/x/1" }
  }
}
mock_provider "random" {}



variables {
  image_tag             = "abc1234"
  route53_zone_id       = "Z123"
  sentry_dsn            = "https://key@o1.ingest.de.sentry.io/1"
  operator_name         = "Framely"
  privacy_contact_email = "privacy@framely.app"
  mail_domain           = "framely.app"
  mail_from             = "Framely <no-reply@framely.app>"
}

run "staging" {
  command = plan
  variables {
    environment = "staging"
    api_domain  = "api.staging.framely.app"
  }
  assert {
    condition     = length(aws_nat_gateway.main) == 1 && !aws_db_instance.main.multi_az
    error_message = "staging should be the small, single-zone shape"
  }
  assert {
    condition     = local.api_env.S3_CREDENTIALS == "task-role" && local.api_env.TRUST_PROXY_HOPS == "1" && local.api_env.WEB_PREVIEW_ORIGINS == "none"
    error_message = "the API must reach storage through its IAM role (no storage key), trust the load balancer, and refuse the web preview"
  }
  assert {
    condition     = aws_db_instance.main.storage_encrypted && !aws_db_instance.main.publicly_accessible
    error_message = "the database must be encrypted and private"
  }
}

run "prod" {
  command = plan
  variables {
    environment         = "prod"
    api_domain          = "api.framely.app"
    api_count           = 2
    db_multi_az         = true
    nat_per_az          = true
    deletion_protection = true
  }
  assert {
    condition     = length(aws_nat_gateway.main) == 2 && aws_db_instance.main.multi_az && aws_db_instance.main.deletion_protection
    error_message = "prod should survive a zone outage and refuse deletion"
  }
}

run "refuses_other_environments" {
  command = plan
  variables {
    environment = "dev"
    api_domain  = "api.dev.framely.app"
  }
  expect_failures = [var.environment]
}

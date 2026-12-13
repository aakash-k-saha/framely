# Secrets live in Secrets Manager and reach the API as environment values when a task starts.
# Nothing secret is in the image, the task definition or the repo. Terraform state holds them too,
# which is why the state bucket (bootstrap/) is private, encrypted and versioned.

resource "random_password" "auth" {
  length  = 64
  special = false
}

locals {
  secrets = {
    DATABASE_URL = "postgres://framely:${random_password.db.result}@${aws_db_instance.main.address}:5432/framely?sslmode=require"
    AUTH_SECRET  = random_password.auth.result
    SMTP_URL     = "smtps://${urlencode(aws_iam_access_key.smtp.id)}:${urlencode(aws_iam_access_key.smtp.ses_smtp_password_v4)}@email-smtp.${var.region}.amazonaws.com:465"
  }
}

resource "aws_secretsmanager_secret" "api" {
  for_each                = local.secrets
  name                    = "${local.name}/${each.key}"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "api" {
  for_each      = local.secrets
  secret_id     = aws_secretsmanager_secret.api[each.key].id
  secret_string = each.value
}

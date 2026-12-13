output "api_url" {
  description = "Set as EXPO_PUBLIC_API_URL in the app build for this environment (eas.json)."
  value       = "https://${var.api_domain}"
}

output "ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "photo_bucket" {
  value = aws_s3_bucket.photos.bucket
}

output "database_address" {
  value = aws_db_instance.main.address
}

output "log_group" {
  value = aws_cloudwatch_log_group.api.name
}

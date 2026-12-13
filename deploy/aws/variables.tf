variable "environment" {
  description = "staging or prod. Each gets its own network, database, bucket, keys and logs."
  type        = string
  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "environment must be staging or prod."
  }
}

variable "region" {
  description = "AWS region. Mumbai, so data stays in India (D-17)."
  type        = string
  default     = "ap-south-1"
}

variable "route53_zone_id" {
  description = "Route 53 hosted zone that holds api_domain and mail_domain."
  type        = string
}

variable "api_domain" {
  description = "Where the app reaches the API, e.g. api.framely.app or api.staging.framely.app."
  type        = string
}

variable "mail_domain" {
  description = "Domain sign-in emails come from (verified in SES with DKIM), e.g. framely.app."
  type        = string
}

variable "mail_from" {
  description = "From line of sign-in emails, e.g. Framely <no-reply@framely.app>."
  type        = string
}

variable "image_tag" {
  description = "API image tag in ECR (the git commit). The deploy workflow sets it."
  type        = string
}

variable "google_client_ids" {
  description = "Comma-separated Google OAuth client ids allowed to sign in (the iOS client id), or none."
  type        = string
  default     = "none"
}

variable "sentry_dsn" {
  description = "Sentry DSN for the API. Required: the API refuses to start in production without it."
  type        = string
}

variable "operator_name" {
  description = "Who runs Framely, named on the privacy policy."
  type        = string
}

variable "privacy_contact_email" {
  description = "Where privacy requests go, shown on the privacy policy."
  type        = string
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "api_cpu" {
  description = "Fargate CPU units per API task. Photo processing runs in the same task."
  type        = number
  default     = 1024
}

variable "api_memory" {
  description = "Fargate memory (MiB) per API task. Two 48 MP photos resize at once, about 200 MB each."
  type        = number
  default     = 2048
}

variable "api_count" {
  description = "API tasks running. 2 or more spreads them across both zones."
  type        = number
  default     = 1
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_engine_version" {
  description = "PostgreSQL major version, the same as compose.yaml."
  type        = string
  default     = "18"
}

variable "db_allocated_storage" {
  type    = number
  default = 20
}

variable "db_multi_az" {
  description = "A standby database in the second zone (prod)."
  type        = bool
  default     = false
}

variable "db_backup_days" {
  description = "Days of database backups (point-in-time restore). The privacy policy says backups of deleted data go within 14 days."
  type        = number
  default     = 14
}

variable "deletion_protection" {
  description = "Refuse to delete the database and the load balancer (prod)."
  type        = bool
  default     = false
}

variable "log_retention_days" {
  description = "Days API logs stay in CloudWatch. 90 matches the longest searchable group in PRD 7.6."
  type        = number
  default     = 90
}

variable "nat_per_az" {
  description = "One NAT gateway per zone (prod, survives a zone outage) instead of one shared."
  type        = bool
  default     = false
}

variable "alarm_email" {
  description = "Email that gets CloudWatch alarms (API errors, unhealthy tasks, database CPU and space). Empty for none."
  type        = string
  default     = ""
}

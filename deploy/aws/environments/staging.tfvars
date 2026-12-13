# Staging: the same as prod, smaller and cheaper. Values marked CHANGE come from Aakash's accounts.
environment           = "staging"
route53_zone_id       = "CHANGE"                                 # Route 53 hosted zone of the domain
api_domain            = "api.staging.framely.app"                # CHANGE to the real domain
mail_domain           = "staging.framely.app"                    # CHANGE
mail_from             = "Framely <no-reply@staging.framely.app>" # CHANGE
operator_name         = "CHANGE"                                 # person or company that runs Framely
privacy_contact_email = "CHANGE@example.com"
alarm_email           = ""
# google_client_ids and sentry_dsn come from GitHub variables in the deploy workflow (TF_VAR_...).

api_count           = 1
api_cpu             = 1024
api_memory          = 2048
db_instance_class   = "db.t4g.micro"
db_multi_az         = false
nat_per_az          = false
deletion_protection = false
vpc_cidr            = "10.40.0.0/16"

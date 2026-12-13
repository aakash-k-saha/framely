# Production: two API tasks in two zones, a standby database, one NAT gateway per zone, deletion protection.
environment           = "prod"
route53_zone_id       = "CHANGE"
api_domain            = "api.framely.app"                # CHANGE
mail_domain           = "framely.app"                    # CHANGE
mail_from             = "Framely <no-reply@framely.app>" # CHANGE
operator_name         = "CHANGE"
privacy_contact_email = "CHANGE@example.com"
alarm_email           = "CHANGE@example.com"

api_count           = 2
api_cpu             = 1024
api_memory          = 2048
db_instance_class   = "db.t4g.small"
db_multi_az         = true
nat_per_az          = true
deletion_protection = true
vpc_cidr            = "10.41.0.0/16"

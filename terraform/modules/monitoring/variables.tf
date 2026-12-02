variable "project_name" { type = string }
variable "environment" { type = string }
variable "log_retention_days" {
  type    = number
  default = 30
}
variable "alarm_email" {
  description = "Optional email address for CloudWatch alarm notifications. Leave empty to disable SNS."
  type        = string
  default     = ""
}

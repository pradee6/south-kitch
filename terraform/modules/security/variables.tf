variable "project_name" { type = string }
variable "environment" { type = string }
variable "vpc_id" { type = string }
variable "allowed_ssh_cidr" {
  description = "Optional trusted IPv4 CIDR for SSH. Leave null when using SSM."
  type        = string
  default     = null
}

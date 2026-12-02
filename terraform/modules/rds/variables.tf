variable "project_name" { type = string }
variable "environment" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "rds_security_group_id" { type = string }
variable "database_name" {
  type    = string
  default = "southkitch"
}
variable "master_username" {
  type    = string
  default = "skadmin"
}
variable "master_password" {
  description = "Supply securely; do not commit this value."
  type        = string
  sensitive   = true
}
variable "instance_class" {
  type    = string
  default = "db.t3.micro"
}
variable "allocated_storage" {
  type    = number
  default = 20
}
variable "multi_az" {
  description = "Enable for higher availability; increases cost."
  type        = bool
  default     = false
}

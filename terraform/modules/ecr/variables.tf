variable "project_name" { type = string }
variable "environment" { type = string }
variable "repository_names" {
  description = "Container repository names to create."
  type        = list(string)
  default     = ["gateway", "auth", "menu", "order", "frontend"]
}

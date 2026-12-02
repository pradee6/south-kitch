variable "project_name" { type = string }
variable "environment" { type = string }
variable "cluster_role_arn" { type = string }
variable "node_role_arn" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "cluster_security_group_ids" { type = list(string) }

variable "kubernetes_version" {
  description = "EKS Kubernetes version supported in the selected AWS region."
  type        = string
  default     = "1.34"
}

variable "node_instance_types" {
  type    = list(string)
  default = ["t3.medium"]
}

variable "desired_size" {
  type    = number
  default = 2
}
variable "min_size" {
  type    = number
  default = 2
}
variable "max_size" {
  type    = number
  default = 3
}
variable "cluster_endpoint_public_access_cidrs" {
  description = "Public IP CIDR ranges allowed to access the EKS API endpoint."
  type        = list(string)
}
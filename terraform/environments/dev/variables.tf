variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "aws_profile" {
  type    = string
  default = "south-kitch"
}

variable "project_name" {
  type    = string
  default = "South-Kitch"
}

variable "environment" { type = string }

variable "vpc_cidr" { type = string }

variable "availability_zones" { type = list(string) }
variable "public_subnet_cidrs" { type = list(string) }
variable "private_subnet_cidrs" { type = list(string) }

variable "enable_nat_gateway" {
  type    = bool
  default = true
}

variable "single_nat_gateway" {
  type    = bool
  default = true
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

variable "rds_master_password" {
  type      = string
  sensitive = true
}

variable "rds_instance_class" {
  type    = string
  default = "db.t3.micro"
}

variable "rds_multi_az" {
  type    = bool
  default = false
}

variable "alarm_email" {
  type    = string
  default = ""
}
variable "cluster_endpoint_public_access_cidrs" {
  description = "Public IP CIDR ranges allowed to access the EKS API endpoint."
  type        = list(string)
}

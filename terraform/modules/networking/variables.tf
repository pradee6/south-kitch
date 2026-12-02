variable "project_name" { type = string }
variable "environment" { type = string }

variable "vpc_cidr" {
  description = "VPC IPv4 CIDR."
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "At least two Availability Zones in the selected region."
  type        = list(string)
  validation {
    condition     = length(var.availability_zones) >= 2
    error_message = "Provide at least two Availability Zones."
  }
}

variable "public_subnet_cidrs" {
  type = list(string)
  validation {
    condition     = length(var.public_subnet_cidrs) >= 2
    error_message = "Provide at least two public subnet CIDRs."
  }
}

variable "private_subnet_cidrs" {
  type = list(string)
  validation {
    condition     = length(var.private_subnet_cidrs) >= 2
    error_message = "Provide at least two private subnet CIDRs."
  }
}

variable "enable_nat_gateway" {
  description = "NAT Gateway incurs hourly and data processing charges."
  type        = bool
  default     = true
}

variable "single_nat_gateway" {
  description = "One NAT Gateway lowers cost but reduces AZ-level resilience."
  type        = bool
  default     = true
}

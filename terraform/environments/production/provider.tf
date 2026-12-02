terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
  # Local profile convenience. In Jenkins, use an IAM role and remove/override this setting.
  profile = var.aws_profile

  default_tags {
    tags = {
      Project     = "South-Kitch"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}

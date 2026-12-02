output "terraform_state_bucket_name" {
  description = "S3 bucket used for environment Terraform state."
  value       = aws_s3_bucket.terraform_state.bucket
}

output "terraform_state_bucket_arn" {
  description = "ARN of the Terraform state bucket."
  value       = aws_s3_bucket.terraform_state.arn
}

output "aws_region" {
  description = "AWS region used by bootstrap."
  value       = var.aws_region
}

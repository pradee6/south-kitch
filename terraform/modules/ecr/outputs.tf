output "repository_urls" {
  description = "Map of service names to ECR repository URLs."
  value       = { for name, repository in aws_ecr_repository.services : name => repository.repository_url }
}
output "repository_arns" {
  value = { for name, repository in aws_ecr_repository.services : name => repository.arn }
}

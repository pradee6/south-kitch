output "application_log_group_name" {
  value = aws_cloudwatch_log_group.application.name
}
output "alarm_topic_arn" {
  value = try(aws_sns_topic.alarms[0].arn, null)
}

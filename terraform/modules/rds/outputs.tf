output "database_endpoint" {
  value = aws_db_instance.main.address
}
output "database_port" {
  value = aws_db_instance.main.port
}
output "database_name" {
  value = aws_db_instance.main.db_name
}

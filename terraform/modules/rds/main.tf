resource "aws_db_subnet_group" "main" {
  name       = lower("${var.project_name}-${var.environment}-db-subnets")
  subnet_ids = var.private_subnet_ids

  tags = {
    Name = lower("${var.project_name}-${var.environment}-db-subnets")
  }
}

resource "aws_db_instance" "main" {
  identifier                 = lower("${var.project_name}-${var.environment}-mysql")
  engine                     = "mysql"
  engine_version             = "8.0"
  instance_class             = var.instance_class
  allocated_storage          = var.allocated_storage
  max_allocated_storage      = var.allocated_storage + 20
  storage_type               = "gp3"
  storage_encrypted          = true
  db_name                    = var.database_name
  username                   = var.master_username
  password                   = var.master_password
  port                       = 3306
  db_subnet_group_name       = aws_db_subnet_group.main.name
  vpc_security_group_ids     = [var.rds_security_group_id]
  publicly_accessible        = false
  multi_az                   = var.multi_az
  backup_retention_period    = 7
  auto_minor_version_upgrade = true
  deletion_protection        = var.environment == "production"
  skip_final_snapshot        = var.environment != "production"
  final_snapshot_identifier  = var.environment == "production" ? lower("${var.project_name}-${var.environment}-final-snapshot") : null

  tags = {
    Name        = "${var.project_name}-${var.environment}-mysql"
    Environment = var.environment
  }
}

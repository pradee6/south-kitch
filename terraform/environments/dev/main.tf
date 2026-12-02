locals {
  common_name = var.project_name
}

module "networking" {
  source               = "../../modules/networking"
  project_name         = local.common_name
  environment          = var.environment
  vpc_cidr             = var.vpc_cidr
  availability_zones   = var.availability_zones
  public_subnet_cidrs  = var.public_subnet_cidrs
  private_subnet_cidrs = var.private_subnet_cidrs
  enable_nat_gateway   = var.enable_nat_gateway
  single_nat_gateway   = var.single_nat_gateway
}

module "security" {
  source       = "../../modules/security"
  project_name = local.common_name
  environment  = var.environment
  vpc_id       = module.networking.vpc_id
}

module "iam" {
  source       = "../../modules/iam"
  project_name = local.common_name
  environment  = var.environment
}

module "ecr" {
  source       = "../../modules/ecr"
  project_name = local.common_name
  environment  = var.environment
}

module "eks" {
  source                               = "../../modules/eks"
  project_name                         = local.common_name
  environment                          = var.environment
  cluster_role_arn                     = module.iam.eks_cluster_role_arn
  node_role_arn                        = module.iam.eks_node_role_arn
  private_subnet_ids                   = module.networking.private_subnet_ids
  cluster_security_group_ids           = [module.security.eks_nodes_security_group_id]
  cluster_endpoint_public_access_cidrs = var.cluster_endpoint_public_access_cidrs
  node_instance_types                  = var.node_instance_types
  desired_size                         = var.desired_size
  min_size                             = var.min_size
  max_size                             = var.max_size
}

module "rds" {
  source                = "../../modules/rds"
  project_name          = local.common_name
  environment           = var.environment
  private_subnet_ids    = module.networking.private_subnet_ids
  rds_security_group_id = module.security.rds_security_group_id
  master_password       = var.rds_master_password
  instance_class        = var.rds_instance_class
  multi_az              = var.rds_multi_az
}

module "monitoring" {
  source       = "../../modules/monitoring"
  project_name = local.common_name
  environment  = var.environment
  alarm_email  = var.alarm_email
}

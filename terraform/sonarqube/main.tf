# ==========================================================
# SOUTH KITCH - SONARQUBE INFRASTRUCTURE
# Single-file Terraform configuration
# Environment: Dev
# Region: ap-south-1
# ==========================================================


# ----------------------------------------------------------
# 1. TERRAFORM BACKEND AND PROVIDER REQUIREMENTS
# ----------------------------------------------------------

terraform {

  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Separate S3 state for SonarQube.
  backend "s3" {
    bucket       = "south-kitch-terraform-state-001"
    key          = "south-kitch/sonarqube/terraform.tfstate"
    region       = "ap-south-1"
    profile      = "south-kitch"
    encrypt      = true
    use_lockfile = true
  }
}


# ----------------------------------------------------------
# 2. AWS PROVIDER
# ----------------------------------------------------------

provider "aws" {

  region  = "ap-south-1"
  profile = "south-kitch"

  default_tags {
    tags = {
      Project     = "South-Kitch"
      Environment = "dev"
      Component   = "sonarqube"
      ManagedBy   = "Terraform"
    }
  }
}


# ----------------------------------------------------------
# 3. READ EXISTING DEV TERRAFORM STATE
# ----------------------------------------------------------

data "terraform_remote_state" "dev" {

  backend = "s3"

  config = {
    bucket  = "south-kitch-terraform-state-001"
    key     = "south-kitch/dev/terraform.tfstate"
    region  = "ap-south-1"
    profile = "south-kitch"
  }
}


# ----------------------------------------------------------
# 4. READ EXISTING JENKINS EC2 INSTANCE
# ----------------------------------------------------------

data "aws_instance" "jenkins" {

  # Existing Jenkins Controller.
  # This reads the instance; it does not create another Jenkins.
  instance_id = "i-050b78f1e0f1c240c"
}


# ----------------------------------------------------------
# 5. FIND AMAZON LINUX 2023 AMI
# ----------------------------------------------------------

data "aws_ami" "amazon_linux" {

  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-kernel-*-x86_64"]
  }

  filter {
    name   = "root-device-type"
    values = ["ebs"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}


# ----------------------------------------------------------
# 6. SONARQUBE SECURITY GROUP
# ----------------------------------------------------------

resource "aws_security_group" "sonarqube" {

  name        = "south-kitch-dev-sonarqube-sg"
  description = "Allow SonarQube access from Jenkins only"

  # Reuse the existing Dev VPC.
  vpc_id = data.terraform_remote_state.dev.outputs.vpc_id

  # Allow Jenkins to communicate with SonarQube.
  ingress {

    description = "SonarQube access from Jenkins"

    from_port = 9000
    to_port   = 9000

    protocol = "tcp"

    # Existing Jenkins security group.
    security_groups = data.aws_instance.jenkins.vpc_security_group_ids
  }

  # Allow outbound traffic for updates and package downloads.
  egress {

    from_port = 0
    to_port   = 0

    protocol = "-1"

    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "south-kitch-dev-sonarqube-sg"
  }
}


# ----------------------------------------------------------
# 7. SONARQUBE IAM ROLE
# ----------------------------------------------------------

resource "aws_iam_role" "sonarqube" {

  name = "South-Kitch-dev-sonarqube-role"

  # Allow EC2 to assume this IAM role.
  assume_role_policy = jsonencode({

    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Service = "ec2.amazonaws.com"
      }

      Action = "sts:AssumeRole"
    }]
  })
}


# ----------------------------------------------------------
# 8. ATTACH SYSTEMS MANAGER POLICY
# ----------------------------------------------------------

resource "aws_iam_role_policy_attachment" "ssm" {

  role = aws_iam_role.sonarqube.name

  # Enables AWS Systems Manager core functionality.
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}


# ----------------------------------------------------------
# 9. SONARQUBE INSTANCE PROFILE
# ----------------------------------------------------------

resource "aws_iam_instance_profile" "sonarqube" {

  name = "South-Kitch-dev-sonarqube-profile"

  role = aws_iam_role.sonarqube.name
}


# ----------------------------------------------------------
# 10. SONARQUBE EC2 INSTANCE
# ----------------------------------------------------------

resource "aws_instance" "sonarqube" {

  # Amazon Linux 2023.
  ami = data.aws_ami.amazon_linux.id

  # Cost-conscious instance size: 2 vCPU, 4 GiB RAM.
  instance_type = "t3.medium"

  # First existing Dev public subnet.
  subnet_id = data.terraform_remote_state.dev.outputs.public_subnet_ids[0]

  # Public IP for outbound internet connectivity.
  # No public inbound access is allowed by the security group.
  associate_public_ip_address = true

  # Attach SonarQube security group.
  vpc_security_group_ids = [
    aws_security_group.sonarqube.id
  ]

  # Attach IAM profile for SSM administration.
  iam_instance_profile = aws_iam_instance_profile.sonarqube.name

  # Root EBS volume.
  root_block_device {

    volume_type = "gp3"
    volume_size = 30

    encrypted             = true
    delete_on_termination = true
  }

  # Disable detailed monitoring to avoid additional charges.
  monitoring = false

  tags = {
    Name = "South-Kitch-dev-SonarQube"
  }

  # Ensure SSM policy attachment exists first.
  depends_on = [
    aws_iam_role_policy_attachment.ssm
  ]
}


# ----------------------------------------------------------
# 11. TERRAFORM OUTPUTS
# ----------------------------------------------------------

output "sonarqube_instance_id" {

  description = "SonarQube EC2 instance ID"

  value = aws_instance.sonarqube.id
}


output "sonarqube_private_ip" {

  description = "SonarQube private IP address"

  value = aws_instance.sonarqube.private_ip
}


output "sonarqube_public_ip" {

  description = "SonarQube public IP address"

  value = aws_instance.sonarqube.public_ip
}


output "sonarqube_url_for_jenkins" {

  description = "Internal SonarQube URL for Jenkins"

  value = "http://${aws_instance.sonarqube.private_ip}:9000"
}


output "sonarqube_security_group_id" {

  description = "SonarQube security group ID"

  value = aws_security_group.sonarqube.id
}
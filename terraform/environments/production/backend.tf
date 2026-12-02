terraform {
  backend "s3" {
    bucket       = "south-kitch-terraform-state-001"
    key          = "south-kitch/production/terraform.tfstate"
    region       = "ap-south-1"
    profile      = "south-kitch"
    encrypt      = true
    use_lockfile = true
  }
}

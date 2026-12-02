terraform {
  backend "s3" {
    bucket       = "south-kitch-terraform-state-001"
    key          = "south-kitch/staging/terraform.tfstate"
    region       = "ap-south-1"
    profile      = "south-kitch"
    encrypt      = true
    use_lockfile = true
  }
}

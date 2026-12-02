# South Kitch Terraform Infrastructure

This package contains reusable Terraform modules and three independent environment roots.

## Before using

1. Review every `terraform.tfvars.example` file.
2. Copy the relevant example to `terraform.tfvars` in that environment.
3. Replace every `<REPLACE_THIS>` value. In particular, choose a globally unique S3 state bucket name.
4. Review costs before applying. EKS, NAT Gateway, RDS, load balancers, and CloudWatch logs can incur recurring charges.
5. Do not commit `terraform.tfvars`, state files, credentials, or secrets.

## Bootstrap

The bootstrap root uses local state initially and creates the S3 bucket for environment state.

Set `state_bucket_name` in `bootstrap/terraform.tfvars` (create this file from your own secure local values). The bucket name must be globally unique.

Run bootstrap from `infrastructure/terraform/bootstrap`:

```powershell
terraform init
terraform fmt -recursive
terraform validate
terraform plan
```

Only after reviewing the plan, apply it. Keep the bootstrap state file secure and backed up; do not delete it.

## Environments

Each environment has its own root and S3 state key. Before `terraform init`, replace the bucket placeholder in that environment's `backend.tf`.

The backend uses S3 native lockfiles (`use_lockfile = true`), supported by current Terraform versions. The state bucket must already exist.

For each environment:

```powershell
terraform init
terraform fmt -recursive
terraform validate
terraform plan
```

Apply only after reviewing the plan and expected monthly cost.

## Important architecture notes

- The VPC uses public and private subnets across the configured Availability Zones.
- The default example uses one NAT Gateway to reduce cost; this is not equivalent to AZ-independent NAT resilience.
- EKS control-plane and worker-node charges apply while running.
- RDS is configured as private and encrypted. Set a strong password through a secure input mechanism; do not commit it.
- The example is a baseline portfolio architecture, not a substitute for a formal production security review.
- The IAM module creates EKS cluster and node roles. Workload-specific IAM Roles for Service Accounts (IRSA) or EKS Pod Identity should be added for individual workloads.
- The monitoring module creates CloudWatch log groups and basic alarms. Metrics/alarms should be tuned after workload metrics exist.

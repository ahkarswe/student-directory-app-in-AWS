# Student Directory on AWS

A full-stack Student Directory sample with React, Express, MongoDB-compatible persistence, Docker, Helm, Terraform, Amazon EKS, Amazon ECR, Amazon DocumentDB, and GitHub Actions OIDC.

This is a forkable learning project. It contains generic configuration placeholders and no AWS credentials. Each user must create resources in their own AWS account and pay any charges not covered by eligible credits.

## Project guide

Read the complete, step-by-step article in [`docs/article.md`](docs/article.md). It walks through the architecture, account setup, Terraform, GitHub OIDC, ECR, EKS, DocumentDB, ALB, deployment, cost monitoring, and cleanup.

## Repository layout

```text
backend/                    Express API and Dockerfile
frontend/                   React app and Dockerfile
helm/student-directory/     Kubernetes Helm chart
infrastructure/             Terraform for VPC, EKS, DocumentDB, ECR, IAM, and budget alerts
.github/workflows/          GitHub Actions image build and optional Helm deployment
docs/article.md             Publication-ready project tutorial
```

## Run locally

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:8080`. Replace the example credentials and secrets before using this project beyond local testing. The `.env` file is ignored by Git.

## Deploy to your AWS account

1. Read [`docs/article.md`](docs/article.md), especially the cost and cleanup sections.
2. Check your AWS account's credit eligibility before creating resources. A credit is only applied to eligible services and accounts; AWS Budgets send alerts but do not stop spending.
3. Set up Terraform from `infrastructure/terraform.tfvars.example`. Provide your AWS account ID, local AWS profile, GitHub repository (`owner/name`), billing email, and trusted public IP CIDR.
4. Review `terraform plan` before applying. Keep Terraform state private and isolated per AWS account.
5. Add the required non-secret repository variables in GitHub Actions settings. Do not add long-lived AWS keys; GitHub Actions uses OIDC roles created by Terraform.
6. Create the Kubernetes namespace and runtime Secret, then enable the Helm deployment workflow only when the cluster is ready.

The workflow requires these GitHub **repository variables**:

| Variable | Example or purpose |
| --- | --- |
| `AWS_ACCOUNT_ID` | Your 12-digit AWS account ID |
| `AWS_REGION` | Region where Terraform created the resources |
| `AWS_ECR_PUSH_ROLE_ARN` | Terraform output `github_actions_ecr_push_role_arn` |
| `AWS_EKS_DEPLOY_ROLE_ARN` | Terraform output `github_actions_eks_deploy_role_arn` |
| `EKS_CLUSTER_NAME` | Terraform output `cluster_name` |
| `EKS_DEPLOY_ENABLED` | Set to `true` only to enable Helm deployment from GitHub Actions |

These are configuration values, not credentials. The IAM roles use GitHub's OIDC identity and are limited to the repository and `main` branch supplied to Terraform. Keep passwords and tokens in Kubernetes Secrets or an appropriate secret manager, never in repository variables or committed files.

## Choosing a deployment owner

The workflow can deploy the Helm release directly after publishing the images. Argo CD can also manage that release through GitOps. Use one deployment controller for a given release: when Argo CD owns the release, set `EKS_DEPLOY_ENABLED` to anything other than `true` so GitHub Actions does not also run `helm upgrade` against it.

## Security and cost notes

- The Terraform example restricts public EKS API access to specific CIDRs. Do not replace that allowlist with `0.0.0.0/0`.
- Never commit `.env`, `.env.k8s`, `terraform.tfvars`, Terraform state, or plan files containing sensitive values.
- The DocumentDB endpoint is private to the VPC. Configure TLS and the CA bundle for the backend.
- EKS, NAT Gateway, EC2, DocumentDB, ECR, public IPv4 addresses, and ALBs can incur charges while idle. Review current prices and your account's credits before deployment.
- The Terraform configuration disables DocumentDB deletion protection and skips the final snapshot for this learning environment. Destroying it permanently deletes database data.

## License

No license has been selected for this repository yet. A public GitHub repository can be viewed and forked, but reuse rights are not explicit until a license is added.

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
gitops/argocd/              Argo CD Application manifest
infrastructure/             Terraform for VPC, EKS, DocumentDB, ECR, IAM, and budget alerts
.github/workflows/          GitHub Actions image build and GitOps image-tag update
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
6. Update the Helm ECR repository URLs and Argo CD `repoURL` to point at your fork.
7. Create the Kubernetes namespace and runtime Secret, then install the AWS Load Balancer Controller and Argo CD.
8. Apply `gitops/argocd/student-directory.yaml`. Argo CD syncs the Helm chart and keeps it aligned with Git.

The workflow requires these GitHub **repository variables**:

| Variable | Example or purpose |
| --- | --- |
| `AWS_ACCOUNT_ID` | Your 12-digit AWS account ID |
| `AWS_REGION` | Region where Terraform created the resources |
| `AWS_ECR_PUSH_ROLE_ARN` | Terraform output `github_actions_ecr_push_role_arn` |

These are configuration values, not credentials. The IAM roles use GitHub's OIDC identity and are limited to the repository and `main` branch supplied to Terraform. Keep passwords and tokens in Kubernetes Secrets or an appropriate secret manager, never in repository variables or committed files.

On a push to `main`, GitHub Actions builds and pushes both images to ECR with the commit SHA as the image tag. After both builds succeed, the workflow commits that tag to `helm/student-directory/values.yaml`. It does not connect to the EKS API or deploy Kubernetes resources. Changes made only to the image tag do not trigger another image build.

Argo CD watches the repository's Helm chart and syncs it to EKS. It is the sole deployment controller for the Student Directory release. GitHub Actions has no EKS deploy role and needs no Kubernetes credentials.

Before the first image build, set `frontend.repository` and `backend.repository` in `helm/student-directory/values.yaml` to your account's ECR repository URLs. Set `repoURL` in `gitops/argocd/student-directory.yaml` to your fork. Set Terraform's `github_repository` input to the same fork in `owner/name` format; this scopes the GitHub OIDC trust policy to your repository's `main` branch.

## Security and cost notes

- The Terraform example restricts public EKS API access to specific CIDRs. Do not replace that allowlist with `0.0.0.0/0`.
- Never commit `.env`, `.env.k8s`, `terraform.tfvars`, Terraform state, or plan files containing sensitive values.
- Argo CD is installed in-cluster. Its UI is not exposed publicly by this project; use `kubectl port-forward` for local access unless you separately configure a protected endpoint.
- The DocumentDB endpoint is private to the VPC. Configure TLS and the CA bundle for the backend.
- EKS, NAT Gateway, EC2, DocumentDB, ECR, public IPv4 addresses, and ALBs can incur charges while idle. Review current prices and your account's credits before deployment.
- The Terraform configuration disables DocumentDB deletion protection and skips the final snapshot for this learning environment. Destroying it permanently deletes database data.

## License

No license has been selected for this repository yet. A public GitHub repository can be viewed and forked, but reuse rights are not explicit until a license is added.

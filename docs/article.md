# Building a Student Directory Platform on AWS with Terraform, EKS, ECR, DocumentDB, and GitHub Actions

*A practical project guide to provisioning a container platform, publishing images with GitHub Actions OIDC, and deploying a web application to Amazon EKS.*

> **Before you begin:** This is an independent project article, not an AWS service guarantee or a fixed-cost recipe. AWS pricing, available Kubernetes versions, and credit eligibility vary by Region, account, and date. Review the Terraform plan and your account's billing and credits before applying it. The examples are a learning blueprint; adapt security, availability, backups, and observability before production use.

## The project

This project takes a containerized Student Directory application from source code to a public web endpoint. Terraform provisions the AWS foundation, GitHub Actions builds and publishes frontend and backend images to Amazon ECR, and Amazon EKS runs the application. Amazon DocumentDB provides the managed MongoDB-compatible database. An internet-facing Application Load Balancer (ALB) routes browser traffic to the application.

The examples use placeholders. Replace `YOUR_AWS_ACCOUNT_ID` with the 12-digit ID of the AWS account where you intend to create this environment. Replace other `YOUR_...` values with your own profile, CIDR, and email. Do not publish access keys, database passwords, Terraform state, or real secrets.

## Architecture at a glance

```text
Developer
   │ push code to main
   ▼
GitHub repository ──► GitHub Actions (OIDC) ──► Amazon ECR
      ▲                       │                     │
      │                       │ commits image tag  │ EKS pulls images
      └───────────────────────┘                     ▼
          Argo CD watches Git ◄────────────── Amazon EKS
                 │                                  │
                 └──── syncs Helm chart ───────────► Student Directory pods
                                                    │
                                Public ALB ◄── Ingress
                                                    │ TLS database connection
                                                    ▼
                                              Amazon DocumentDB
```

Terraform in this repository's `infrastructure/` directory creates the VPC, subnets, NAT Gateway, EKS cluster and worker nodes, DocumentDB cluster, ECR repositories, IAM/OIDC roles, and a monthly AWS Budget. Kubernetes components are a separate layer: the AWS Load Balancer Controller, Argo CD, application namespace and secret, and Ingress are installed or created after the cluster exists.

## Why isolate the AWS account and Terraform state?

AWS resource names can be reused in separate accounts, but Terraform state must remain separate. Use a dedicated checkout and local state file for each account/environment. This prevents a plan for one environment from accidentally trying to modify or destroy another.

Use a separate named AWS CLI profile and Terraform checkout for each account/environment. This repository makes the profile and account ID required Terraform inputs. In both AWS provider blocks in `infrastructure/versions.tf`, the provider uses:

```hcl
profile             = "YOUR_AWS_PROFILE"
allowed_account_ids = [var.aws_account_id]
```

Set `aws_profile` and `aws_account_id` in `infrastructure/terraform.tfvars`. The `allowed_account_ids` guard makes Terraform fail if the credentials point to the wrong account. Keep it enabled and keep each environment's local state separate.

## 1. Check the target account and credits

Before creating anything, sign in to the intended AWS account and confirm its account ID in the console. Check **Billing and Cost Management → Credits** for the balance, expiration date, and eligible services. Credits are applied only to eligible usage and may be associated with a specific account. Do not assume a credit shown in one account covers another account's resources. See [AWS documentation on applying credits](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/useconsolidatedbilling-credits.html).

This blueprint can incur charges for EKS control plane, EC2 worker nodes, NAT Gateway, EBS, DocumentDB compute/storage/backups, ECR storage and transfer, public IPv4 addresses, and ALBs. A budget sends notifications; it does not stop services, cap spend, or guarantee that charges fit within a credit balance.

## 2. Sign in from WSL with a named profile

Using a named profile avoids changing the default AWS account. The current AWS CLI browser sign-in command requires AWS CLI version 2.32.0 or later:

```bash
aws login --profile YOUR_AWS_PROFILE
aws sts get-caller-identity --profile YOUR_AWS_PROFILE
```

Confirm that the returned `Account` is exactly `YOUR_AWS_ACCOUNT_ID` before continuing. If your organization uses IAM Identity Center, use its configured `aws sso login --profile YOUR_AWS_PROFILE` flow. See [AWS CLI sign-in documentation](https://docs.aws.amazon.com/signin/latest/userguide/command-line-sign-in.html).

## 3. Get the project and configure Terraform

Fork or clone this repository, then work from its infrastructure directory:

```bash
git clone https://github.com/ahkarswe/student-directory-app-in-AWS.git
cd student-directory-app-in-AWS/infrastructure
```

This project uses local Terraform state. Keep this checkout and its `terraform.tfstate` separate for each AWS account. Do not copy another account's state into this directory. State may contain sensitive values; keep it private, back it up securely, and never commit it.

Copy the example and replace every placeholder:

```bash
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars` with your account-specific values:

```hcl
aws_account_id = "YOUR_AWS_ACCOUNT_ID"
aws_profile    = "YOUR_AWS_PROFILE"
github_repository = "YOUR_GITHUB_OWNER/YOUR_GITHUB_REPOSITORY"
aws_region     = "ap-southeast-1"

# Replace with the public IPv4 address used to administer the EKS API.
cluster_endpoint_public_access_cidrs = ["YOUR_PUBLIC_IP/32"]

# Alert threshold only; it does not cap or stop charges.
monthly_budget_usd = 100
budget_alert_email = "YOUR_BILLING_EMAIL"
```

The sample `$100` threshold is only an example. Set a level that makes sense for the account. Do not allow Kubernetes API access from `0.0.0.0/0`.

## 4. Review the Terraform plan, then provision

Initialize and validate the isolated checkout, then save and inspect a plan:

```bash
terraform init
terraform validate
terraform plan -out=tfplan
terraform show tfplan
```

Check the account, Region, public API CIDR, budget value, and all planned resources. Make sure the plan does not contain destroys or unexpected changes. Verify that the configured EKS Kubernetes version is currently available in the selected Region and is compatible with the controller version you intend to use. EKS versions and support windows change; see [EKS Kubernetes version lifecycle](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html).

Apply only after reviewing the plan:

```bash
terraform apply tfplan
```

The current blueprint provisions a two-AZ VPC, a shared NAT Gateway, an EKS cluster with two `t3.medium` nodes by default, DocumentDB Serverless, two private ECR repositories, GitHub OIDC roles, and an account-wide budget. Check the Terraform outputs for the cluster name, VPC ID, ECR URLs, IAM role ARNs, DocumentDB endpoint, and Secrets Manager ARN. Treat state and outputs as sensitive.

## 5. Check EKS before deploying the application

Configure `kubectl` for the new account and cluster:

```bash
aws eks update-kubeconfig \
  --name student-directory-eks \
  --region ap-southeast-1 \
  --profile YOUR_AWS_PROFILE

kubectl get nodes
kubectl get pods -A
```

Wait until the nodes are `Ready` and the VPC CNI, CoreDNS, and kube-proxy pods are healthy. The Terraform blueprint includes the managed VPC CNI add-on because worker networking must be ready before application pods can start.

## 6. Install the AWS Load Balancer Controller

Terraform creates the controller's IAM policy and IRSA role, but does not install the Kubernetes controller Deployment. Follow the current [AWS Load Balancer Controller EKS installation guide](https://docs.aws.amazon.com/eks/latest/userguide/aws-load-balancer-controller.html) and choose a chart version compatible with the cluster.

Use the Terraform output `aws_load_balancer_controller_role_arn` on the `kube-system/aws-load-balancer-controller` service account. Provide the cluster name, Region, and Terraform output `vpc_id` to the Helm chart. Pin a compatible chart version so the setup can be repeated consistently. Wait for the controller Deployment to become available before applying any Ingress resources.

The application chart's Ingress requests an internet-facing ALB with HTTP on port 80. The current setup does not include a domain name, ACM certificate, or HTTPS listener. Add those separately before directing regular users to the service over HTTPS.

## 7. Configure GitHub Actions for continuous integration

The Terraform input `github_repository` sets the GitHub OIDC trust subject. Set it to your fork in `owner/name` format, for example `YOUR_GITHUB_OWNER/YOUR_GITHUB_REPOSITORY`. Terraform creates one GitHub role, `StudentDirectoryGitHubECRPush`, scoped to that repository's `main` branch. GitHub Actions uses this role to publish images; it does not receive Kubernetes credentials or connect to the EKS API.

In the fork's **Settings → Secrets and variables → Actions → Variables**, add:

| Variable | Value |
| --- | --- |
| `AWS_ACCOUNT_ID` | Your 12-digit account ID |
| `AWS_REGION` | Region used for Terraform, such as `ap-southeast-1` |
| `AWS_ECR_PUSH_ROLE_ARN` | Terraform output `github_actions_ecr_push_role_arn` |

Enable Actions for the fork. Before the first build, update `frontend.repository` and `backend.repository` in `helm/student-directory/values.yaml` to your account's ECR repository URLs. Also change `repoURL` in `gitops/argocd/student-directory.yaml` to the public URL of your fork.

On a push to `main`, the workflow builds and pushes the frontend and backend images with the commit SHA as their tag. When both builds pass, a separate job updates `image.tag` in `helm/student-directory/values.yaml` and commits that change to `main`. The workflow ignores pushes that change only this values file, preventing a CI loop. This Git commit is the handoff from CI to CD: GitHub Actions publishes the artifact and Argo CD deploys the version declared in Git.

For the first deployment, use **Actions → Publish Docker images to Amazon ECR → Run workflow** on `main`, or push an application change to `main`. Wait for both image builds and the follow-up `chore(gitops): deploy image ...` commit to succeed before registering the Argo CD Application.

## 8. Add the application namespace and secret

Before Argo CD first syncs the Helm chart, create the `student-directory` namespace and the `student-directory-runtime` Secret. The Secret must contain `MONGO_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `JWT_SECRET`. Use the DocumentDB endpoint and managed credentials for this account. Keep the MongoDB connection TLS settings and CA bundle path consistent with the backend image.

```bash
kubectl create namespace student-directory
kubectl create secret generic student-directory-runtime \
  --namespace student-directory \
  --from-literal=MONGO_URI="$MONGO_URI" \
  --from-literal=ADMIN_USERNAME="$ADMIN_USERNAME" \
  --from-literal=ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  --from-literal=JWT_SECRET="$JWT_SECRET"
```

Populate those shell variables from a secure source. Never put real values in the article, source control, or an unprotected terminal history. DocumentDB is private to the VPC; application pods can reach it, but a normal home WSL connection cannot directly reach the private database endpoint.

## 9. Install Argo CD and register the application

Install Argo CD in the cluster. Select a current Argo CD release and pin its version rather than using a moving branch for repeatable environments:

```bash
kubectl create namespace argocd
ARGOCD_VERSION="vX.Y.Z" # replace with a current release
kubectl apply --namespace argocd --server-side --force-conflicts \
  --filename "https://raw.githubusercontent.com/argoproj/argo-cd/${ARGOCD_VERSION}/manifests/install.yaml"
kubectl wait --namespace argocd --for=condition=Available deployment --all --timeout=10m
```

The default Argo CD installation is not publicly exposed. Use port forwarding to reach its UI from your workstation:

```bash
kubectl port-forward --namespace argocd service/argocd-server 8080:443
```

In a second terminal, retrieve the initial admin password and open `https://localhost:8080`:

```bash
kubectl get secret argocd-initial-admin-secret \
  --namespace argocd \
  --output jsonpath='{.data.password}' | base64 --decode
```

The server uses a self-signed certificate by default, so the browser may show a certificate warning for this local port-forward. Sign in as `admin`, change the initial password, and remove the initial password Secret after confirming the new login.

Confirm that `gitops/argocd/student-directory.yaml` points to your fork, then create the Argo CD Application:

```bash
kubectl apply --filename gitops/argocd/student-directory.yaml
kubectl get applications.argoproj.io --namespace argocd
```

This Application tracks `main`, renders the Helm chart from `helm/student-directory`, and enables automated sync, pruning, and self-healing. Argo CD now owns the application release; GitHub Actions only builds images and commits the desired image tag.

## 10. Verify the GitOps deployment

After the image-tag commit reaches `main`, Argo CD should report the application as `Synced` and `Healthy`. Check its resources and the public Ingress:

```bash
kubectl get pods,services,ingress --namespace student-directory
kubectl rollout status deployment/student-directory-frontend --namespace student-directory
kubectl rollout status deployment/student-directory-backend --namespace student-directory
```

Open the ALB DNS name shown in the Ingress `ADDRESS` field using HTTP. Do not run `helm upgrade` from GitHub Actions for this release; Argo CD is the CD controller.

## 11. Cost and cleanup

Review Billing, Credits, and Cost Explorer while the environment is running. The Budget alerts do not stop charges. EKS control-plane fees, NAT Gateway, EC2 nodes, DocumentDB, public IPv4 addresses, and ALBs can continue to incur cost even when the application receives no traffic. Review current pricing for the selected Region before leaving resources running.

When finished, first disable automatic deployment. Remove Kubernetes Ingress and application resources so ALBs and other Kubernetes-created resources can be cleaned up. Then, from this account's isolated Terraform checkout, verify the account and inspect the destroy plan:

```bash
aws sts get-caller-identity --profile YOUR_AWS_PROFILE
terraform plan -destroy -out=destroy.tfplan
terraform show destroy.tfplan
terraform apply destroy.tfplan
```

The current DocumentDB configuration disables deletion protection and skips the final snapshot. Destroying it permanently deletes its data. Take and verify a snapshot first if the data must be kept. Finally, check AWS for resources created outside Terraform, such as leftover load balancers, volumes, snapshots, or ECR images.

## Project references

- [Forkable Student Directory application and infrastructure project](https://github.com/ahkarswe/student-directory-app-in-AWS)
- [AWS CLI sign-in](https://docs.aws.amazon.com/signin/latest/userguide/command-line-sign-in.html)
- [AWS credits](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/useconsolidatedbilling-credits.html)
- [Amazon EKS](https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html)
- [AWS Load Balancer Controller](https://docs.aws.amazon.com/eks/latest/userguide/aws-load-balancer-controller.html)

*This article documents a hands-on learning project. Review the current AWS documentation, service quotas, security guidance, and pricing before adapting it to production workloads.*

# Terraform infrastructure

Terraform provisions the AWS resources used by the Student Directory sample in the AWS account selected through `terraform.tfvars`.

It creates a two-AZ VPC, public/private subnets, one shared NAT Gateway, an Amazon EKS cluster and managed node group, an Amazon DocumentDB Serverless cluster, two private ECR repositories, a GitHub Actions OIDC role for image publishing, an IAM role/policy for the AWS Load Balancer Controller, and account-wide AWS Budget notifications.

Terraform provisions the load balancer controller's IAM permissions but does not install its Kubernetes Deployment. Install the controller after the cluster is ready by following the [AWS EKS load balancer controller guide](https://docs.aws.amazon.com/eks/latest/userguide/aws-load-balancer-controller.html). The application chart creates an internet-facing HTTP ALB Ingress; HTTPS and a custom domain require additional configuration.

## Prerequisites

- Terraform `>= 1.5.7, < 2.0.0`.
- AWS CLI credentials for the target account, using the named profile in your `terraform.tfvars`.
- Permissions to create the resources in `main.tf`, including EKS, EC2/VPC, IAM, ECR, DocumentDB, Secrets Manager, and AWS Budgets.
- A GitHub repository where the application workflow will run, in `owner/name` format.
- A specific public IPv4 CIDR for Kubernetes API access. Do not allow `0.0.0.0/0`.
- A verified budget email address and an alert amount appropriate to your account.

## Configure and review

Copy the example variables file and edit every placeholder:

```bash
cp terraform.tfvars.example terraform.tfvars
```

Verify that the AWS CLI profile returns the expected account before running Terraform:

```bash
aws sts get-caller-identity --profile YOUR_AWS_PROFILE
```

Initialize and review the plan:

```bash
terraform init
terraform validate
terraform plan -out=tfplan
terraform show tfplan
```

The provider has an `allowed_account_ids` guard tied to `aws_account_id`. Stop if the account is wrong, the plan contains unexpected changes, or the cost is unacceptable. Apply only a reviewed plan:

```bash
terraform apply tfplan
```

Use a separate checkout and Terraform state for every AWS account/environment. Do not commit `terraform.tfvars`, state files, or plan files. The root `.gitignore` excludes them.

## After apply

Terraform outputs include the cluster name, ECR repository URLs, the GitHub ECR publishing role ARN, DocumentDB endpoint and Secrets Manager ARN, VPC ID, and AWS Load Balancer Controller role ARN. Configure the GitHub repository variables documented in the root README. Create the Kubernetes namespace and application runtime Secret before applying the Argo CD Application.

The DocumentDB password is managed by AWS in Secrets Manager. Do not store it in Terraform variables, GitHub variables, Helm values, or this repository. DocumentDB is private; application pods reach it through the VPC.

## Cost and removal

EKS, EC2, NAT Gateway, DocumentDB, ECR storage, public IPv4 addresses, ALBs, and data transfer may incur charges. The monthly AWS Budget only sends alerts; it does not stop or delete resources. Check the target account's credit eligibility and current prices before applying.

Before destroying the environment, remove the Argo CD Application and Kubernetes Ingresses so app resources and ALBs are cleaned up. Review a `terraform plan -destroy` carefully. DocumentDB deletion protection is disabled and `skip_final_snapshot = true`; destroy permanently deletes its data. Check for leftover resources Terraform does not manage.

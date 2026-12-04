# Deploy Student Directory with Helm

This chart deploys the React frontend, Express backend, an internal Nginx gateway, and an internet-facing ALB Ingress.

## Prerequisites

- A ready Amazon EKS cluster in your AWS account.
- `kubectl` configured for that cluster and Helm 3 installed.
- The AWS Load Balancer Controller installed and healthy.
- ECR images built in the same AWS account as the EKS cluster, or an explicitly configured cross-account image pull policy.
- Namespace `student-directory` and Kubernetes Secret `student-directory-runtime` created.
- Secret keys: `MONGO_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `JWT_SECRET`.

The example ECR repositories use `YOUR_AWS_ACCOUNT_ID`; replace it or pass the repository names with `--set-string`. Do not store credentials in `values.yaml`.

## Configure the cluster and secret

```bash
aws eks update-kubeconfig \
  --name YOUR_EKS_CLUSTER_NAME \
  --region YOUR_AWS_REGION \
  --profile YOUR_AWS_PROFILE

kubectl get nodes -o wide
helm version --short
```

Create the application namespace and runtime secret from a protected `.env.k8s` file. Copy `.env.k8s.example`, replace every value, and do not commit `.env.k8s`.

```bash
cp .env.k8s.example .env.k8s
chmod 600 .env.k8s
kubectl create namespace student-directory --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic student-directory-runtime \
  --namespace student-directory \
  --from-env-file=.env.k8s \
  --dry-run=client -o yaml | kubectl apply -f -
```

Use a TLS-enabled DocumentDB connection URI and the CA bundle path available in the backend image. DocumentDB is private to the VPC; the application pods need to connect from within the cluster network.

## Render and install

Review the rendered manifests first:

```bash
helm template student-directory ./helm/student-directory \
  --namespace student-directory \
  --set-string frontend.repository=YOUR_AWS_ACCOUNT_ID.dkr.ecr.YOUR_AWS_REGION.amazonaws.com/student-directory-frontend \
  --set-string backend.repository=YOUR_AWS_ACCOUNT_ID.dkr.ecr.YOUR_AWS_REGION.amazonaws.com/student-directory-backend
```

Install or update the release, replacing `FULL_COMMIT_SHA` with an image tag that exists in both ECR repositories:

```bash
helm upgrade --install student-directory ./helm/student-directory \
  --namespace student-directory \
  --set-string frontend.repository=YOUR_AWS_ACCOUNT_ID.dkr.ecr.YOUR_AWS_REGION.amazonaws.com/student-directory-frontend \
  --set-string backend.repository=YOUR_AWS_ACCOUNT_ID.dkr.ecr.YOUR_AWS_REGION.amazonaws.com/student-directory-backend \
  --set-string image.tag=FULL_COMMIT_SHA \
  --wait --timeout 10m
```

## GitHub Actions deployment

The root workflow builds and pushes both images on pushes to `main`. Configure the repository variables documented in the root README. After the cluster, controller, namespace, and Secret are ready, set `EKS_DEPLOY_ENABLED` to `true` to enable direct Helm deployment from the workflow.

The job temporarily adds the GitHub runner's current IPv4 `/32` to the EKS public API allowlist, deploys the chart, then removes the temporary CIDR. If a job is forcibly terminated, inspect the cluster's `publicAccessCidrs` and remove a stale runner CIDR. The API is never opened to all addresses by this workflow.

If Argo CD owns the Helm release, disable this workflow's EKS deployment job so two controllers do not manage the same release.

## Verify and clean up

```bash
kubectl get pods,services,ingress --namespace student-directory
kubectl rollout status deployment/student-directory-frontend --namespace student-directory
kubectl rollout status deployment/student-directory-backend --namespace student-directory
```

The ALB serves HTTP using its AWS DNS name by default. A domain and ACM certificate require additional configuration. ALBs incur charges while they exist.

To remove the Helm release and its Ingress:

```bash
helm uninstall student-directory --namespace student-directory
```

Check the AWS console to confirm the ALB and other Kubernetes-created resources were removed.

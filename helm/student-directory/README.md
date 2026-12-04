# Student Directory Helm chart

This chart deploys the React frontend, Express backend, an internal Nginx gateway, and an internet-facing ALB Ingress. In this repository's GitOps setup, Argo CD owns the release and synchronizes this chart from Git. GitHub Actions does not run `helm upgrade` or connect to the EKS API.

## Prerequisites

- A ready Amazon EKS cluster in your AWS account.
- The AWS Load Balancer Controller installed and healthy.
- ECR images built in the same AWS account as EKS, or an explicitly configured cross-account image-pull policy.
- Argo CD installed in the cluster.
- Namespace `student-directory` and Kubernetes Secret `student-directory-runtime` created before the Argo CD Application is first synced.
- Secret keys `MONGO_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `JWT_SECRET` configured.

## Configure this chart for your fork

Replace `YOUR_AWS_ACCOUNT_ID` in both repository values in `values.yaml` with your account's ECR registry. Update the Argo CD Application at `gitops/argocd/student-directory.yaml` to use your fork's `owner/name` GitHub URL.

The image `tag` is updated by the GitHub Actions workflow after it builds and pushes both images. The workflow uses immutable commit-SHA tags and commits the selected tag to this file. Argo CD observes that Git change and syncs the release.

## Create the runtime Secret

Create a protected `.env.k8s` file from the repository's `.env.k8s.example`, replace every placeholder, and do not commit it. Use a TLS-enabled DocumentDB connection URI and the CA bundle path available in the backend image.

```bash
kubectl create namespace student-directory --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic student-directory-runtime \
  --namespace student-directory \
  --from-env-file=.env.k8s \
  --dry-run=client -o yaml | kubectl apply -f -
```

DocumentDB is private to the VPC; application pods connect from inside the cluster network.

## Apply the Argo CD Application

After CI has produced the first image tag and the runtime Secret exists, apply the Application manifest from the repository root:

```bash
kubectl apply --filename gitops/argocd/student-directory.yaml
kubectl get applications.argoproj.io --namespace argocd
```

Argo CD tracks `main` and automatically syncs changes from this chart. The Application enables pruning and self-healing. Do not manage the same Helm release with a separate `helm upgrade` job or a second Argo CD Application.

## Verify and access

```bash
kubectl get pods,services,ingress --namespace student-directory
kubectl rollout status deployment/student-directory-frontend --namespace student-directory
kubectl rollout status deployment/student-directory-backend --namespace student-directory
```

The ALB serves HTTP by default using its AWS DNS name. A domain and ACM certificate require additional configuration. ALBs incur charges while they exist.

To remove the application, delete its Argo CD Application. With automated pruning enabled, Argo CD deletes the resources managed by that Application, including its Ingress. Check AWS to confirm the ALB was removed.

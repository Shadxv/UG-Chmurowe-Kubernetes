#!/bin/bash
set -e

echo "=== Social App - Local Setup ==="

# Check requirements
command -v docker >/dev/null 2>&1 || { echo "Docker is required but not installed."; exit 1; }
command -v k3d >/dev/null 2>&1 || { echo "k3d is required but not installed."; exit 1; }
command -v kubectl >/dev/null 2>&1 || { echo "kubectl is required but not installed."; exit 1; }

# Check if secret.yaml exists
if [ ! -f k8s/secret.yaml ]; then
    echo ""
    echo "ERROR: k8s/secret.yaml not found!"
    echo "Please create it first:"
    echo "  cp k8s/secret.yaml.example k8s/secret.yaml"
    echo "  # Edit k8s/secret.yaml with your Google OAuth credentials"
    exit 1
fi

# Create cluster
echo ""
echo ">>> Creating k3d cluster..."
k3d cluster create social-app --port "8080:80@loadbalancer" 2>/dev/null || echo "Cluster already exists"

# Build images
echo ""
echo ">>> Building Docker images..."
docker build -t social-app/backend:local ./backend
docker build -t social-app/frontend:local ./frontend

# Import images to k3d
echo ""
echo ">>> Importing images to k3d..."
k3d image import social-app/backend:local social-app/frontend:local -c social-app

# Update manifests to use local images
echo ""
echo ">>> Updating manifests for local images..."
sed -i.bak 's|ghcr.io/REPO_OWNER/REPO_NAME/backend:IMAGE_TAG|social-app/backend:local|g' k8s/backend.yaml k8s/init-job.yaml
sed -i.bak 's|ghcr.io/REPO_OWNER/REPO_NAME/frontend:IMAGE_TAG|social-app/frontend:local|g' k8s/frontend.yaml
rm -f k8s/*.bak

# Apply manifests
echo ""
echo ">>> Applying Kubernetes manifests..."
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml

echo ""
echo ">>> Waiting for database..."
kubectl wait --for=condition=ready pod -l app=postgres -n social-app --timeout=120s
kubectl wait --for=condition=ready pod -l app=redis -n social-app --timeout=60s

echo ""
echo ">>> Applying remaining manifests..."
kubectl apply -f k8s/init-job.yaml
kubectl apply -f k8s/backend.yaml
kubectl apply -f k8s/frontend.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/network-policy.yaml
kubectl apply -f k8s/pdb.yaml

echo ""
echo ">>> Waiting for deployments..."
kubectl rollout status deployment/backend -n social-app --timeout=120s
kubectl rollout status deployment/frontend -n social-app --timeout=120s

echo ""
echo "=== Setup complete! ==="
echo ""
echo "Application is available at: http://localhost:8080"
echo ""
echo "Useful commands:"
echo "  kubectl get all -n social-app     # Check status"
echo "  kubectl logs -l app=backend -n social-app  # Backend logs"
echo "  k3d cluster delete social-app     # Cleanup"

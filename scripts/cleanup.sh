#!/bin/bash

echo "=== Social App - Cleanup ==="

if [ "$1" == "-all" ] || [ "$1" == "--all" ]; then
    echo ">>> Removing ALL resources including namespace..."
    kubectl delete namespace social-app --ignore-not-found
    echo ">>> Removing local secret file..."
    rm -f k8s/secret.yaml
    echo "=== Full cleanup complete ==="
else
    echo ">>> Removing deployments and services..."
    kubectl delete -f k8s/pdb.yaml --ignore-not-found
    kubectl delete -f k8s/network-policy.yaml --ignore-not-found
    kubectl delete -f k8s/ingress.yaml --ignore-not-found
    kubectl delete -f k8s/frontend.yaml --ignore-not-found
    kubectl delete -f k8s/backend.yaml --ignore-not-found
    kubectl delete -f k8s/redis.yaml --ignore-not-found
    kubectl delete -f k8s/postgres.yaml --ignore-not-found
    kubectl delete -f k8s/configmap.yaml --ignore-not-found
    echo ""
    echo "=== Cleanup complete ==="
    echo "Kept: namespace, secret"
    echo "Use '$0 -all' to remove everything"
fi

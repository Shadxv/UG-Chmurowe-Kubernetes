#!/bin/bash

echo "=== Social App - Cleanup ==="

if [ "$1" == "-all" ] || [ "$1" == "--all" ]; then
    echo ">>> Removing ALL resources including namespace..."
    kubectl delete namespace social-app --ignore-not-found
    echo "=== Full cleanup complete ==="
else
    echo ">>> Removing deployments and services..."
    kubectl delete -f k8s/base/pdb.yaml --ignore-not-found
    kubectl delete -f k8s/base/network-policy.yaml --ignore-not-found
    kubectl delete -f k8s/base/ingress.yaml --ignore-not-found
    kubectl delete -f k8s/base/frontend.yaml --ignore-not-found
    kubectl delete -f k8s/base/backend.yaml --ignore-not-found
    kubectl delete -f k8s/base/redis.yaml --ignore-not-found
    kubectl delete -f k8s/base/postgres.yaml --ignore-not-found
    kubectl delete -f k8s/base/configmap.yaml --ignore-not-found
    echo ""
    echo "=== Cleanup complete ==="
    echo "Kept: namespace, secret"
    echo "Use '$0 -all' to remove everything"
fi

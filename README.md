# 🍽️ South Kitch – Online Food Ordering & Restaurant Management Platform

South Kitch is a full-stack online food ordering and restaurant management application designed to connect customers, restaurants, and delivery riders through a single platform.

The application provides secure authentication, restaurant menu management, online ordering, payment integration, and order management.

The project is developed using a microservices-based architecture and modern cloud-native technologies, with an emphasis on scalability, security, automation, and reliability.

---

## 🚀 Project Overview

South Kitch provides a digital platform where:

- **Customers** can register, log in, browse restaurant menus, and place food orders.
- **Restaurants** can manage their menus and handle incoming orders.
- **Riders** can participate in the order delivery process.
- **Administrators** can manage application-level administrative operations.

The application integrates modern DevOps and DevSecOps practices to automate infrastructure provisioning, application deployment, security scanning, and monitoring.

---

## 🎬 Demo Video

[▶️ Watch the demo video (8 min 22 s)](screenshots/South-Kitch-Portal-Guide-1080p-under-25MB.mp4)

*Click the link to open or download the video.*

---

## ✨ Application Features

### 1. User Authentication and Authorization
- User registration and login.
- Google Sign-In integration.
- JWT-based authentication.
- Two-Factor Authentication (TOTP).
- Phone and email verification.
- Role-based access for customers, restaurants, and riders.
- Secure password handling.

### 2. Restaurant and Menu Management
- Restaurant menu management.
- Food item management.
- Menu image uploads using Amazon S3.
- Presigned URLs for secure image uploads.

### 3. Food Ordering
- Browse available food items.
- Add items to orders.
- Place food orders.
- Order processing and management.
- Separate order service.

### 4. Payment Integration
- Razorpay payment gateway integration.
- Payment processing through the order service.

### 5. Security
- JWT-based authentication.
- TOTP-based two-factor authentication.
- AES-based data encryption.
- API rate limiting.
- Secure environment configuration.
- AWS Secrets Manager integration.

---

## 📸 Screenshots

<!-- Add application screenshots here, for example:
![Login page](screenshots/app/login.png)
![Restaurant menu](screenshots/app/menu.png)
![Order placement](screenshots/app/order.png)
-->

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript, Nginx |
| Backend Runtime | Node.js |
| Backend Framework | Express.js |
| Authentication | JWT, Google Sign-In, TOTP |
| Encryption | AES |
| Payment Gateway | Razorpay |
| Database | MySQL |
| Object Storage | Amazon S3 |
| Containerization | Docker |
| Container Orchestration | Kubernetes (Amazon EKS) |
| Infrastructure as Code | Terraform |
| CI/CD | Jenkins |
| Container Registry | Amazon ECR |
| Package Management | Helm |
| GitOps | Argo CD |
| Security Scanning | Trivy, Gitleaks, npm audit |
| Code Quality | SonarQube |
| Secrets Management | AWS Secrets Manager |
| Monitoring | Prometheus, Grafana |
| Cloud Platform | Amazon Web Services (AWS) |
| Version Control | Git and GitHub |

---

## 🏗️ Application Architecture

South Kitch follows a microservices-based architecture.

The application separates major business functionalities into independent services.

### Backend Services

| Service | Responsibility |
|---|---|
| Frontend | Serves the user interface through Nginx. |
| Gateway | Central entry point for API requests, JWT authentication, rate limiting, and request routing. |
| Auth Service | Handles registration, login, authentication, Google Sign-In, and user security. |
| Menu Service | Manages restaurant menus and food item information. |
| Order Service | Handles food orders and payment integration. |

### Database Architecture

The application uses separate MySQL databases for different services.

- Auth Database
- Menu Database
- Order Database

Each database operates independently to maintain service-level separation.

---

## ☁️ AWS Cloud Infrastructure

South Kitch uses AWS to host and manage its cloud infrastructure.

![AWS architecture of South Kitch](screenshots/aws-architecture.png)

*AWS architecture of South Kitch*

### AWS Services

| AWS Service | Purpose |
|---|---|
| Amazon VPC | Provides network isolation. |
| Public Subnets | Host internet-facing infrastructure components where required. |
| Private Subnets | Host private application infrastructure and EKS worker nodes. |
| Amazon EKS | Kubernetes container orchestration. |
| Amazon EC2 | Hosts Jenkins and supporting infrastructure. |
| Amazon ECR | Stores Docker container images. |
| Amazon S3 | Stores application images and Terraform state. |
| AWS Secrets Manager | Securely stores application secrets. |
| AWS IAM | Manages permissions and access control. |
| AWS KMS | Provides encryption key management. |
| Amazon CloudWatch | Collects infrastructure and application logs. |
| AWS CloudTrail | Records AWS account activity. |

![Jenkins host running on Amazon EC2](screenshots/ec2-jenkins-instance.png)

*Jenkins host running on Amazon EC2*

### Kubernetes Infrastructure

The application uses Amazon EKS for container orchestration.

Infrastructure includes:

- Dedicated EKS cluster.
- Managed worker node group.
- Private Kubernetes API endpoint.
- Kubernetes namespaces.
- Kubernetes Deployments and Services.
- Helm-based application deployment.

![Amazon EKS infrastructure](screenshots/eks-infrastructure.png)

*Amazon EKS infrastructure*

![Amazon EKS cluster](screenshots/eks-cluster.png)

*Amazon EKS cluster*

---

## 🔄 DevSecOps and CI/CD Pipeline

Jenkins automates the application build, security validation, and deployment workflow.

![DevSecOps pipeline](screenshots/devsecops-pipeline.png)

*DevSecOps pipeline*

### Pipeline Stages

| Stage | Tool | Purpose |
|---|---|---|
| Source Code Checkout | Git | Retrieves application source code. |
| Security Scanning | Trivy | Scans for vulnerabilities and infrastructure security issues. |
| Secret Detection | Gitleaks | Detects accidentally committed secrets. |
| Dependency Audit | npm audit | Identifies vulnerable dependencies. |
| Unit Testing | Node.js | Executes application tests. |
| Code Quality | SonarQube | Analyzes code quality and applies Quality Gate checks. |
| Container Build | Docker | Builds application container images. |
| Image Security | Trivy | Scans container images for vulnerabilities. |
| Image Push | Amazon ECR | Pushes container images to the registry. |
| Deployment | Helm | Deploys applications to Amazon EKS. |
| GitOps | Argo CD | Supports declarative application deployment and synchronization. |

The pipeline integrates security checks into the software delivery process to identify issues before deployment.

![Jenkins pipeline overview](screenshots/jenkins-pipeline-overview.png)

*Jenkins pipeline overview*

![Jenkins dashboard](screenshots/jenkins-dashboard.png)

*Jenkins dashboard*

![Images stored in Amazon ECR](screenshots/ecr-repository.png)

*Images stored in Amazon ECR*

### GitOps Deployment with Argo CD

![Argo CD application](screenshots/argocd-application.png)

*Argo CD application*

![Argo CD application flow](screenshots/argocd-application-flow.png)

*Argo CD application flow*

---

## 🔐 Security Implementation

Security is integrated across the application and infrastructure layers.

### Application Security
- JWT-based authentication.
- Role-based access control.
- TOTP-based two-factor authentication.
- AES encryption for sensitive application data.
- API rate limiting.
- Secure authentication and authorization.

### Infrastructure Security
- IAM roles and least-privilege access.
- Private EKS API endpoint.
- Private worker nodes.
- AWS Secrets Manager for sensitive configuration.
- AWS KMS encryption.
- Security group restrictions.

### DevSecOps Security
- Trivy vulnerability scanning.
- Gitleaks secret detection.
- npm dependency auditing.
- SonarQube code quality analysis.
- Container image vulnerability scanning.

---

## 📊 Monitoring and Observability

The project incorporates monitoring technologies to provide visibility into application and infrastructure health.

| Tool | Purpose |
|---|---|
| Prometheus | Metrics collection and monitoring. |
| Grafana | Metrics visualization and dashboards. |
| Alertmanager | Alert management and notifications. |

Monitoring helps identify infrastructure and application issues and supports operational visibility.

![Grafana dashboard](screenshots/grafana-dashboard.png)

*Grafana dashboard*

![Grafana Kubernetes cluster monitoring](screenshots/grafana-k8-cluster.png)

*Grafana Kubernetes cluster monitoring*

![Grafana Kubernetes pods monitoring](screenshots/grafana-k8-pods.png)

*Grafana Kubernetes pods monitoring*

![Kubernetes node exporter metrics](screenshots/kubernetes-node-exporter.png)

*Kubernetes node exporter metrics*

![Grafana Alertmanager](screenshots/grafana-alertmanager.png)

*Grafana Alertmanager*

---

## 📁 Repository Structure

```text
south-kitch/
│
├── frontend/
│
├── gateway/
│
├── auth/
│
├── menu/
│
├── order/
│
├── infrastructure/
│   └── terraform/
│       ├── bootstrap/
│       ├── environments/
│       │   ├── dev/
│       │   └── staging/
│       ├── modules/
│       └── sonarqube/
│
├── deployment/
│   ├── helm/
│   │   ├── south-kitch/
│   │   │   ├── Chart.yaml
│   │   │   ├── values.yaml
│   │   │   └── templates/
│   │   └── monitoring/
│   │
│   ├── argocd/
│   │
│   └── environments/
│       └── dev/
│
└── README.md
```

---

## ⚙️ Local Development

### Prerequisites

Install the following tools:

- Node.js
- npm
- Docker
- Git
- MySQL

### Clone the Repository

```bash
git clone https://github.com/pradee6/south-kitch.git
```

Navigate to the project directory:

```bash
cd south-kitch
```

### Configure Environment Variables

Configure the required environment variables for the individual services.

Do not commit `.env` files or sensitive credentials to GitHub.

For cloud deployments, sensitive application configuration is managed through AWS Secrets Manager.

### Run Application Tests

Execute the relevant test commands from the individual service directories.

### Run with Docker

Use the project's Docker Compose configuration to start the application services and their supporting databases.

---

## 🎯 Project Objectives

The main objectives of South Kitch are:

1. Develop a scalable food ordering platform.
2. Implement a microservices-based backend architecture.
3. Integrate secure authentication and payment processing.
4. Automate cloud infrastructure provisioning using Terraform.
5. Containerize applications using Docker.
6. Orchestrate containers using Amazon EKS.
7. Implement automated CI/CD using Jenkins.
8. Integrate security scanning into the CI/CD pipeline.
9. Manage application secrets securely using AWS Secrets Manager.
10. Implement monitoring and observability using Prometheus and Grafana.
11. Implement GitOps-based deployment using Argo CD.

---

## 👨‍💻 Project Information

**Project Name:** South Kitch

**Project Type:** Full-Stack Food Ordering Application

**Architecture:** Microservices

**Cloud Provider:** Amazon Web Services (AWS)

**DevOps Approach:** DevSecOps and GitOps

**Source Code:** https://github.com/pradee6/south-kitch

---

## 📌 Conclusion

South Kitch demonstrates the development and deployment of a cloud-native food ordering application using modern software engineering and DevOps practices.

The project combines full-stack application development, microservices, infrastructure automation, container orchestration, CI/CD automation, security integration, secrets management, and monitoring.

It demonstrates how application development and DevOps engineering can work together to build, secure, deploy, and operate a scalable cloud-based application.

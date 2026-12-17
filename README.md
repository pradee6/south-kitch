<div align="center">

# 🍽️ South Kitch

### Online Food Ordering & Restaurant Management Platform

A full-stack, cloud-native food ordering application that connects **customers**, **restaurants**, and **delivery riders** on one platform.

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Amazon%20EKS-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-7B42BC?style=for-the-badge&logo=terraform&logoColor=white)
![Jenkins](https://img.shields.io/badge/Jenkins-D24939?style=for-the-badge&logo=jenkins&logoColor=white)
![Argo CD](https://img.shields.io/badge/Argo%20CD-EF7B4D?style=for-the-badge&logo=argo&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-232F3E?style=for-the-badge&logo=amazonaws&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?style=for-the-badge&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-F46800?style=for-the-badge&logo=grafana&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-0C2451?style=for-the-badge&logo=razorpay&logoColor=white)

<br>

[![Watch the demo](https://img.shields.io/badge/▶%20Watch%20the%20demo-8%20min%2022%20s-red?style=for-the-badge)](southkitch-readme-no-video/screenshots/South-Kitch-Portal-Guide-1080p-under-25MB.mp4)

</div>

---

## 📑 Contents

- [Demo Video](#-demo-video)
- [Project Overview](#-project-overview)
- [Application Features](#-application-features)
- [Screenshots](#-screenshots)
- [Technology Stack](#-technology-stack)
- [Application Architecture](#-application-architecture)
- [AWS Cloud Infrastructure](#-aws-cloud-infrastructure)
- [DevSecOps and CI/CD Pipeline](#-devsecops-and-cicd-pipeline)
- [Security Implementation](#-security-implementation)
- [Monitoring and Observability](#-monitoring-and-observability)
- [Repository Structure](#-repository-structure)
- [Local Development](#-local-development)
- [Project Objectives](#-project-objectives)
- [Project Information](#-project-information)

---

## 🎬 Demo Video

> **[▶️ Watch the full walkthrough (8 min 22 s)](southkitch-readme-no-video/screenshots/South-Kitch-Portal-Guide-1080p-under-25MB.mp4)**
>
> Click the link to open or download the video.

---

## 🚀 Project Overview

South Kitch provides a digital platform where:

| Role | What they can do |
|---|---|
| 👤 **Customers** | Register, log in, browse restaurant menus, and place food orders |
| 🏪 **Restaurants** | Manage menus and handle incoming orders |
| 🛵 **Riders** | Take part in the order delivery process |
| 🛠️ **Administrators** | Manage application-level administrative operations |

The application integrates modern **DevOps** and **DevSecOps** practices to automate infrastructure provisioning, application deployment, security scanning, and monitoring.

---

## ✨ Application Features

| Area | Highlights |
|---|---|
| 🔐 **Authentication & Authorization** | Registration and login • Google Sign-In • JWT authentication • Two-Factor Authentication (TOTP) • Phone and email verification • Role-based access for customers, restaurants, and riders • Secure password handling |
| 🍲 **Restaurant & Menu Management** | Restaurant menus • Food item management • Menu image uploads to Amazon S3 • Presigned URLs for secure uploads |
| 🛒 **Food Ordering** | Browse food items • Add items to an order • Place orders • Order processing and management • Dedicated order service |
| 💳 **Payments** | Razorpay payment gateway integration, processed through the order service |
| 🛡️ **Security** | JWT authentication • TOTP two-factor authentication • AES data encryption • API rate limiting • Secure environment configuration • AWS Secrets Manager integration |

---

## 📸 Screenshots

<!-- Add application screenshots here, for example:
![Login page](southkitch-readme-no-video/screenshots/app/login.png)
![Restaurant menu](southkitch-readme-no-video/screenshots/app/menu.png)
![Order placement](southkitch-readme-no-video/screenshots/app/order.png)
-->

---

## 🧰 Technology Stack

| Category | Technologies |
|---|---|
| 🎨 Frontend | HTML, CSS, JavaScript, Nginx |
| ⚙️ Backend | Node.js, Express.js |
| 🔑 Authentication | JWT, Google Sign-In, TOTP |
| 🔒 Encryption | AES |
| 💳 Payments | Razorpay |
| 🗄️ Database | MySQL |
| 🪣 Object Storage | Amazon S3 |
| 🐳 Containers | Docker, Amazon ECR |
| ☸️ Orchestration | Kubernetes (Amazon EKS) |
| 🏗️ Infrastructure as Code | Terraform |
| 🔁 CI/CD | Jenkins |
| 📦 Packaging | Helm |
| 🔄 GitOps | Argo CD |
| 🧪 Security Scanning | Trivy, Gitleaks, npm audit |
| 📏 Code Quality | SonarQube |
| 🗝️ Secrets | AWS Secrets Manager |
| 📈 Monitoring | Prometheus, Grafana |
| ☁️ Cloud | Amazon Web Services (AWS) |
| 🌿 Version Control | Git and GitHub |

---

## 🧩 Application Architecture

South Kitch follows a **microservices-based architecture**, with each business function running as an independent service.

| Service | Responsibility |
|---|---|
| 🌐 **Frontend** | Serves the user interface through Nginx |
| 🚪 **Gateway** | Central entry point: JWT authentication, rate limiting, and request routing |
| 🔑 **Auth Service** | Registration, login, Google Sign-In, and user security |
| 🍔 **Menu Service** | Restaurant menus and food item information |
| 🧾 **Order Service** | Food orders and payment integration |

**Databases:** each service has its own independent MySQL database (Auth, Menu, Order), to keep service-level separation.

---

## ⛅ AWS Cloud Infrastructure

South Kitch uses AWS to host and manage its cloud infrastructure.

| AWS Service | Purpose |
|---|---|
| 🌐 Amazon VPC | Network isolation |
| 🧱 Public Subnets | Internet-facing components where required |
| 🔒 Private Subnets | Private application infrastructure and EKS worker nodes |
| ☸️ Amazon EKS | Kubernetes container orchestration |
| 🖥️ Amazon EC2 | Hosts Jenkins and supporting infrastructure |
| 📦 Amazon ECR | Stores Docker container images |
| 🪣 Amazon S3 | Stores application images and Terraform state |
| 🗝️ AWS Secrets Manager | Securely stores application secrets |
| 👮 AWS IAM | Permissions and access control |
| 🔑 AWS KMS | Encryption key management |
| 📜 Amazon CloudWatch | Infrastructure and application logs |
| 🕵️ AWS CloudTrail | Records AWS account activity |

![AWS architecture of South Kitch](southkitch-readme-no-video/screenshots/aws-architecture.png)

*AWS architecture of South Kitch*

![Jenkins host running on Amazon EC2](southkitch-readme-no-video/screenshots/ec2-jenkins-instance.png)

*Jenkins host running on Amazon EC2*

### ☸️ Kubernetes Infrastructure

- Dedicated EKS cluster with a managed worker node group
- Private Kubernetes API endpoint
- Kubernetes namespaces, Deployments, and Services
- Helm-based application deployment

![Amazon EKS infrastructure](southkitch-readme-no-video/screenshots/eks-infrastructure.png)

*Amazon EKS infrastructure*

![Amazon EKS cluster](southkitch-readme-no-video/screenshots/eks-cluster.png)

*Amazon EKS cluster*

---

## 🔄 DevSecOps and CI/CD Pipeline

Jenkins automates the build, security validation, and deployment workflow. Security checks run before anything reaches production.

| Stage | Tool | Purpose |
|---|---|---|
| 📥 Source Checkout | Git | Retrieves application source code |
| 🔍 Security Scanning | Trivy | Scans for vulnerabilities and infrastructure issues |
| 🕵️ Secret Detection | Gitleaks | Detects accidentally committed secrets |
| 📦 Dependency Audit | npm audit | Identifies vulnerable dependencies |
| 🧪 Unit Testing | Node.js | Executes application tests |
| 📏 Code Quality | SonarQube | Code analysis and Quality Gate checks |
| 🐳 Container Build | Docker | Builds container images |
| 🛡️ Image Security | Trivy | Scans container images for vulnerabilities |
| ⬆️ Image Push | Amazon ECR | Pushes images to the registry |
| 🚢 Deployment | Helm | Deploys applications to Amazon EKS |
| 🔁 GitOps | Argo CD | Declarative deployment and synchronization |

![DevSecOps pipeline](southkitch-readme-no-video/screenshots/devsecops-pipeline.png)

*DevSecOps pipeline*

![Jenkins pipeline overview](southkitch-readme-no-video/screenshots/jenkins-pipeline-overview.png)

*Jenkins pipeline overview*

![Jenkins dashboard](southkitch-readme-no-video/screenshots/jenkins-dashboard.png)

*Jenkins dashboard*

![Images stored in Amazon ECR](southkitch-readme-no-video/screenshots/ecr-repository.png)

*Images stored in Amazon ECR*

### 🔁 GitOps Deployment with Argo CD

![Argo CD application](southkitch-readme-no-video/screenshots/argocd-application.png)

*Argo CD application*

![Argo CD application flow](southkitch-readme-no-video/screenshots/argocd-application-flow.png)

*Argo CD application flow*

---

## 🔐 Security Implementation

Security is built into the application and the infrastructure layers.

| Layer | Controls |
|---|---|
| 🧑‍💻 **Application** | JWT authentication • Role-based access control • TOTP two-factor authentication • AES encryption of sensitive data • API rate limiting |
| ☁️ **Infrastructure** | IAM roles with least-privilege access • Private EKS API endpoint • Private worker nodes • AWS Secrets Manager • AWS KMS encryption • Security group restrictions |
| 🧪 **DevSecOps** | Trivy vulnerability scanning • Gitleaks secret detection • npm dependency auditing • SonarQube code analysis • Container image scanning |

---

## 📈 Monitoring and Observability

| Tool | Purpose |
|---|---|
| 🔥 Prometheus | Metrics collection and monitoring |
| 📊 Grafana | Metrics visualization and dashboards |
| 🚨 Alertmanager | Alert management and notifications |

Monitoring gives operational visibility into application and infrastructure health.

![Grafana dashboard](southkitch-readme-no-video/screenshots/grafana-dashboard.png)

*Grafana dashboard*

![Grafana Kubernetes cluster monitoring](southkitch-readme-no-video/screenshots/grafana-k8-cluster.png)

*Grafana Kubernetes cluster monitoring*

![Grafana Kubernetes pods monitoring](southkitch-readme-no-video/screenshots/grafana-k8-pods.png)

*Grafana Kubernetes pods monitoring*

![Kubernetes node exporter metrics](southkitch-readme-no-video/screenshots/kubernetes-node-exporter.png)

*Kubernetes node exporter metrics*

![Grafana Alertmanager](southkitch-readme-no-video/screenshots/grafana-alertmanager.png)

*Grafana Alertmanager*

---

## 📁 Repository Structure

<details>
<summary><b>Click to expand the folder tree</b></summary>

```text
south-kitch/
│
├── frontend/
├── gateway/
├── auth/
├── menu/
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

</details>

---

## 💻 Local Development

### Prerequisites

Install the following tools:

- Node.js and npm
- Docker
- Git
- MySQL

### Clone the Repository

```bash
git clone https://github.com/pradee6/south-kitch.git
cd south-kitch
```

### Configure Environment Variables

- Configure the required environment variables for each service.
- **Never commit `.env` files or credentials to GitHub.**
- In cloud deployments, sensitive configuration is managed through AWS Secrets Manager.

### Run Application Tests

Run the relevant test commands from each service directory.

### Run with Docker

Use the project's Docker Compose configuration to start the application services and their supporting databases.

---

## 🎯 Project Objectives

1. Develop a scalable food ordering platform
2. Implement a microservices-based backend architecture
3. Integrate secure authentication and payment processing
4. Automate cloud infrastructure provisioning using Terraform
5. Containerize applications using Docker
6. Orchestrate containers using Amazon EKS
7. Implement automated CI/CD using Jenkins
8. Integrate security scanning into the CI/CD pipeline
9. Manage application secrets securely using AWS Secrets Manager
10. Implement monitoring and observability using Prometheus and Grafana
11. Implement GitOps-based deployment using Argo CD

---

## 📋 Project Information

| | |
|---|---|
| **Project Name** | South Kitch |
| **Project Type** | Full-Stack Food Ordering Application |
| **Architecture** | Microservices |
| **Cloud Provider** | Amazon Web Services (AWS) |
| **DevOps Approach** | DevSecOps and GitOps |
| **Source Code** | [github.com/pradee6/south-kitch](https://github.com/pradee6/south-kitch) |

---

## 📌 Conclusion

South Kitch shows how full-stack development and DevOps engineering come together to build, secure, deploy, and operate a scalable cloud-native application. It combines microservices, infrastructure automation, container orchestration, CI/CD, security scanning, secrets management, and monitoring.

<div align="center">

⭐ If you found this project useful, consider giving it a star!

</div>

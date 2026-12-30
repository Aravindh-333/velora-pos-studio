# VELORA POS – Multi-Shop SaaS Point of Sale System

**A modern, secure, and scalable Point of Sale platform designed to manage multiple retail shops from a centralized system.**

## About the Project

VELORA POS is a multi-shop SaaS Point of Sale application designed to simplify retail business operations. It provides tools for managing sales, products, inventory, customers, employees, subscriptions, and shop operations through a centralized platform.

The system includes a dedicated Vendor Console for software administrators to manage shops, subscription plans, payment records, revenue information, and security events.

## Key Features

### Shop Management
- Multi-shop management from a centralized platform.
- Individual shop accounts and access.
- Shop-specific business operations.
- Shop-level data isolation.

### Point of Sale
- Retail billing and sales management.
- Product and inventory management.
- Stock monitoring and low-stock alerts.
- Customer and transaction management.

### User & Access Management
- Role-based access control.
- Separate shop and vendor authentication.
- Secure session management.
- Password management and one-time verification codes.

### Vendor Console
- Shop management.
- Security event monitoring.
- Subscription plan management.
- Shop subscription assignment.
- Payment history.
- Revenue reporting.

### Subscription Management
- Monthly and configurable subscription plans.
- Subscription duration management.
- Subscription status tracking.
- Shop subscription records.

### Security
- Authentication and authorization.
- Password hashing.
- Vendor two-factor authentication (TOTP).
- Security event tracking.
- Environment-based configuration.
- Shop-level database access isolation.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Frontend Build Tool | Vite |
| Backend | Node.js |
| API Framework | Express.js |
| Database | PostgreSQL |
| Authentication | Session-based authentication |
| Two-Factor Authentication | TOTP |
| Version Control | Git |
| Repository Hosting | GitHub |
| Deployment | Docker-supported architecture |

## Project Structure

```text
velora-pos-studio/
│
├── client/                 # React frontend
│   └── src/
│       └── pages/
│
├── server/                 # Express backend
│   ├── src/
│   │   ├── routes/
│   │   └── schema.sql
│   ├── scripts/
│   └── test/
│
├── shared/                 # Shared application modules
│
├── .env.example            # Environment configuration template
├── .gitignore              # Git ignored files
├── Dockerfile              # Docker configuration
├── docker-compose.yml      # Container orchestration
├── package.json
├── package-lock.json
└── GUIDE.md
```

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Aravindh-333/velora-pos-studio.git
cd velora-pos-studio
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a local `.env` file using the example:

```bash
copy .env.example .env
```

Update the database credentials and application secrets in `.env`.

**Important:** Never upload your actual `.env` file or production credentials to GitHub.

### 4. Configure PostgreSQL

Install PostgreSQL and create the required database and users.

Configure `ADMIN_DATABASE_URL` and `DATABASE_URL` in `.env` according to your local database setup.

### 5. Initialize the Database

```bash
npm run setup
```

### 6. Start the Application

Start the backend:

```bash
npm start
```

Start the frontend in another terminal:

```bash
npm run dev:web
```

Open the application:

```text
http://localhost:5173
```

Vendor Console:

```text
http://localhost:5173/#vendor
```

## Build

To create a production frontend build:

```bash
npm run build
```

## Testing

Run the project's test suite using the configured test script:

```bash
npm test
```

Ensure the test environment is configured with a separate test database.

## Environment Variables

The application uses environment variables for database connectivity and security configuration.

| Variable | Purpose |
|---|---|
| `ADMIN_DATABASE_URL` | Database administration connection |
| `DATABASE_URL` | Application database connection |
| `APP_SECRET` | Application encryption and security secret |
| `PORT` | Backend server port |
| `DOMAIN` | Deployment domain |
| `POSTGRES_PASSWORD` | PostgreSQL password |
| `APP_DB_PASSWORD` | Application database password |

Refer to `.env.example` for the configuration template.

## Security Notes

- Keep all production credentials private.
- Use strong and unique application secrets.
- Enable HTTPS in production.
- Configure database access restrictions.
- Use separate credentials for development and production.
- Never commit database backups or sensitive environment files.

## Current Development Status

VELORA POS is under active development.

Implemented areas include the core application structure, shop management, backend API, PostgreSQL integration, and Vendor Console features.

Further development and testing are planned for subscription billing, payment gateway integration, production deployment, and additional retail management capabilities.

## Future Enhancements

- Online subscription payment gateway integration.
- Automated subscription activation and renewal.
- Customer subscription and billing portal.
- Advanced sales analytics and reports.
- Cloud deployment and production monitoring.
- Automated backup and recovery.
- Enhanced notification and communication features.

## Repository

**GitHub:** https://github.com/Aravindh-333/velora-pos-studio

## Developer

**Developed by:** Aravindh

**Project:** VELORA POS – Multi-Shop SaaS Point of Sale System

---

*VELORA POS – Simplifying Retail Management Through Technology.*

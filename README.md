# Restaurant Dining Management System

Full-stack restaurant dining management platform built from `Restaurant Management Architecture.pdf`.

## Stack

- **Frontend (`client/`)**: React 18, Vite, React Router, TanStack Query, Tailwind CSS, Socket.IO client
- **Backend (`server/`)**: Node.js, Express, Zod, PostgreSQL (`pg`), Socket.IO, JWT + rotating httpOnly refresh tokens, bcryptjs
- **Database**: PostgreSQL with `btree_gist` exclusion constraints for non-overlapping reservations

## Role Dashboards & Demo Accounts

Run `npm run db:seed` in `server/` to seed demo accounts and sample data:

| Role | Route | Email | Password |
| --- | --- | --- | --- |
| ADMIN | `/admin` | `admin@restaurant.local` | `Admin@123` |
| CHEF | `/kitchen` | `chef1@restaurant.local` | `Chef@123` |
| WAITER | `/waiter` | `waiter1@restaurant.local` | `Waiter@123` |
| CUSTOMER | `/menu` | `customer@restaurant.local` | `Customer@123` |

## Local Development

1. Copy `.env.example` to `.env` and set `DATABASE_URL` and `JWT_SECRET`.
2. Initialize database & seed demo records:
   ```bash
   cd server
   npm install
   npm run db:seed
   npm run dev
   ```
3. Start the frontend dev server (proxies `/api` and `/socket.io` to port `4000`):
   ```bash
   cd client
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173/login`.

## Running with Docker Compose

```bash
docker compose up --build
```
Then seed the database once containers are healthy:
```bash
docker compose exec server node src/db/seed.js
```
Open `http://localhost:8080`.

## Running Tests

```bash
cd server
npm test
```


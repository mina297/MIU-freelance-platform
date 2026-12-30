<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/banner-dark.jpg">
  <img src="docs/assets/readme/banner-light.jpg" alt="MIU Freelance. Your talent. Real opportunities. A white and crimson 3D model of the MIU building beside student, project and earnings cards." width="100%">
</picture>
</p>

<p align="center">
  <a href="docs/07-HANDOVER/QA_REPORT_2026-12-25.md"><img alt="1,125 automated tests passing" src="https://img.shields.io/badge/automated_tests-1%2C125_passing-c0001a?style=for-the-badge"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-3a1016?style=for-the-badge&logo=react&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-3a1016?style=for-the-badge&logo=express&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Prisma_7-3a1016?style=for-the-badge&logo=postgresql&logoColor=white">
  <img alt="Stripe in test mode" src="https://img.shields.io/badge/Stripe-test_mode-3a1016?style=for-the-badge&logo=stripe&logoColor=white">
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> &nbsp;&nbsp;
  <a href="#take-a-look">Take a look</a> &nbsp;&nbsp;
  <a href="#built-carefully">Built carefully</a> &nbsp;&nbsp;
  <a href="#run-it-yourself">Run it yourself</a> &nbsp;&nbsp;
  <a href="#project-status">Status</a> &nbsp;&nbsp;
  <a href="#the-team">Team</a>
</p>

Students at Misr International University have real skills and few places to prove them. MIU Freelance
gives them one: a full marketplace where they win projects, sell services, deliver work and build a
reputation, all priced in Egyptian pounds.

It is a Software Engineering project for the 2026–2027 academic year, built by a team of students.

## How it works

Clients can post a project and choose between proposals, or buy a ready-made service. Both routes lead
to the same order, with the same protection for each side.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/journey-dark.svg">
  <img src="docs/assets/readme/journey-light.svg" alt="A project proposal or a service package becomes one order. The client pays the first half, the student delivers, the client pays the second half, and the student is paid. The money is held in sandbox escrow in between." width="100%">
</picture>
</p>

The client pays half to start and half after accepting the work. If the delivery needs changes, the
client can request a revision. If something goes wrong, either side can open a dispute. When the order
closes, the student receives 90% and the client can leave a review.

> [!NOTE]
> Payments run in test mode. No real card is charged and no real money moves.

## Take a look

<table>
  <tr>
    <td width="50%"><img src="docs/assets/readme/projects.jpg" alt="Project marketplace with search and categories"></td>
    <td width="50%"><img src="docs/assets/readme/service.jpg" alt="Service page showing an EGP 1,500 app design service"></td>
  </tr>
  <tr>
    <td><b>Find a project.</b> Search and filter by category, skill and budget.</td>
    <td><b>Buy a service.</b> Compare packages, add extras and see the full price first.</td>
  </tr>
  <tr>
    <td><img src="docs/assets/readme/escrow.jpg" alt="Order payment page showing the amount held in escrow and the fee"></td>
    <td><img src="docs/assets/readme/client-dark.jpg" alt="Client dashboard in dark mode"></td>
  </tr>
  <tr>
    <td><b>Follow the money.</b> Every amount, fee and step is visible to both sides.</td>
    <td><b>Stay on top of it.</b> Dashboards for students, clients and the Super Admin.</td>
  </tr>
</table>

It speaks English and Arabic, with a true right-to-left layout, and works on phones in light and dark.

<p>
<img src="docs/assets/readme/phones.jpg" alt="Three phones: the home page in English, a client dashboard in Arabic, and a student dashboard in dark mode" width="100%">
</p>

<details>
<summary><b>Everything it can do</b></summary>

<br>

| Area | What you get |
|---|---|
| Accounts | Email sign-up, Google sign-in, password recovery, active session control |
| Profiles | Skills, experience, portfolio, ratings and privacy choices |
| Projects | Drafts, publishing, proposals, shortlisting, comparison and acceptance |
| Services | Packages, optional extras and prices calculated by the server |
| Orders | Requirements, delivery, revisions, acceptance and full history |
| Payments | Two instalments, escrow, refunds, disputes, earnings and a 10% platform fee |
| Communication | Private order messages, attachments and notifications |
| Assistance | Help Center, AI assistant, message translation and explained skill matching |
| Oversight | Super Admin tools, five specialised committees and audit records |

</details>

## Built carefully

A marketplace is only as good as the moments when things go wrong, so that is where much of the
engineering went.

| When this happens | The platform does this |
|---|---|
| Two proposals are accepted at the same instant | Creates exactly one order |
| The payment provider sends the same confirmation ten times | Funds the order once |
| A refund collides with a delivery | Lets one win and keeps the records in agreement |
| Someone edits the price in their browser | Ignores it; the server calculates every amount |
| A user opens someone else's order, file or message | Refuses access |
| One page fails to load | Shows a way back and keeps the rest of the site working |

These cases, and hundreds more, were tested before the final handover:

| Check | Result |
|---|---|
| Automated tests: backend, frontend and database | **1,125 passed** |
| API audit, covering 121 endpoints for 9 kinds of user | **1,404 passed** |
| Browser checks in Chrome | **50 passed** |

Results are from 25 December 2026. Stripe, Google, AI, email and file storage were emulated. Read the
[QA report](docs/07-HANDOVER/QA_REPORT_2026-12-25.md) for the defects found, fixes and limits.

### Under the hood

```mermaid
flowchart LR
    U([Student, client or staff]) --> W["React website<br/>Vite, Tailwind CSS"]
    W --> A["Express API<br/>access rules, orders, escrow"]
    A --> P[(PostgreSQL<br/>through Prisma)]
    A -.-> S["Stripe<br/>test mode"]
    A -.-> F["Supabase<br/>private files"]
    A -.-> G["Groq<br/>assistant, translation"]
    A -.-> R["Resend<br/>email"]
    W -.-> O["Google<br/>sign-in"]
    classDef core fill:#c0001a,stroke:#8d0013,color:#ffffff
    classDef side fill:#3a1016,stroke:#c0001a,color:#ffffff
    class W,A,P core
    class S,F,G,R,O side
```

Solid lines are the core. Dotted lines are optional services: without their keys, those features are
unavailable and the rest still runs.

```text
frontend/   React website, organised by feature
backend/    Express API, Prisma schema, migrations and tests
docs/       Requirements, design, architecture and handover
```

## Run it yourself

You need PostgreSQL and [Node.js](https://nodejs.org) 24, or 22.12 and later in the 22 series.

**1. Get the code and create a database**

```bash
git clone https://github.com/mina297/Software-Engineering---Project.git
cd Software-Engineering---Project
createdb -U postgres miu_freelance_dev
```

If `createdb` is not found on Windows, create a database named `miu_freelance_dev` in pgAdmin instead.

**2. Start the backend**

Copy `backend/.env.example` to `backend/.env`. Set your PostgreSQL password in `DATABASE_URL` and a
random value of at least 32 characters in `AUTH_RATE_LIMIT_SECRET`. Then:

```bash
cd backend
npm ci
npm run db:generate
npx prisma migrate deploy --config prisma7.config.ts
npm run db:seed
npm run dev
```

**3. Start the website** in a second terminal, from the project folder

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173** and create an account.

> [!WARNING]
> These steps are for a local database. Team members using the shared one should follow
> [Database Access](docs/07-HANDOVER/DATABASE_ACCESS.md) and must not seed or reset it.

<details>
<summary><b>Fill it with demo people and orders</b></summary>

<br>

With `DATABASE_URL` pointing to your **local** database, run this from `backend/`:

```bash
node scripts/seed-demo.js --yes
```

It adds fictional students, clients, projects and orders, then lists the accounts you can use. Running
it again replaces the earlier demo data.

</details>

<details>
<summary><b>Turn on Stripe, Google, AI and email</b></summary>

<br>

| Service | Where to start |
|---|---|
| Stripe test payments | [Stripe checkout](docs/06-MODULES/STRIPE_CHECKOUT.md) |
| Google sign-in | Set `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env.local`, then allow `http://localhost:5173` in Google Cloud |
| AI assistant and translation | [Groq setup](docs/05-DEVELOPMENT/GROQ_SETUP.md) |
| Recovery email | [Recovery email setup](docs/05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md) |

</details>

<details>
<summary><b>Run the checks</b></summary>

<br>

| From | Command | Checks |
|---|---|---|
| `backend/` | `npm test` | API and business rules |
| `backend/` | `npm run test:db` | Real PostgreSQL behaviour; needs `backend/.env.test` |
| `frontend/` | `npm test` | Pages, models and translations |
| `frontend/` | `npm run lint` | Code style |
| `frontend/` | `npm run build` | Production build |

</details>

## Project status

The marketplace works from sign-up to review. Some supporting areas are still in progress.

| Working | In progress |
|---|---|
| Accounts, profiles and portfolios | Working pages for four of the five committees |
| Projects, proposals and services | Connecting admin committee, permission and audit screens to the API |
| Orders, delivery, revisions and reviews | Support tickets beyond the current demonstration form |
| Test payments, escrow, refunds and disputes | Requiring verification before trading |
| Messaging, notifications and translation | Mobile app packaging |

Identity verification is a **simulation**: it uses no camera and stores no ID or face data.

## Documentation

| To learn about | Read |
|---|---|
| The idea and its scope | [Project overview](docs/01-PROJECT/PROJECT_OVERVIEW.md) |
| Every requirement | [Software Requirements Specification](docs/01-PROJECT/SRS.md) |
| Who can do what | [Roles and permissions](docs/02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md) |
| Colours, type and components | [Design system](docs/03-DESIGN/DESIGN_SYSTEM.md) |
| How the parts fit together | [System architecture](docs/04-ARCHITECTURE/SYSTEM_ARCHITECTURE.md) |
| What is still open | [Known issues](docs/07-HANDOVER/KNOWN_ISSUES.md) |

The [documentation index](docs/README.md) lists the rest. AI coding agents should start with
[AGENTS.md](AGENTS.md).

## The team

- **Mina Samaan Zakaria**, founder and team lead
- **Carol Adel**
- **Marina Ashraf**
- **Marina Hanna**

With thanks to **Sama Mohamed**, who contributed before leaving the team. Current responsibilities are
in the [work distribution](docs/05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md).

---

<sub>This is an academic project. It is not an official Misr International University service, and it is
not approved for real payments or identity checks. No license has been chosen yet, so please ask the
team before reusing the code.</sub>

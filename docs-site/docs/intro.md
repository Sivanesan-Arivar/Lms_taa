---
slug: /
sidebar_position: 1
title: Introduction
description: What the Thamarai Achievers Academy LMS is, who uses it, and where to find each part of this documentation.
---

# Thamarai Achievers Academy LMS

The Thamarai Achievers Academy LMS is a learning management system for coaching academies. One
installation serves several academies; each academy sees only its own people and data.

It is made of one API and four web applications:

| Application | Who uses it | Local address |
|---|---|---|
| **Public website** (`welcome-web`) | Visitors, families applying for admission, students and parents signing in | http://localhost:5170 |
| **Administration portal** (`admin-web`) | Platform administrator, academy administrators, teachers | http://localhost:5173 |
| **Student portal** (`student-web`) | Students | http://localhost:5174 |
| **Parent portal** (`guardian-web`) | Parents and guardians | http://localhost:5175 |
| **API** (`api`) | All of the above; nothing else talks to the database | http://localhost:4000/api/v1 |

```mermaid
flowchart LR
  V[Visitor / family] --> W[Public website]
  S[Student] --> W
  P[Parent] --> W
  W -->|Student Login| SP[Student portal]
  W -->|Parent Login| GP[Parent portal]
  T[Teacher / administrator] --> A[Administration portal]
  W & SP & GP & A --> API[(API)]
  API --> DB[(PostgreSQL)]
  API --> F[(Uploaded files)]
```

## Where to start

| You are… | Read |
|---|---|
| A student or parent | [Getting started](/getting-started), then the [student guide](/user-guide/student) or [parent guide](/user-guide/guardian) |
| A teacher | [Teacher guide](/user-guide/teacher) |
| An academy or platform administrator | [Administration](/admin-guide) |
| Following a process end to end | [Workflows](/workflows) |
| A developer | [Developer documentation](/developer) and the [API reference](/developer/api-reference/lms-api) |
| Installing or running the system | [Deployment](/deployment) |

Use the search box (top right) to find any screen, setting or command.

:::note About the screenshots
Every screenshot in this documentation was taken automatically from the running application with
the demo data (`seed.js --demo`), signed in as the matching demo account. Names, classes and
marks shown are demo data, not real people.
:::

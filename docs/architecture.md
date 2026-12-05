# CraftLab System Architecture

This document defines the layered structure, data model, and reservation lifecycle for **CraftLab: Workshop & Studio Seat Booking**. All money is stored in whole **kobo** (`100 kobo = ₦1.00`).

---

## 1. Layered Architecture

Dependencies flow strictly downward. Upper layers call lower layers; **nothing calls upwards**.

```mermaid
flowchart TD
    R["HTTP Routes (src/http/)"] --> S["Application Services (src/services/)"]
    S --> D["Domain Rules (src/domain/)"]
    S --> Repo["Repositories / Data (src/data/)"]
    R -. "serves static assets" .-> Pub["Static Files (public/)"]
```

- **HTTP Routes (`src/http/`)**: May parse HTTP requests, validate payload syntax, invoke services, and format JSON/HTTP responses, and may not contain business rules or talk directly to storage.
- **Application Services (`src/services/`)**: May coordinate multi-step use cases by calling domain rules and repositories, and may not parse HTTP headers, construct status codes, or run raw SQL.
- **Domain Rules (`src/domain/`)**: May enforce pure business invariants, Naira/kobo calculations, sorting, waitlists, and state transitions, and may not perform filesystem, network, database, or HTTP I/O.
- **Repositories / Data (`src/data/`)**: May persist and retrieve workshops, tiers, reservations, and users from memory or SQLite, and may not enforce business policy decisions or handle HTTP requests.

---

## 2. Data Model

```mermaid
erDiagram
    USER ||--o{ WORKSHOP : "organizes (instructor)"
    USER ||--o{ RESERVATION : "books (maker)"
    WORKSHOP ||--|{ PASS_TIER : "offers"
    PASS_TIER ||--o{ RESERVATION : "allocates seats"
    WORKSHOP ||--o{ RESERVATION : "hosts"

    USER {
        string id PK
        string name
        string email
        string role
        string created_at
    }

    WORKSHOP {
        string id PK
        string instructor_id FK
        string title
        string city
        string studio
        string category
        string starts_at
        string status
    }

    PASS_TIER {
        string id PK
        string workshop_id FK
        string name
        int price_kobo
        int capacity
        int sold
        int seats_available
    }

    RESERVATION {
        string id PK
        string reference UK
        string workshop_id FK
        string tier_id FK
        string user_id FK
        int quantity
        int unit_price_kobo
        int total_kobo
        string status
        string created_at
    }
```

---

## 3. Reservation Lifecycle State Machine

Implemented in [reservationStateMachine.js](../src/domain/reservationStateMachine.js). Terminal states (`cancelled`, `refunded`, `checked_in`) allow no outgoing transitions.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid : Payment confirmed
    pending --> cancelled : Cancelled or expired before payment
    paid --> checked_in : QR pass scanned at studio door
    paid --> refunded : Cancelled within refund window
    paid --> cancelled : Cancelled outside refund window
    cancelled --> [*]
    refunded --> [*]
    checked_in --> [*]
```

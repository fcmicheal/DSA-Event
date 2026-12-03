# Build 3 architecture

## Layers

```mermaid
flowchart TD
  Routes[HTTP routes] --> Services[Services]
  Services --> Rules[Domain rules]
  Services --> Repositories[Repositories]
  Repositories --> Database[(Database)]
```

- **Routes** may translate HTTP requests and responses; they may not contain business rules or access persistence directly.
- **Services** may coordinate domain rules and repositories; they may not handle HTTP details or make persistence decisions.
- **Domain rules** may validate and apply business rules; they may not perform I/O or depend on services, routes, or repositories.
- **Repositories** may read and write data; they may not contain business rules or call services or routes.

## Data model

```mermaid
erDiagram
  USERS ||--o{ BOOKINGS : makes
  EVENTS ||--o{ TICKET_TIERS : offers
  TICKET_TIERS ||--o{ BOOKINGS : reserves

  USERS {
    string id PK
    string name
    string email
    string role
  }
  EVENTS {
    string id PK
    string title
    string city
    string venue
    datetime date
    boolean published
  }
  TICKET_TIERS {
    string id PK
    string event_id FK
    string name
    integer price_cents
    integer capacity
    integer sold
  }
  BOOKINGS {
    string id PK
    string user_id FK
    string tier_id FK
    integer quantity
    integer total_cents
    string status
    string reference
  }
```

## Booking life cycle

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> paid
  pending --> cancelled
  paid --> checked_in
  paid --> refunded
  paid --> cancelled
  cancelled --> [*]
  refunded --> [*]
  checked_in --> [*]
```

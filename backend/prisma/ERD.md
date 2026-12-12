# Database relationships

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned_to
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : included_in
    USERS ||--o{ PASSWORD_RESETS : requests
    USERS ||--o{ REFRESH_TOKENS : owns

    USERS {
        uuid id PK
        string name
        string email UK
        string password_hash
        user_status status
        timestamp deleted_at
    }
    ROLES {
        uuid id PK
        string name UK
        smallint rank
        boolean is_system
        boolean is_default
    }
    PERMISSIONS {
        uuid id PK
        string key UK
    }
    USER_ROLES {
        uuid user_id PK, FK
        uuid role_id PK, FK
        timestamp assigned_at
    }
    ROLE_PERMISSIONS {
        uuid role_id PK, FK
        uuid permission_id PK, FK
        timestamp assigned_at
    }
    PASSWORD_RESETS {
        uuid id PK
        uuid user_id FK
        uuid session_id
        char token_hash UK
        timestamp expires_at
        timestamp used_at
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        char token_hash UK
        timestamp expires_at
        timestamp revoked_at
    }
```

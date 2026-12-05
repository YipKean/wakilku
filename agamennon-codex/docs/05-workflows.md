# Workflow diagrams

All diagrams are editable Mermaid source, suitable for GitHub/Codex. A seller approval is a real user action, not a model assertion.

## Continuous commerce cycle
```mermaid
flowchart TD
 A[Seller speaks business details - T1] --> B[Confirm profile and add social/custom links]
 B --> C[Public business page]
 C --> D[Show product in Live mode - T2]
 D --> E[Extract name price quantity and photo]
 E --> F[Save private product draft - T1]
 F --> G{Seller approves exact revision?}
 G -->|Revise| F
 G -->|Yes| H[Publish product and record event]
 H --> I[Generate marketing draft - T2]
 H --> J[Index public product - T3]
 I --> K{Seller approves campaign revision?}
 K -->|No| I
 K -->|Yes| L[Schedule eligible posting or export]
 J --> M[Buyer text voice or visual search]
 L --> M
 M --> N[Verify public product and contact link]
 N --> O[Buyer consents to handoff]
 O --> P[Open seller WhatsApp or existing channel]
 P --> Q[Record referral; share lead only with consent]
 Q --> R[Seller receives lead / campaign insight]
 R --> I
```

## Event fanout
```mermaid
sequenceDiagram
 participant S as Seller UI / agent
 participant P as T1 Product service
 participant D as PostgreSQL
 participant W as Outbox relay
 participant M as T2 Marketing
 participant I as T3 Indexer
 S->>P: Publish confirmed draft with expected revision
 P->>D: Atomic update + outbox insert
 D-->>P: Commit
 P-->>S: Published product + revision
 W->>D: Claim pending event
 par Campaign draft
 W->>M: product.published.v1
 M->>M: Deduplicate and generate draft
 and Search visibility
 W->>I: product.published.v1
 I->>I: Upsert if revision current
 end
 W->>D: Record delivery / retry state
```

Fanout delivery status is per consumer (one success must not conceal another failure). Use stale-version checks and tombstones/removal for unpublished items.

## Live tool workflow
```mermaid
sequenceDiagram
 participant U as User
 participant P as PWA
 participant G as Live gateway
 participant L as Gemini Live
 participant T as Tool executor
 participant B as Core domain
 U->>P: Start Live; grant mic/camera permission
 P->>G: Create authenticated session; connect WSS
 G->>L: Configure allowed role tools and context
 L-->>G: Ready
 P->>G: Audio and sampled images
 G->>L: Provider media frames
 L-->>G: Audio / tool call
 G->>T: Validate tool and server-derived context
 T->>B: Create product draft
 B-->>T: Draft + revision
 T-->>G: Structured result / approval card
 G-->>L: Function result
 G-->>P: Draft card + streamed audio
 U->>P: Confirm publish action
 P->>T: Authenticated confirmation and expected revision
 T->>B: Consume approval and publish atomically
 B-->>P: Actual success or error
```

## Product lifecycle
```mermaid
stateDiagram-v2
 [*] --> draft
 draft --> pending_review
 pending_review --> draft: revise
 pending_review --> published: seller confirmation
 published --> unpublished: authorized unpublish
 unpublished --> pending_review: republish review
 unpublished --> archived
 draft --> archived
```
Published edits that affect public fields require renewed confirmation (proposed conservative default). Until confirmed, retain previous public revision or explicitly unpublish; never expose unapproved draft edits. MVP can implement edit by unpublish → draft/review → republish. Search only published current revisions.

## Campaign lifecycle
```mermaid
flowchart TD
 A[Product publication event] --> B[Generating draft]
 B --> C[Draft ready]
 B --> X[Generation failed]
 C --> D{Review exact revision}
 D -->|Revise| C
 D -->|Approve| E[Approved]
 E --> F[Schedule / export]
 F --> G[Publishing job]
 G --> H{Provider response}
 H -->|Confirmed| I[Published]
 H -->|Transient| J[Bounded retry]
 J --> G
 H -->|Ambiguous| K[Reconcile before retry]
 H -->|Permanent| L[Failed; notify seller]
 F --> M[Manual export; not published]
 I --> N[Available engagement analytics]
```

## Buyer search/handoff
```mermaid
sequenceDiagram
 participant B as Buyer
 participant A as Buyer agent
 participant S as Discovery
 participant P as T1 Catalogue
 participant H as Lead service
 B->>A: Voice/text/image query + filters
 A->>S: Search candidates
 S->>P: Verify current published records
 P-->>S: Canonical prices / public details
 S-->>A: Ranked grounded matches
 A-->>B: Product cards and availability caveats
 B->>H: Confirm handoff; optional lead sharing consent
 H->>P: Recheck product and safe contact link
 H-->>B: Seller contact URL
 B->>B: Open external channel
```

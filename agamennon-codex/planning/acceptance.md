# Shared MVP acceptance tests

Mark each pass only when actually executed. Use fictional test baker and product fixtures; real provider tests separate from mocks.

| Test | Owners | Expected |
|---|---|---|
| A01 onboarding | T1/T2 | Chat/voice confirmed business profile; public safe links; no dashboard |
| A02 auth | T1/all | Another seller cannot read private catalogue or mutate it; buyer cannot invoke seller tools |
| A03 live seller | T2 | Explicit mic/camera permission, visible live status; “RM28 for ten pieces” + product photo gives draft 2800 MYR, quantity 10 |
| A04 draft privacy | T1/T3 | Draft and unpublished products never public/searchable |
| A05 publish | T1/T2 | Valid confirmation and revision creates published product + event atomically; duplicate retry doesn't create duplicate |
| A06 fanout | T1/T2/T3 | Event generates one draft campaign and upserts index; repeated and stale events do not overwrite newer data |
| A07 review | T2 | Changed campaign content/channel/schedule invalidates approval; no unauthorized posting |
| A08 distribution | T1/T2 | Eligible integration returns confirmed provider ID or explicit export state; ambiguous timeout reconciled before retry |
| A09 voice buyer | T2/T3 | Voice query cookies below RM30 near Puchong returns canonical RM28 product, no unconfirmed stock/delivery claim |
| A10 visual buyer | T2/T3 | Camera/image matches relevant catalogue items; P1 full demo stretch, report if not implemented |
| A11 handoff | T3 | Recheck product, safe seller WhatsApp link; optional consent creates lead; click does not count as sale |
| A12 privacy | All | Raw live media not persisted by default; permission denied → text fallback; revoke consent stops future sharing |
| A13 interruption | T2 | User interrupt stops queued audio; stale outputs ignored; reconnect cannot replay write |
| A14 languages | T2/T3 | Test English/Malay/mixed examples; report measured errors, do not assume perfect code-switching |
| A15 platform outage | All | Provider unavailable/rate limit surfaced; manual export and text fallback work; no false success |
| A16 E2E | All | Continuous story onboarding → live product → publish → campaign → discovery → referral in same shared ecosystem |
| A17 external host | T1/all | Optional MCP public/private tools respect same permissions; actual host compatibility tested separately |

Definition of done: P0 tests pass; report A10/A17 and real publishing as separate status if unavailable. Test evidence includes command, result, environment, mock/real label. Production readiness additionally needs security/privacy review, backups, credentials, provider approval, cost/load tests, monitoring and recovery.

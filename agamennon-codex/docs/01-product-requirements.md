# Product requirements

## Vision and problem
Every small business should have access to an AI marketing and sales employee regardless of technical knowledge or manpower. Malaysian MSMEs often rely on social/messaging channels and can struggle with fragmented product information, content creation, inconsistent promotion, repetitive enquiries, limited customer reach and software complexity. These are opportunity hypotheses to validate through seller interviews, not proven universal pain points. Research discussed previously (KRI/MDEC digital adoption, MSME surveys) motivates the direction; exact figures and citations are intentionally not restated without independent source verification.

**Positioning today:** AI marketing employee for MSMEs. **Long term:** agentic commerce network. Sell measurable growth and time savings, not AI itself.

## Audience
Primary: Malaysian micro/small businesses selling physical products with or without storefronts; home bakers, food sellers, florists, gift sellers, boutiques, market vendors and social commerce sellers. Initially recruit sellers with existing social presence and limited marketing staff. Secondary: customers looking for local products. Exclude casual C2C secondhand sellers initially. Malaysia first, Southeast Asia later. Validate with 15–20 interviews across home food/bakery, gifts/florists and independent retailers. Ask how customers discover them, where sales are lost, how products are managed, current marketing spend/time, and willingness to pay; avoid leading with AI.

## Core pillars and journeys
### Digital business identity (T1)
Onboard through chat/voice; capture confirmed name, description, contact links, operating hours and optional location/service area. Public Linktree-like page with seller branding, catalogue cards, enquiry/contact actions, external links and SEO-readable data. Connect supported Instagram/Facebook/TikTok accounts through explicit OAuth; add arbitrary safe links (WhatsApp, Shopee, other website) without implying authorization to post. Seller can change business details/products through chat. Keep existing sales channels. Public profile is the seller's shareable link, not an admin dashboard.

### Seller AI employee (T2)
Text, voice and live camera; persistent business context; product drafts, product editing, content generation (captions, images, hashtags, video scripts), product-triggered campaign plans, previews, scheduling, publishing via eligible authorized platforms, analytics when available and proactive suggestions. When new product is published, generate a campaign draft automatically, not a public post. Example: show matcha cookies through camera, say “RM28 for ten pieces, launch this weekend”; AI asks missing information, prepares product draft, user confirms, product becomes public and seven-day campaign is proposed. Real seller images should be preferred; generated visuals must not misrepresent goods.

Proactive workflows later: inactive social account reminders, local festive campaigns (Hari Raya, CNY, Deepavali, Christmas), price change suggestions, campaign summary and new lead notifications. No fake stock alerts unless stock is actually recorded. L3 bounded standing consent is later, not MVP.

### Buyer AI assistant (T3)
Natural language product discovery; voice shopping; camera/image matching; location/service area, price and availability filters; product comparisons; seller-specific questions from approved public data. Return grounded product cards and business links. Example: “Find homemade cookies below RM30 around Puchong” → Matcha Cookies RM28 → WhatsApp handoff. Live visual search can use a sample image to find similar catalogue products. Do not claim stock or delivery if unconfirmed. Leads require buyer consent to share identifying details; anonymous referral events separate from confirmed purchases. No built-in checkout/logistics for MVP.

## Platform and localization
Native mobile-first PWA, public profiles and shared conversation UI. Text always available; voice and live camera core. English, Malay and mixed English/Malay P0; Mandarin/Tamil P1; other dialects later. MYR, Asia/Kuala_Lumpur display timezone. Optional ChatGPT plugin/MCP, Dots compatibility subject to host eligibility; WhatsApp is primarily contact handoff, not automatically an integrated bot. No native app initially. No traditional seller portal.

## Priorities
| Capability | Priority |
|---|---|
| Auth/onboarding, profile/links, catalogue, seller/buyer chat | P0 |
| Shared real-time voice, live seller product capture, confirmed publication | P0 |
| Product-triggered campaign draft, review, manual export | P0 |
| Buyer search/filters, voice discovery, contact handoff | P0 |
| Live buyer visual search | P1; required demo stretch per previous discussion |
| Real scheduled social posting, analytics, proactive workflows | P1, external permission dependent |
| MCP and ChatGPT integration | P1 |
| Dots-specific experience, native app, payment, advanced automation | P2+ |

Voice and Live API are core, not optional roadmap-only items. For the full three-track demonstration, buyer visual search should be included if feasible. A P0 fallback can accept a still image. Distinguish prototype completion from production readiness.

## Business model (hypotheses)
Free profile, links and limited AI; Growth RM39/month (AI marketing, content, scheduling, analytics); Pro RM89/month (higher usage limits, proactive campaigns, advanced analytics, integrations). No committed prices or unlimited-cost features. Validate willingness to pay, AI cost, gross margin, retention. Free profile is acquisition; paid marketing is monetization; buyer discovery generates leads. Example only: 5,000 registered sellers × 10% paid × RM39 = RM19,500 MRR before costs/churn/taxes.

## Competitors and differentiation
Linktree (links, creator commerce and overlapping marketing tools), Buffer (scheduling), Canva (content), Shopify/EasyStore (storefronts), respond.io/WATI (customer communication), Shopee/Lazada (marketplaces), general-purpose AI/Dots (assistants), Google Merchant Center (structured product discovery). Do not assert an uncontested market gap. Proposed combination: product-first trigger, conversation-first UX, proactive brand-aware workflows, local context and shared buyer/seller agent tools. Verify live competitor features before external pitch.

## Measures
Seller activation, time to first profile/campaign, weekly active sellers, marketing time saved, posts published, qualified leads per active seller/month (north-star hypothesis), buyer search success, contact referrals, verified lead-to-sale conversion, paid conversion and retention. Separate generated campaign, approved campaign, exported content and confirmed published post. Separate lead/contact click from sale; no assumed conversion. Measure voice task completion, latency, price extraction and code-switch errors.

## Out of scope initially
Traditional dashboard, marketplace checkout, logistics/payment rails, inventory synchronization across every channel, mandatory ChatGPT subscription, unrestricted AI autonomy, mass scraping, automatic sales claims, native mobile apps. Public storefront and account/approval cards are not a traditional management portal.

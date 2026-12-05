# Firebase Google seller login

Local emulator scope approved by Yi Hong. This uses the official Firebase Admin SDK to verify ID tokens with revocation checks. It checks the configured issuer/project and Google sign-in provider. A verified UID alone grants no shop access: an operator must map that UID to an existing seller actor and business membership. Email, custom claims and client-supplied shop IDs never enroll a seller.

## Backend wiring

Run migration 006 and set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` before starting the local app. Set the same demo project on browser SDK, CLI and Admin SDK. Emulator mode accepts only a `demo-` project and an explicit IPv4 loopback host/port. Live mode refuses the emulator environment; live project configuration and testing are outside this walkthrough.

```js
import { createFirebaseSellerAuth, provisionFirebaseSellerMapping } from '../../packages/business/firebase-seller-auth.mjs'
import { fixture } from '../../packages/business/dist/seed.js'

const firebaseSessions = createFirebaseSellerAuth({pool,projectId:'demo-wakilku',mode:'emulator'})
// Trusted operator/bootstrap only, never a browser enrollment endpoint.
await provisionFirebaseSellerMapping(pool, {
  projectId:'demo-wakilku', uid:'wakilku-demo-seller',
  actorId:fixture.sellerId, businessId:fixture.businessId
})
const server = createSellerServer({pool,firebaseSessions})
```

Seller engineering supplies the emulator account selector with **Ah Bakes Seller**, `seller@ah-bakes.example`, UID and Google provider rawId `wakilku-demo-seller`. The backend does not create or overwrite emulator accounts. Choose that existing account during the walkthrough; an unregistered UID remains denied. The mapping helper rejects buyer/nonmember pairs and conflicting existing UID mappings.

The BFF owns the browser SDK, same-origin login POST, CSRF checks and secure browser session cookie. Pass the received Firebase ID token to `await firebaseSessions.exchange(idToken)`. It returns `{token,expiresAt,actorId,businessId}`. Keep the opaque token server-side and use it as upstream Authorization. It is stored only as a hash in `local_demo_sessions`, expires no later than the ID token or one hour, and is bound to the verified project/UID/authentication time. Do not log tokens or put them in URLs.

On every seller API read/write, the existing resolver checks expiry, local revocation, current seller membership and the exact UID mapping. Firebase sessions additionally check the current Firebase user for disablement, deletion and token revocation. Missing Firebase adapter or verification errors deny access. The standard fictional operator sessions retain their existing behavior for isolated tests. A Google-only UI must not fall back to a pre-provisioned fictional bearer after failed login.

Logout calls `await firebaseSessions.revoke(token)` and clears the BFF session and browser Firebase sign-in. It revokes that application session; Firebase-wide revocation via Admin SDK also invalidates subsequent reads and exchanges. Call `firebaseSessions.close()` when shutting down. There is no anonymous session-issuance HTTP endpoint in this module.

Google identity does not establish ownership of Lavaa. Its observation credential remains independent. Seller engineering's owner-only observation handler must first revalidate the current seller token through the seller read route, then use its separately provisioned observation-read token. No Lavaa seller membership or publication grant is created.

## Reproduce backend checks

Use Node 24, installed package dependencies and a disposable local PostgreSQL database. The backend tests use port 9199 to avoid the browser walkthrough's 9099.

```sh
npm --prefix packages/business ci
npm --prefix packages/business run build
npx --yes firebase-tools@15.38.1 emulators:start --only auth --project demo-wakilku --config packages/business/firebase-emulator.json
```

In another terminal, with DATABASE_URL set to the disposable loopback `wakilku_` database:

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199 node --test packages/business/firebase-test/auth.test.mjs
npm --prefix packages/business run test:integration
npm --prefix packages/business test
npm --prefix packages/business run typecheck
node --test proposal/contracts/catalogue-v1/compat.test.mjs
```

The test uses real emulator-issued Google ID tokens and real PostgreSQL tables, not a mocked verifier. It covers unmapped and non-Google identities, buyer mapping, mapping conflict, successful seller read, other-shop denial, logout, expiration, mapping removal, disabled users, Firebase revocation and wrong token issuer/project. Emulator tokens are deliberately unsigned and are never acceptable outside explicit emulator mode. The browser provider chooser is tested in the frontend lane; this backend test does not claim a live Google sign-in.

Operational grants: the seller runtime needs SELECT on firebase_seller_mappings and its existing memberships/session permissions; the exchange requires INSERT on local_demo_sessions, logout UPDATE. Mapping INSERT is operator-only. SELECT FOR SHARE requires the corresponding lock privileges already used by this runtime. No catalogue-v1 DTO changed.

References: [Firebase token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [revocation](https://firebase.google.com/docs/auth/admin/manage-sessions), [Auth Emulator configuration](https://firebase.google.com/docs/emulator-suite/connect_auth).

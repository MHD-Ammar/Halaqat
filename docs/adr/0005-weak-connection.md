# ADR 0005: The Mushaf and the app on a weak connection

- Status: accepted as part of the reference Doc (part 7, "بلا نت: صفحات المصحف
  تنحفظ بكاش المتصفح بدل localStorage، وواجهة الجلسة بتفتح حتى لو النت ضعيف"),
  approved by Ammar on 26 Dec 2026 and started on his word of 30 Dec 2026
  ("ابدأ بأفكار جديدة").
- Builds on: the save key (a form sent twice is saved once), ADR 0004 (the
  service worker that shows the reminder)

## Context

Power and internet cut often in Syria, and a circle meets whatever the
connection. The Mushaf pages came from QuraniHub and were kept in
localStorage: about 5 MB for the whole site, shared with the save keys, so
only 50 pages stayed and a full store could stop a save key from being kept.
Every screen also waited for the network before it showed anything.

## Decision

1. **Mushaf pages are kept in the browser's cache** (Cache Storage), not in
   localStorage: every page once opened stays, with no expiry, since the
   Quran text never changes. The cache has a version in its name; a new
   version drops the old one. The pages kept in localStorage before are
   cleared once, which frees room for the save keys. A browser without Cache
   Storage still opens pages from the network.
2. **The app's own files are kept by the service worker** in a built app: the
   built scripts and styles, whose names change with every build. Each build
   has its own id: the service worker is registered with it, so a new build
   starts a new worker, which drops the earlier build's files and pages (those
   pages point at files the server no longer has). Each page says its build,
   and a worker keeps only pages of its own build. The icons and the manifest
   aren't kept, so a new name or icon reaches the installed app.
3. **A screen opens on a weak connection.** A page the device opened before is
   asked for from the network first; when the network gives no answer within
   four seconds, or none at all (a server that doesn't answer counts as none),
   the copy from the last visit opens, and the newer one is kept for next
   time. Screens opened inside the app (which loads no page for them) are
   kept too, once, when they're first opened. The app's own address (what the
   installed app opens) only sends on to a screen, so with no answer it opens
   the last screen used. A page never
   opened before waits for the network as today. The data on a screen still
   comes from the API; what the teacher saves on a weak connection is kept by
   the save key.
4. **What isn't kept:** API answers (another server, and they change), the
   parents' pages (their address holds the secret link), redirects and
   errors, the landing page and the sign-in pages (the server sends a
   signed-in user on from them). A page is kept by its path alone, since an
   address's query can hold a name (a login card's), and at most 100 pages a
   build. Signing out, or a sign-in that ends, drops the kept pages, so the
   next person on a shared phone doesn't open the last one's screens. In development the service worker keeps nothing, so a
   change shows at once.

## Consequences

- The app has to be served over HTTPS (as installing it and notifications
  already need): a browser keeps nothing for a plain HTTP site, so there the
  Mushaf pages come from the network every time.

- On a slow connection a screen opened before needs only its small data
  answers, not the app's files, and the Mushaf pages opened before need
  nothing. With no connection at all the screen still opens, to its loading
  view until the data comes; keeping the data on the phone too would come
  with the offline queue after the pilot.
- Each build's files are kept once; an earlier build's files and pages go
  when the new build's service worker starts.
- Recording a whole session with no connection and sending it later (the
  "offline queue" idea) stays after the pilot, as the Doc decided.

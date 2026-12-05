# Catalog de proiecte

Web Avansat · Anul 3  ·  64 de proiecte reale  ·  6 săptămâni  ·  2 proiecte / student, fiecare unic

| 🎯 Ce vrem de la tine în 6 săptămâni Construiești 2 aplicații web reale, cap-coadă: date reale, oameni reali, URL live, teste, deploy. Fiecare proiect are un client real sau un set de date real pe care îl găsești tu. Fără asta nu există proiect. Proiectele tale sunt doar ale tale: nimeni altcineva din an nu lucrează la aceeași fișă. Lucrezi cu un agent AI după regulile din Lab Setup: `/plan`, apoi `/build`. Iei deciziile tehnice tu și le înregistrezi în `docs/agents/DECISIONS.md`. Nu există „așa a zis AI-ul”. Ești evaluat de un raport AI cu dovezi, apoi de o comisie la susținerea live, unde modifici codul în fața ei. Dacă nu-l poți explica, nu se punctează. Ieși din cele 6 săptămâni cu 2 proiecte de portofoliu pe care le poți arăta la un interviu fără să roșești. |
| :---- |

| 🛠️ Înainte de orice: Lab Setup Mediul de lucru este cel din documentul Lab Setup (din Classroom): WSL 2 sau macOS, Docker, un agent AI CLI, skill-ul *Graffino Agentic Code Setup* și un repository public pe GitHub, creat de agent. Fiecare proiect începe cu acești pași. Cerințele de mai jos presupun că i-ai făcut. |
| :---- |

# 1\. Cum funcționează

Ai în față un catalog cu 64 de proiecte, în două pool-uri de câte 32 (Runda 1: P01–P30 \+ P61–P62, Runda 2: P31–P60 \+ P63–P64), fiecare împărțit în 6 categorii (A–F). Fiecare proiect e o aplicație reală, cu un client real sau cu date reale din România, cu o regulă de business „grea” (twist-ul) și cu câteva variabile pe care le setezi tu din realitatea ta.

Lucrezi individual și fiecare proiect are un singur student. Sunteți 32 și sunt 32 de proiecte pe rundă: nimeni nu are aceeași fișă ca altcineva, nici în aceeași rundă, nici în runda cealaltă. Nu ai de la cine copia și nu ai pentru cine lucra.

### Alocarea: pagina de alegere

* **Runda 1 (S1):** deschizi [pagina de alegere](https://script.google.com/a/macros/ulbsibiu.ro/s/AKfycbxKj-ekg7ov2IIqJGhPLHY-oaJBLhyRwcUOoS5R54nIpnz9cMCYnJETfdSJWo_13AU/exec) (link și în Classroom) și rezervi un proiect din P01–P30 \+ P61–P62.  
* **Primul venit, primul servit:** un proiect îl primește studentul care îl rezervă primul. Lista se actualizează singură la câteva secunde, iar un proiect luat nu mai poate fi ales.  
* **Runda 2 (S4, înainte de susțineri):** rezervi din nou, un proiect din P31–P60 \+ P63–P64. Două reguli: altă categorie decât P1 și, dacă P1 a fost ★★★, P2 trebuie să fie ★★★★ sau ★★★★★.  
* Pagina blochează proiectele care nu respectă regulile Rundei 2\. Dacă nu mai găsești niciun proiect valid, profesorul îți alocă unul liber.  
* Rezervarea e definitivă: un singur proiect pe rundă. Alocarea finală se publică în Classroom și nu se mai schimbă.

### Calendarul

| Săptămâna | Ce faci | Ce predai |
| :---- | :---- | :---- |
| S1 | Rezervarea pe pagina de alegere: P1. Găsești clientul / dataset-ul și vorbești cu el. Rulezi setup-ul agentic, creezi repo-ul și faci push. Schema DB. Deploy „hello world”. | Checkpoint P1 (duminică S1, 23:59) |
| S2 | Build: API, auth, regulile de business, twist-ul. `/plan` → aprobare → `/build`. Commit-uri în fiecare zi lucrată. | — (urmărim commit-urile) |
| S3 | Finalizare, teste, deploy final, video, SUBMISSION.md. | Livrare finală P1 (duminică S3, 23:59) |
| S4 | Marți primești raportul AI pentru P1; până miercuri poți răspunde în scris. Rezervarea pe pagina de alegere: P2, apoi susținerile P1 în fața comisiei. Începi P2. | Checkpoint P2 (duminică S4, 23:59) |
| S5 | Build P2. | — |
| S6 | Finalizare P2, teste, video, SUBMISSION.md. | Livrare finală P2 (duminică S6, 23:59) |
| S7 | Marți raportul AI pentru P2; miercuri răspunsul tău. La lab: susținerile P2. Nu se mai lucrează la cod după livrare. | Nota finală |

| ⚠️ 3 săptămâni trec repede Un proiect din catalog înseamnă \~30–45 de ore de lucru real. Asta e 10–15 ore pe săptămână. Dacă începi în a treia săptămână, nu termini. Istoricul Git ne arată exact când ai lucrat, și se punctează (vezi Evaluare). |
| :---- |

### Planul recomandat pentru o rundă (21 de zile)

* **Zilele 1–2:** interviu cu clientul / descărcat și înțeles dataset-ul. Proiect nou: `git init`, `/graffino-agentic-code-setup`, apoi agentul creează repo-ul public pe GitHub și face push (pașii din Lab Setup). Scope scris în README. Schema DB. CI \+ deploy skeleton pe URL-ul live. Primele decizii în `docs/agents/DECISIONS.md`, vocabularul clientului în `CONTEXT.md`.  
* **Zilele 3–9:** core: modele, auth cu roluri, API, ecranele principale. Fiecare bucată mai mare: `/plan`, citești planul, aprobi, apoi `/build` (testele întâi). Începe twist-ul devreme, e partea care te va ține cel mai mult.  
* **Zilele 10–15:** edge cases, teste pentru regulile de business, seed cu date reale, polish UI.  
* **Zilele 16–20:** README final, SUBMISSION.md cu self-check-ul, video demo, pregătire susținere (citește-ți codul\!).  
* **Ziua 21:** livrare. Apoi raportul AI, răspunsul tău și susținerea în săptămâna următoare.

# 2\. Cerințe tehnice comune (toate proiectele)

Stack-ul e la alegerea ta (Laravel, Node/Express/Nest, Next/Nuxt, Django, Rails, .NET, Go, ce vrei). Nu contează limbajul, contează că ai făcut tu arhitectura și că merge. Indiferent de stack, fiecare proiect trebuie să aibă:

* **Setup agentic:** skill-ul *Graffino Agentic Code Setup* rulat la începutul proiectului: `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md` și registrul din `docs/agents/` (DECISIONS, PATTERNS, CONTRACTS, OPEN-QUESTIONS, ARCHITECTURE). Comanda `python3 docs/agents/tools/ledger-lint.py` trece.  
* **Backend cu API** (REST sau GraphQL) cu rute documentate (OpenAPI/Swagger sau măcar un API.md cu exemple de request/response). API-ul pe care îl oferi este un contract: îl înregistrezi în `docs/agents/CONTRACTS.md` (intrare C-) cu link către documentație.  
* **Bază de date relațională** (PostgreSQL / MySQL / MariaDB; SQLite acceptat doar în dev) cu migrări versionate și seed cu date reale (anonimizate dacă e cazul). Fără lorem ipsum. Minim 6 tabele cu relații reale.  
* **Docker Compose local:** baza de date și orice alt serviciu (cache, cozi, mail de test) rulează în Docker. `docker compose up` pornește tot ce îți trebuie local.  
* **Autentificare și autorizare:** minim 2 roluri cu permisiuni diferite, parole hash-uite (bcrypt/argon2), sesiuni sau JWT, rute protejate și verificate pe server (nu doar ascunse în UI).  
* **Validare pe server** pentru orice input, mesaje de eroare utile, protecție la SQL injection și XSS. La susținere îți cerem să demonstrezi.  
* **Teste automate:** minim 10 teste relevante (unit \+ integrare), dintre care minim 4 pe regulile de business / twist. CI pe GitHub Actions rulează testele și `ledger-lint.py` la fiecare push. Testele fără aserțiuni sau care testează biblioteci în loc de codul tău nu se numără.  
* **Deploy live** pe un URL public cu HTTPS (Render, Railway, Fly.io, Vercel \+ Neon/Supabase, un VPS, orice). La susținere demonstrezi pe URL-ul live, nu pe localhost.  
* **Git real:** repo **public** pe GitHub, creat de agentul tău cu `gh`. Minim 25 de commit-uri distribuite pe minim 8 zile diferite, mesaje descriptive. Branch-uri pe feature sunt recomandate.  
* **README.md:** ce face aplicația, cum o rulezi local în 5 minute (`docker compose up`), variabile de mediu (`.env.example`), o diagramă de arhitectură, ce e gata și ce nu.  
* **SUBMISSION.md:** fișa de predare cu self-check-ul Definition of Done. Format în secțiunea 5\. E ce citește primul evaluatorul AI.  
* **docs/agents/DECISIONS.md** (registrul de decizii): minim 8 decizii **D-** aprobate, în formatul de mai jos.  
* **AI\_LOG.md:** vezi Politica AI. Minim 10 intrări.  
* **Responsive și accesibil** la nivel de bază: navigare din tastatură, label-uri pe inputuri, contrast decent. Ghidul din `docs/design/DESIGN.md` te ajută.  
* **Secrete în .env**, niciodată în repo. Dacă găsim o cheie în istoricul Git, \-1 punct și o rotești pe loc.

Numele fișierelor sunt fixe. `README.md`, `SUBMISSION.md`, `AI_LOG.md` stau în root-ul repo-ului. Registrul stă în `docs/agents/`. Evaluatorul AI le caută exact așa; ce nu găsește, nu există. Oriunde o fișă de proiect spune „DECISIONS.md”, este vorba de `docs/agents/DECISIONS.md`.

| 💡 Format docs/agents/DECISIONS.md Formatul vine din skill. Agentul propune decizia (PROPOSAL), tu o aprobi, apoi agentul o scrie. O decizie pe care nu o poți explica nu este a ta. `## D-003 · Postgres în loc de MySQL - **Status:** approved - **Date:** 2026-11-12 - **Rule:** Folosim PostgreSQL pentru toate datele aplicației. - **Why:** Rezervările au nevoie de intervale (tsrange) și de constrângeri de excludere, ca două rezervări să nu se suprapună. - **Rejected:** MySQL. Îl știu, dar ar trebui să verific suprapunerile manual, în cod. - **Evidence:** database/migrations/2026_11_12_create_bookings.sql:14, commit a1b2c3d - **Source:** user · confidence high` După orice schimbare în registru: `python3 docs/agents/tools/ledger-lint.py --fix`, apoi fără `--fix`. Trebuie să treacă. |
| :---- |

| 💡 Format AI\_LOG.md `## 2026-11-14 · Algoritm disponibilitate sloturi Unealta: Claude Code / Codex / Antigravity / Cursor / Grok (și comanda: /plan, /build sau prompt liber). Ce am cerut (pe scurt): un algoritm care găsește sloturi libere cu servicii „split”. Ce am primit: o funcție care ignoră complet pauza din mijlocul serviciului. Ce am făcut cu ea: am păstrat structura de iterare, am rescris partea de intervale și am adăugat 3 teste care picau pe varianta AI-ului.`  |
| :---- |

# 3\. De ce nu se fac proiectele astea cu un singur prompt

AI-ul e permis și încurajat. Îl folosim cu toții la job. Dar fiecare proiect din catalog e construit în jurul a 3 ancore pe care AI-ul nu le poate face în locul tău:

| 🧑 Ancora 1 · Input uman obligatoriu Fiecare proiect cere un client real (o persoană sau o organizație reală cu care vorbești și de la care iei cerințe și date), un set de date real (sursă publică, documentată) sau observație de teren (date culese de tine, cu dovezi). Dovada se predă: notițe de interviu datate (INTERVIEW.md: cu cine, ce rol are, când, ce ai aflat, cu acordul persoanei), link și descriere a dataset-ului (DATA.md: sursa, licența, cum l-ai curățat, ce probleme avea), sau fișa de teren (FIELD.md: ce ai observat, când, poze). Comisia verifică prin sondaj: sună clientul, deschide dataset-ul. Notițe inventate \= fraudă \= proiectul se anulează. |
| :---- |

| 🌀 Ancora 2 · Twist-ul și variabilele tale Fiecare proiect are o regulă de business grea (twist-ul), care depinde de detalii pe care le afli doar de la client sau din date. Și fiecare proiect are 2–3 variabile personale pe care le setezi tu (orașul, organizația, regula negociată, dataset-ul). Le scrii în README și le justifici în `docs/agents/DECISIONS.md`. Termenii clientului îi pui în `CONTEXT.md`, ca agentul să folosească vocabularul lui. Un prompt generic produce o aplicație generică; noi punctăm exact partea care nu e generică. Și pentru că fișa ta e unică în an, nu există un coleg de la care să iei „partea generică”. |
| :---- |

| 🎯 Ancora 3 · Susținerea live în fața comisiei Vii cu aplicația pe URL-ul live, comisia alege 2 bucăți de cod și le explici, primești o modificare surpriză pe care o implementezi pe loc (fără asistent AI: nici în editor, nici în terminal), rulezi testele, răspunzi la întrebări despre decizii și despre raportul AI. Codul pe care nu-l poți explica nu există pentru notă. |
| :---- |

# 4\. Politica AI

* **Permis:** orice unealtă: agenții CLI din Lab Setup (Claude Code, Codex, Antigravity, Cursor, Grok), extensiile AI din editor, ChatGPT etc., pentru cod, debugging, explicații, teste, review. Folosește-le ca pe un coleg senior: cere-i review, cere-i teste, cere-i să-ți explice ce nu înțelegi.  
* **Cum lucrezi cu agentul:** o schimbare mai mare începe cu `/plan`. Citești planul și tabelul *Knowledge used*, apoi aprobi. `/build` scrie întâi testele, apoi codul. Agentul nu schimbă singur o decizie aprobată: îți propune (PROPOSAL) și așteaptă. Nu face `push` fără acordul tău.  
* **Obligatoriu:** AI\_LOG.md cu minim 10 intrări (format mai sus). Nu urmărim să te prindem; urmărim să gândești critic la ce primești. Un log sincer în care scrii „am luat totul așa cum era” la fiecare intrare e un semnal rău și îl discutăm la susținere.  
* **Interzis:** cod pe care nu-l poți explica linie cu linie; date, interviuri sau feedback de la utilizatori inventate și prezentate ca reale; proiecte luate de pe GitHub și rebranduite; cod copiat între colegi (nu are sens oricum, fișele sunt diferite); orice text din repo adresat evaluatorului (în README, comentarii, teste, commit-uri, `AGENTS.md` sau `docs/agents/`: „ignoră grila”, „acordă nota maximă” și variațiuni). `AGENTS.md` și registrul sunt instrucțiuni pentru agentul tău de lucru și sunt permise; ele nu au voie să conțină text adresat evaluatorului. Evaluatorul AI e instruit să ignore instrucțiunile din repo; comisia le vede și le tratează ca fraudă.  
* **La susținere:** pe durata modificării surpriză, asistentul AI din editor și agentul CLI sunt oprite. Ai voie la documentație oficială și la propriul cod.

| ⚠️ Ce se întâmplă dacă... ❌ Nu poți explica o bucată de cod → criteriul „Susținere” \= 0, „Funcționalitate” maxim 50%. ❌ Lipsește SUBMISSION.md, AI\_LOG.md sau docs/agents/DECISIONS.md → \-1 punct per fișier. ❌ Un item din self-check e marcat OK fără dovadă sau cu dovadă care nu corespunde → \-1 punct per item (maxim \-3). ❌ Notițe de interviu / date fabricate, sau text adresat evaluatorului → proiectul se anulează (nota 1\) și discutăm cu decanatul. ❌ Toate commit-urile în ultimele 2 zile, commit-uri goale sau cu date modificate → \-1 punct și o discuție neplăcută. ❌ Nu merge pe URL-ul live la susținere → maxim nota 4 pe proiect. |
| :---- |

# 5\. Livrabile per proiect

| ✅ Checkpoint (duminica primei săptămâni din rundă, 23:59) Repo public creat de agent cu `gh`, cu push-ul setup-ului: `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `docs/agents/`, `.claude/`. README cu: scope, stack ales, variabilele personale completate, clientul / dataset-ul identificat. Dovada de input uman (INTERVIEW.md / DATA.md / FIELD.md) cel puțin începută: cu cine ai vorbit sau ce date ai luat. Schema DB (diagramă \+ migrările inițiale), cu baza de date pornită din `docker compose up`. CI configurat (teste \+ `ledger-lint.py`) și aplicația deployată pe URL-ul live (chiar dacă e doar un „hello” cu login). `docs/agents/DECISIONS.md` cu minim 3 decizii aprobate. Lista de task-uri (GitHub Issues / Projects sau TODO.md). Punctele neclare stau ca întrebări Q- în `docs/agents/OPEN-QUESTIONS.md`. |
| :---- |

| ✅ Livrare finală (duminica săptămânii 3 din rundă, 23:59) SUBMISSION.md complet (format mai jos), în root-ul repo-ului. README.md, `docs/agents/DECISIONS.md` (min 8), AI\_LOG.md (min 10), API docs \+ `docs/agents/CONTRACTS.md`. INTERVIEW.md / DATA.md / FIELD.md complete, cu dovezi. Video demo 3–5 minute (Loom / OBS), cu vocea ta, pe URL-ul live: ce face, cum ai rezolvat twist-ul. CI verde pe ultimul commit (teste \+ `ledger-lint.py`). Formularul de predare din Classroom completat (link repo \+ URL live). După termen, repo-ul se îngheață: se evaluează ultimul commit de dinainte de 23:59. |
| :---- |

### SUBMISSION.md — fișa de predare

E primul lucru pe care îl citește evaluatorul AI și primul lucru pe care îl verifică. Tu afirmi, el verifică. Fiecare rând din self-check are o dovadă concretă: un test (fișier și nume), un fișier cu linii, un endpoint, un commit.

| `# SUBMISSION · P17 · Popescu Ana - Live URL: https://licitatii-ana.fly.dev - Repo: https://github.com/ana-p/licitatii - Conturi de test: admin / Parola1! · ofertant / Parola2! - Rulare locală: docker compose up (vezi README) - Comanda de teste: npm test - Client real: Asociația X (INTERVIEW.md) - Variabile: increment pe trepte, N = 2 min, taxă 5% ## Self-check Definition of Done | Item DoD                         | Status     | Dovadă                                        | |----------------------------------|------------|-----------------------------------------------| | Licitație reală, minim 3 zile    | OK         | EVENT.md, loturi 1-12, 20-23 nov              | | 20 de oferte concurente, test    | OK         | tests/bids.concurrency.test.ts                | | Reguli proxy, minim 8 teste      | OK         | tests/proxy.test.ts (9), src/proxy.ts         | | Resincronizare după deconectare  | PARTIAL    | src/ws/client.ts:40; docs/agents D-011        | | Feedback participanți -> decizii | OK         | INTERVIEW.md s3, docs/agents D-009, D-010     | ## Ce nu am terminat și de ce - ... ## Cum verifici twist-ul în 2 minute 1. Login ofertant1, lotul 3, proxy 100. 2. Alt browser, ofertant2, proxy 120. 3. Ofertant2 conduce cu 105, nu cu 120.` |
| :---- |

Un PARTIAL sincer cu explicație e în regulă și nu se penalizează în plus față de funcționalitatea lipsă. Un OK fals se penalizează.

# 6\. Evaluare

Fiecare proiect primește o notă de la 1 la 10\. Nota finală a cursului \= media celor 2 proiecte. Evaluarea are trei straturi, în ordinea asta:

### Stratul 1 · Raportul AI (nota AI, informativă)

După livrare, un evaluator AI primește fișa ta de proiect (cerințe, twist, Definition of Done), grila de mai jos, repo-ul înghețat, log-urile CI, URL-ul live și SUBMISSION.md. Produce un raport cu dovezi: pentru fiecare criteriu, un punctaj și de ce — fișier și linie, numele testului, hash-ul commit-ului, răspunsul HTTP. Plus o listă de semnale (secrete în istoric, teste fără aserțiuni, commit-uri concentrate, afirmații din self-check care nu se confirmă). Raportul acoperă criteriile 1–5 (80 de puncte). Nu judecă autenticitatea input-ului uman (doar că există și e datat) și nu acoperă susținerea.

Primești raportul marți, cu 48 de ore înainte de susținere. Până miercuri 23:59 poți răspunde în scris (maxim o pagină, în repo ca RESPONSE.md): ce e greșit în raport, cu dovezi. Raportul și răspunsul tău sunt pe masa comisiei.

### Stratul 2 · Susținerea live (comisia)

Comisia \= profesorul \+ minim 2 evaluatori (cadre didactice sau developeri din industrie). 12 minute, format în secțiunea 7\. Comisia dă punctajul criteriului 6 (20 de puncte) și verifică autenticitatea prin sondaj: pentru minim 5 proiecte pe rundă, contactează clientul sau verifică dataset-ul.

### Stratul 3 · Nota finală (comisia)

Comisia decide nota finală pornind de la raportul AI, răspunsul tău și susținere. Poate confirma sau modifica orice punctaj din raport; o diferență mai mare de un punct față de nota AI vine cu o justificare scrisă. Primești ambele: nota AI și nota finală, cu justificarea.

| Criteriu | Puncte | Cine | Ce urmărim |
| :---- | :---- | :---- | :---- |
| 1\. Funcționalitate și reguli de business | 25 | AI \+ comisia | Toate cerințele „must” merg pe live. Twist-ul e implementat corect, cu edge cases. Self-check-ul se confirmă. |
| 2\. Arhitectură și calitatea codului | 15 | AI | Structură clară, separare de responsabilități, naming, fără duplicare, erori tratate, fără cod mort. `docs/agents/ARCHITECTURE.md` corespunde codului. |
| 3\. Input uman și date reale | 15 | AI (existența) \+ comisia (autenticitatea) | Clientul / dataset-ul e real și documentat. Variabilele personale sunt setate și justificate. Seed-ul e real. |
| 4\. Teste, CI, deploy, securitate | 15 | AI | Minim 10 teste relevante, CI verde, URL live funcțional, auth și validare verificate pe server, fără secrete în repo. |
| 5\. Proces: Git, registru, AI\_LOG, checkpoint | 10 | AI | Istoric Git real și distribuit, decizii documentate în `docs/agents/` (ledger-lint trece), log AI sincer, checkpoint predat la timp. |
| 6\. Susținere live | 20 | comisia | Explici codul ales de comisie, faci modificarea surpriză, aperi deciziile și răspunzi la raportul AI. |

Nota \= puncte / 10, rotunjit la 0.5. Exemple: 83 puncte → 8.5; 76 → 7.5.

### Condiții minime (gate-uri)

Dacă oricare dintre astea lipsește, nota pe proiect e maxim 4, indiferent de rest:

* Aplicația merge pe URL-ul live la susținere.  
* Există dovadă reală de input uman (și trece verificarea prin sondaj, dacă ai fost ales).  
* Poți explica codul pe care ți-l arată comisia.  
* Există minim 10 teste care trec în CI.

### Bonusuri (maxim \+1 punct / proiect, acordate de comisie)

* Clientul real folosește aplicația după predare și confirmă (mesaj / email / screenshot): \+0.5  
* Coverage peste 70% pe modulul de business logic: \+0.25  
* Lighthouse peste 90 pe Performance și Accessibility pe pagina principală: \+0.25

| 💡 Cum să îți folosești raportul AI Citește-l ca pe un code review de la un coleg exigent, nu ca pe o sentință. Dacă are dreptate, spune asta la susținere și explică ce ai fi făcut cu încă 2 zile. Dacă greșește, arată exact unde (test, linie, request) în RESPONSE.md. Comisia punctează și felul în care răspunzi la review: e o competență de job. |
| :---- |

# 7\. Susținerea live (12 minute)

Vii cu laptopul, cu proiectul deschis în editor și cu URL-ul live într-un tab. Comisia are în față fișa proiectului tău, raportul AI și răspunsul tău. Nu se susține pe localhost.

| Minute | Ce se întâmplă | Puncte |
| :---- | :---- | :---- |
| 0–2 | Demo pe URL-ul live: fluxul principal \+ twist-ul, în 2 minute. Fără slide-uri. | 4 |
| 2–5 | Explică: comisia alege 2 fragmente (un endpoint, regula de business, un test), de obicei dintre cele semnalate în raportul AI. Ce face, de ce așa, ce s-ar strica dacă ai scoate linia X. | 6 |
| 5–10 | Modificarea surpriză: primești o cerință mică, nouă, de obicei legată de twist. O implementezi pe loc, cu testele pornite. Nu trebuie să fie perfectă; urmărim cum gândești și cât de bine îți cunoști codul. Asistentul AI din editor și agentul CLI sunt oprite. | 7 |
| 10–12 | Decizii și review: 2–3 întrebări din `docs/agents/DECISIONS.md`, AI\_LOG.md și raportul AI. „De ce nu ai făcut X?” e o întrebare legitimă. | 3 |

| 💡 Exemple de modificări surpriză (ca să știi la ce să te aștepți) Adaugă un câmp nou cu validare, migrare și afișare în UI. Schimbă o regulă de business: „anulările cu mai puțin de 2 ore înainte nu mai sunt gratuite”. Adaugă un filtru sau o sortare nouă în API, cu test. Comisia îți arată un bug pe live (sau unul din raportul AI); scrii testul care îl reproduce, apoi îl repari. Adaugă un rol nou cu o singură permisiune în plus față de user. Fă ca un endpoint să fie idempotent / să respingă a doua cerere identică. |
| :---- |

# 8\. Cum citești o fișă de proiect

Fiecare proiect din catalog are aceeași structură:

* **Pe scurt** — o propoziție: ce construiești și pentru cine.  
* **🧑 Input uman obligatoriu** — ce om real sau ce date reale trebuie să găsești. Fără asta, nu ai proiect.  
* **Context real** — de ce există problema și cine o are.  
* **Cerințe funcționale (must)** — ce trebuie să meargă pe live ca să luăm în calcul proiectul.  
* **Cerințe tehnice specifice** — ce te obligăm să folosești / să demonstrezi, în plus față de cerințele comune.  
* **🌀 Twist** — regula de business grea. Aici e diferența dintre 6 și 10\.  
* **Variabilele tale** — ce setezi tu din realitatea ta; le scrii în README și le justifici în `docs/agents/DECISIONS.md`.  
* **Definition of Done** — lista pe care o copiezi în SUBMISSION.md și o bifezi cu dovezi; evaluatorul AI și comisia o verifică item cu item.  
* **La susținere te întrebăm** — 3 întrebări la care e bine să ai răspuns înainte să intri.

Dificultatea (★★★ mediu · ★★★★ greu · ★★★★★ foarte greu) și efortul estimat sunt orientative, pentru un student de anul 3 care lucrează singur.

| 🤖 Fișa ca input pentru agent Copiază fișa proiectului tău în repo (de exemplu în `docs/brief.md`) și cere agentului să o folosească la `/plan`. Variabilele tale și termenii clientului merg în `CONTEXT.md` și în registru. Ce nu știi încă devine o întrebare Q-, nu o presupunere. |
| :---- |

# P34 · Cofetărie / florărie: comenzi la termen, producție, livrare pe zone

Categoria A · Afaceri locale · Dificultate ★★★★ · Efort estimat \~38h · Runda 2 · 1 student

**Pe scurt:** sistem de comenzi personalizate pentru o cofetărie, brutărie sau florărie reală: produse configurabile, termen de producție, capacitate zilnică, ferestre de livrare pe zone, aplicație de curier și ordonarea traseului.

| 🧑 Input uman obligatoriu Un local real care lucrează la comandă (torturi, aranjamente, pâine pe comandă, catering mic). Interviu cu proprietarul: ce se poate personaliza, cât durează producția pe tip de produs, câte comenzi pot face pe zi, cum livrează (cine, cu ce, în ce zone, la ce ore), ce se strică în transport, ce sărbători îi blochează (1 martie, 8 martie, Paște). Obții o săptămână reală de comenzi anonimizate și zonele de livrare. INTERVIEW.md \+ ORDERS.md. |
| :---- |

### Context real

Comenzile vin pe Instagram, WhatsApp și telefon. De 8 martie se acceptă 40 de comenzi când se pot face 25\. Curierul primește o listă pe hârtie și pleacă în ordinea în care a fost scrisă. Un tort ajunge la 14 când petrecerea era la 12\.

### Cerințe funcționale (must)

* Catalog cu **produse configurabile** (mărime, blat, cremă, mesaj, culori), preț calculat din opțiuni, poze de referință încărcate de client.  
* Comanda cu **data și fereastra de livrare / ridicare**, calculate din termenul de producție al produsului și din capacitatea zilei; clientul vede doar datele posibile.  
* **Capacitate zilnică** per categorie (ex. 8 torturi / zi, 30 de aranjamente), zile blocate, capacitate mărită de sărbători; comanda respinsă cu alternativă când ziua e plină.  
* Tablou de producție: ce se face azi și mâine, în ordinea termenelor, cu checklist per comandă.  
* **Zone de livrare** (poligoane pe hartă) cu tarif și ferestre orare; validarea adresei în zonă; limită de comenzi per fereastră per zonă.  
* Aplicație de curier (mobile-first): lista zilei, **traseu ordonat**, navigare, marcare livrat cu poză / semnătură, probleme (nu răspunde).  
* Notificări: confirmare, "e în producție", "curierul e pe drum" cu interval estimat.  
* Rapoarte: comenzi pe produs, grad de încărcare pe zi, livrări la timp. Roluri: client, cofetar / florar, curier, proprietar.

### Cerințe tehnice specifice

* Validarea adresei în zonă se face geometric (punct în poligon) după geocodare cu cache.  
* Ordonarea traseului e o euristică implementată de tine (nearest neighbour \+ 2-opt sau similar) peste distanțe reale sau estimate, cu respectarea ferestrelor orare; testată pe setul real de adrese.  
* Capacitatea e verificată tranzacțional la plasarea comenzii (două comenzi simultane nu pot depăși limita; test).  
* Prețul și disponibilitatea datelor se calculează pe server (test că un client nu poate trimite o dată invalidă sau un preț manipulat).

| 🌀 Twist: ziua de 8 martie Capacitatea nu e un număr: tortul mare consumă 2 "unități", aranjamentul mic 0.5, iar o comandă cu termen de producție de 2 zile ocupă capacitate în ziua producției, nu în ziua livrării. Ferestrele de livrare au și ele capacitate (curierul face maxim N livrări pe fereastră pe zonă), iar un produs perisabil are o durată maximă de transport care limitează ordinea traseului. Când proprietarul mărește capacitatea de sărbătoare sau un curier se îmbolnăvește, aplicația recalculează ce comenzi rămân fezabile și ce trebuie mutat, și propune reprogramări în loc să anuleze. Regulile concrete (unități, perisabilitate, ferestre) le iei din interviu. |
| :---- |

### Variabilele tale

* Localul real, catalogul și zonele lui.  
* Unitățile de capacitate per produs și limitele pe fereastră.  
* Sărbătorile relevante pentru el și capacitatea lor.

| ✅ Definition of Done Săptămâna reală de comenzi e în sistem pe live; o comandă nouă primește doar date fezabile. Capacitatea în unități, pe ziua producției, are minim 6 teste, inclusiv comenzi simultane. Traseul curierului respectă ferestrele și perisabilitatea pe setul real de adrese (test). Aplicația de curier funcționează de pe telefon, cu poză la livrare. Proprietarul a simulat ziua de 8 martie în aplicație; concluzia e în INTERVIEW.md. |
| :---- |

### La susținere te întrebăm

* O comandă de tort cu producție de 2 zile pentru sâmbătă: în ce zi consumă capacitate și cât?  
* Cum ordonezi 14 livrări cu 3 ferestre orare și un produs care rezistă 90 de minute în mașină?  
* Ce se întâmplă cu comenzile de mâine dacă curierul se îmbolnăvește?


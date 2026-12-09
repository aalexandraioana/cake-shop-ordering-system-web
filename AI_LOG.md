# AI_LOG · P34 · Cofetărie

## 2026-12-05 · Restrângerea catalogului la P34
Unealta: Claude Code (prompt liber).
Ce am cerut: din `catalog-de-proiecte-web.md` doar criteriile generale și fișa P34; din ghidul de Laborator 2 doar ce ține de felul în care lucrăm.
Ce am primit: catalogul scurtat (secțiunile generale 1–8 și fișa P34 întreagă), ghidul curățat de detaliile care nu sunt de interes pentru realizarea proiectului.
Ce am făcut cu ea: am păstrat ambele fișiere și am cerut redenumirea ghidului în `updated-work-guide.md`.

## 2026-12-05 · Alegerea stack-ului
Unealta: Claude Code (prompt liber).
Ce am cerut: dacă un backend Laravel cu un frontend React se potrivește, apoi alternativele, explicate.
Ce am primit: de ce se potrivește (API REST documentat, Sanctum, tranzacții cu `lockForUpdate()` pentru capacitate, cozi și scheduler), apoi comparația cu Laravel + Inertia, Laravel + Livewire, NestJS / Express + React, Next.js, Django și ASP.NET Core.
Ce am făcut cu ea: am rămas la propunerea mea inițială, API Laravel + SPA React (D-001).

## 2026-12-05 · Baza de date și găzduirea
Unealta: Claude Code (/plan).
Ce am cerut: un plan pentru scheletul proiectului, după ce am ales eu baza de date și hosting-ul.
Ce am primit: planul scheletului (backend, frontend, Docker local, CI, deploy).
Ce am făcut cu ea: am ales PostgreSQL fără PostGIS, pentru a limita dependințele (D-002), și un VM Azure (D-003); am cerut ca planul să fie împărțit în planuri mai mici.

## 2026-12-05 · Un domeniu sau două, pentru securitate
Unealta: Claude Code (prompt liber, în timpul /plan).
Ce am cerut: dacă două domenii separate pentru frontend și API n-ar fi mai sigure.
Ce am primit: explicația că aici un singur domeniu e mai sigur: cookie-ul de sesiune poate fi `SameSite=Lax`, nu e nevoie de CORS sau de cookie-uri cross-site, iar ambele părți sunt codul nostru.
Ce am făcut cu ea: am acceptat argumentul; a devenit D-004 (sesiuni Sanctum pe un domeniu, bcrypt).

## 2026-12-05 / 2026-12-06 · Planurile 1–4: backend, autentificare, frontend
Unealta: Claude Code (/plan, /build).
Ce am cerut: planurile pentru checkpoint, unul câte unul.
Ce am primit: planuri cu testele întâi, codul, CI verde și câte un PR pentru fiecare.
Ce am făcut cu ea: le-am aprobat pe rând; la planul 3 am confirmat un singur rol per utilizator momentan (interviul a arătat că proprietarul se ocupă și de partea de cofetărie); la planul 4 am cerut interfața în română și engleză, cu buton de schimbare (D-005).

## 2026-12-06 · Build de producție și deploy automat (planurile 5a, 5b)
Unealta: Claude Code (/plan, /build).
Ce am cerut: imaginile de producție, testul de smoke și deploy-ul automat pe VM.
Ce am primit: stack-ul de producție verificat în CI, workflow-ul de deploy cu o cheie care poate rula doar `deploy.sh`.
Ce am făcut cu ea: am ales imaginile publice și numele cloudapp; nu am înțeles ce înseamnă „GitHub production environment” și am cerut explicații înainte să aprob.

## 2026-12-06 · Crearea VM-ului
Unealta: Claude Code (prompt liber, cu capturi de ecran din portal).
Ce am cerut: ajutor la crearea VM-ului; mărimea B1s nu apărea în nicio regiune.
Ce am primit: regiuni de încercat și `Standard_B2ats_v2` ca alternativă; apoi de ce avertismentul pentru portul 22 e de așteptat și de ce e totuși sigur (doar chei SSH).
Ce am făcut cu ea: am încercat Sweden Central, B1s tot nu mergea, am luat B2ats_v2 și am cerut diferența față de B1s; am ales eu numele DNS (`cake-shop-ordering`).

## 2026-12-06 · Verificarea checkpoint-ului
Unealta: Claude Code (prompt liber).
Ce am cerut: dacă checkpoint-ul de azi e îndeplinit.
Ce am primit: un răspuns greșit: agentul citise doar tabelul calendarului și ratase tabelul de gate-uri, unde deploy-ul pe URL live era termen pe 6 decembrie.
Ce am făcut cu ea: am observat eu lipsa și am întrebat; agentul a recunoscut greșeala și a refăcut lista (gate-urile A și B, făcute în aceeași zi).

## 2026-12-06 · Paleta și primele mock-uri
Unealta: Claude Code (prompt liber).
Ce am cerut: o direcție vizuală din ce a cerut cofetăria (premium, elegant, vernil, salvie, auriu, bej).
Ce am primit: o paletă verificată la contrast, în light și dark, apoi mock-urile pentru login și catalog.
Ce am făcut cu ea: am aprobat culorile, dar am respins designul de două ori și am cerut ca agentul să se documenteze întâi pe trei site-uri/template-uri alese de mine (Nutmeg & Ginger, Affans Bakery, Angeline Cakes).

## 2026-12-06 · Direcția „classic boutique”, grafică și animații
Unealta: Claude Code (prompt liber).
Ce am cerut: un design pornit de la site-urile de referință, apoi elemente grafice și animații.
Ce am primit: direcția classic boutique (titluri serif cu majuscule, un cuvânt în script, linii aurii), apoi crenguțe de salvie și iconițe aurii, desenate pentru aplicație.
Ce am făcut cu ea: am cerut mai mult spațiu sub cuvântul în script și am respins frunzele ca nepotrivite pentru o cofetărie; am primit un tort pe suport, desenat în linii; am observat că literele „g” erau tăiate de animație și am cerut corectura.

## 2026-12-07 · Serviciul de hărți
Unealta: Claude Code (prompt liber).
Ce am cerut: n-am știut ce serviciu de hărți să aleg.
Ce am primit: recomandarea OpenStreetMap (gratuit, fără cheie API, distanțe estimate, cache pentru geocodare) față de Google Maps (mai precis pe adrese din România, dar cu cont de facturare și cheie secretă).
Ce am făcut cu ea: am ales OpenStreetMap (D-007); am decis tot eu notificările pe email (D-013).

## 2026-12-07 · Mock-ul de comandă și regulile de design
Unealta: Claude Code (prompt liber).
Ce am cerut: să continuăm designul cu datele din interviu.
Ce am primit: categoriile reale în catalog, un mock nou pentru comanda de tort și două culori corectate la contrast.
Ce am făcut cu ea: am aprobat designul și propunerea de tokenuri pentru DESIGN.md.

## 2026-12-07 · Login-ul în designul aprobat
Unealta: Claude Code (/plan, /build).
Ce am cerut: să folosim designul aprobat în aplicație.
Ce am primit: un plan cu trei alegeri: fonturi din pachete npm sau fișiere puse manual, temă după setarea dispozitivului sau mereu light, numele cofetăriei sau caseta „Logo”.
Ce am făcut cu ea: am ales fonturile din pachete (D-015), tema după dispozitiv (D-016) și numele cofetăriei ca text; am aprobat planul. Testele s-au scris întâi; unul dintre testele noi ale agentului era greșit (aștepta numele cofetăriei o singură dată, iar mock-ul îl arată de două ori) și a fost corectat înainte să treacă. Am aprobat push-ul și merge-ul (#10, #11); deploy-ul a trecut cu 23 PASS, 0 FAIL.

## 2026-12-07 · Mock-ul listei de producție
Unealta: Claude Code (prompt liber).
Ce am cerut: o schiță pentru lista de producție cu comenzile de azi și mâine, capacitatea pe categorii și elementele fiecărei comenzi.
Ce am primit: o primă variantă care amesteca componentele produsului cu observațiile și cu eventualele poze de inspirație, urmată de o variantă revizuită în care checklist-ul conține strict ce trebuie produs, iar observațiile și pozele sunt separate într-un bloc distinct.
Ce am făcut cu ea: am aprobat varianta revizuită.

## 2026-12-08 · Mock-ul de curier și fluxul de probleme la livrare (D-017)
Unealta: Claude Code (prompt liber).
Ce am cerut: schițarea fluxului pentru curier (traseu ordonat, navigare în aplicația de hărți, confirmare cu poză, raportare problemă) și clarificarea pașilor următori atunci când apare o problemă la livrare.
Ce am primit: mock-ul interfeței pentru curier și formalizarea răspunsului meu la Q-019 drept decizia D-017 (livrarea este marcată neonorată, clientul primește email și poate ridica comanda în aceeași zi, altfel comanda se încheie, iar proprietarul nu este notificat).
Ce am făcut cu ea: am aprobat mock-ul.

## 2026-12-08 · Mock-ul calendarului proprietarului
Unealta: Claude Code (prompt liber).
Ce am cerut: o schiță pentru calendarul proprietarului (capacitate zilnică, zile aglomerate și zile libere, zile fără livrări, propuneri de reprogramare) și clarificarea modului de trimitere a reprogramărilor și a programului de 1 și 8 Martie 2027.
Ce am primit: draft-ul calendarului și înregistrarea deciziilorș proprietarul revizuiește și trimite fiecare propunere de reprogramare (clientul acceptă sau alege altă dată), iar pe 1 și 8 Martie 2027 (luni) cofetăria rămâne închisă, simularea rulând duminică, 7 Martie.
Ce am făcut cu ea: am păstrat mock-ul în stadiu de draft pentru revizuire ulterioară.

## 2026-12-09 · Verificarea INTERVIEW.md, actualizarea README.md și alinierea vocabularului
Unealta: Claude Code (prompt liber).
Ce am cerut: verificarea concordanței dintre `INTERVIEW.md`, `AI_LOG.md` și registrul de decizii, crearea `README.md` în engleză și actualizarea termenilor din `CONTEXT.md` și `ARCHITECTURE.md`.
Ce am primit:
- rezolvarea neconcordanțelor: păstrarea limitei de 10 livrări pe interval (D-011), stabilirea tarifului de 35 lei pentru design special pe torturile standard, aprobarea avertismentului lângă poza de inspirație și actualizarea referințelor din registru către `INTERVIEW.md`;
- `README.md` redactat în engleză;
- `CONTEXT.md` și `ARCHITECTURE.md` curățate de valorile-exemplu din enunț (opțiuni de blat/cremă, „tort mare = 2 unități”, zone cu taxă), păstrând „sees reports” la Owner și stabilind termenul „closed day” / „zi liberă”.
Ce am făcut cu ea: am validat modificările de vocabular, am confirmat termenul „zi liberă” și am lăsat propunerile noi pentru decizii în așteptare.
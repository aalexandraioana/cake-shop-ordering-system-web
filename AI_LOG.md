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
Ce am primit: draft-ul calendarului și înregistrarea deciziilor: proprietarul revizuiește și trimite fiecare propunere de reprogramare (clientul acceptă sau alege altă dată), iar pe 1 și 8 Martie 2027 (luni) cofetăria rămâne închisă, simularea rulând duminică, 7 Martie.
Ce am făcut cu ea: am păstrat mock-ul în stadiu de draft pentru revizuire ulterioară.

## 2026-12-09 · Verificarea INTERVIEW.md, actualizarea README.md și alinierea vocabularului
Unealta: Claude Code (prompt liber).
Ce am cerut: verificarea concordanței dintre `INTERVIEW.md`, `AI_LOG.md` și registrul de decizii, crearea `README.md` în engleză și actualizarea termenilor din `CONTEXT.md` și `ARCHITECTURE.md`.
Ce am primit:
- rezolvarea neconcordanțelor: păstrarea limitei de 10 livrări pe interval (D-011), stabilirea tarifului de 35 lei pentru design special pe torturile standard, aprobarea avertismentului lângă poza de inspirație și actualizarea referințelor din registru către `INTERVIEW.md`;
- `README.md` redactat în engleză;
- `CONTEXT.md` și `ARCHITECTURE.md` curățate de valorile-exemplu din enunț (opțiuni de blat/cremă, „tort mare = 2 unități”, zone cu taxă), păstrând „sees reports” la Owner și stabilind termenul „closed day” / „zi liberă”.
Ce am făcut cu ea: am validat modificările de vocabular, am confirmat termenul „zi liberă” și am lăsat propunerile noi pentru decizii în așteptare.

## 2026-12-10 · Termenul de preaviz și calendarul (D-008)
Unealta: Claude Code (prompt liber).
Ce am cerut: zilele închise și termenele de preaviz să poată fi configurate de proprietar.
Ce am primit: marcarea zilelor pe dată sau pe perioadă, termene de preaviz configurabile și câteva întrebări despre cazurile speciale.
Ce am făcut cu ea: am ales o singură valoare pentru toate zilele aglomerate (4 zile, față de 2 în mod normal), iar Paștele urmează aceeași regulă. Una dintre întrebări am respins-o ca inutilă: preavizul se verifică doar în momentul comenzii. Claude a fost de acord și a renunțat la ea. 

## 2026-12-10 · Cum funcționează comenzile (D-018)
Unealta: Claude Code (prompt liber).
Ce am cerut: stabilirea regulilor de comandă.
Ce am primit: recomandările: mai multe produse într-o comandă, cont obligatoriu, fără plată online, modificări până în ziua dinainte. Apoi pagina tortului redesenată și un mock pentru finalizarea comenzii.
Ce am făcut cu ea: am aprobat regulile. În mock am schimbat un singur lucru, textul butonului, din „Scoate” în „Elimină”. 

## 2026-12-10 · Telefonul și vârsta (D-021)
Unealta: Claude Code (prompt liber).
Ce am cerut: data nașterii și o vârstă minimă de 16 ani.
Ce am primit: sugestia ca telefonul să fie păstrat în cont și, pentru vârstă, o bifă în locul datei nașterii, cu explicația că așa se salvează mai puține date personale.
Ce am făcut cu ea: am refuzat telefonul în cont și l-am mutat pe fiecare comandă. La vârstă m-am răzgândit: am renunțat la data nașterii și am ales bifa, pentru că aveam nevoie doar să știu că persoana are peste 16 ani. Limita este că bifa e o declarație a clientului, nu o verificare.

## 2026-12-10 · Tabelul cerințelor
Unealta: Claude Code (prompt liber).
Ce am cerut: o evidență a cerințelor cursului.
Ce am primit: `docs/REQUIREMENTS.md`, unde fiecare cerință are status, codul care o acoperă și testul.
Ce am făcut cu ea: l-am aprobat și am cerut o notă care spune că înlocuiește `TODO.md`, ca să fie clar care dintre ele este lista de sarcini valabilă.

## 2026-12-10 · Planul aplicației, împărțit în 19
Unealta: Claude Code (/plan).
Ce am cerut: un plan pentru toată aplicația.
Ce am primit: un singur plan mare, apoi, la cererea mea, 19 planuri mai mici și 7 întrebări.
Ce am făcut cu ea: am refuzat prima versiune pentru că era prea mare și am cerut să fie împărțită. Am stabilit ținta de 23 decembrie și am răspuns la întrebări: adresa magazinului, 60 de zile ca termen maxim pentru comenzi, ora 10:00 ca oră la care clienții primesc automat e-mail referitor la producția comenzii plasate (cu o zi înainte de termenul comenzii), 25 km/h ca viteza medie de transport pentru calculul rutei, Brevo pentru emailuri, iar la reprogramare se mută ultimele comenzi plasate. 

## 2026-12-10 · Controlul asupra implementării
Unealta: Claude Code (prompt liber).
Ce am cerut: aprobasem doar planul 1.
Ce am primit: Claude a început imediat să scrie cod, fără să mă mai întrebe.
Ce am făcut cu ea: l-am oprit și i-am cerut să nu înceapă implementarea fără aprobarea mea explicită. Pentru mine, a aproba un plan și a porni implementarea sunt două decizii diferite. De atunci mi se cere acordul separat pentru fiecare.

## 2026-12-10 · Produse și emailuri doar în română (D-030)
Unealta: Claude Code (prompt liber).
Ce am cerut: dacă textele produselor pot fi traduse automat.
Ce am primit: variantele DeepL, Azure Translator sau engleza scrisă de mână.
Ce am făcut cu ea: am întrebat despre DeepL, apoi am căutat singură Azure Translator și am trimis o captură de ecran (practic, translatorul nu era o opțiune inclusă disponibilă pentru contul meu). După ce am văzut opțiunile, am scos traducerea din scope-ul proiectului, deci produsele și emailurile rămân doar în română. 

## 2026-12-10 · CI roșu din cauza alertelor de securitate (D-031)
Unealta: Claude Code (prompt liber).
Ce am cerut: să înțeleg de ce pică CI-ul și cum se rezolvă.
Ce am primit: o primă explicație pe care nu am înțeles-o, apoi una mai simplă: șase alerte erau reale și se rezolvau prin actualizarea Laravel, iar două aveau intervale de versiuni greșite și blocau toate versiunile de Laravel 13.
Ce am făcut cu ea: nu am aprobat nimic până nu am înțeles problema și am cerut explicația mai simplă. Apoi am ales actualizarea pentru cele șase și ignorarea doar a celor două greșite. Verificarea de securitate rămâne activă, deci o alertă nouă va face în continuare CI-ul roșu.

## 2026-12-10 · Review pe modelul de date (PR #21)
Unealta: Claude Code (trei agenți de review: performanță, securitate, SEO).
Ce am cerut: verificarea celor 13 tabele deja construite.
Ce am primit: o listă de probleme, printre care indecși lipsă și câmpuri care puteau fi completate direct din datele trimise de utilizator.
Ce am făcut cu ea: am aprobat cinci corecturi. Pentru propunerile de reprogramare și pentru rute am ales ca modelele să refuze orice completare directă. Când un test a picat, nu am înțeles din prima de ce, așa că am cerut încă o explicație înainte să permit modificarea.

## 2026-12-13 · Capacitatea și comenzile simultane (PR #22)
Unealta: Claude Code (prompt liber).
Ce am cerut: două comenzi trimise în același timp să nu poată depăși capacitatea unei zile.
Ce am primit: o listă de presupuneri de confirmat, apoi codul: plasarea unei comenzi blochează ziua de producție. Un test pornește două procese reale care concurează pentru ultimul tort și reușește exact unul.
Ce am făcut cu ea: am confirmat presupunerile și am aprobat implementarea, fără să schimb nimic.

## 2026-12-13 · Zonele de livrare și Păltiniș (D-033)
Unealta: Claude Code (prompt liber).
Ce am cerut: zone de livrare formate din unități administrative întregi, cu satele incluse.
Ce am primit: trei limite administrative propuse spre descărcare. Limita Sibiului avea și o parte separată, la munte (Păltiniș).
Ce am făcut cu ea: am confirmat cele trei limite înainte de descărcare. Când a apărut partea de la munte, am refuzat-o și am aprobat corectura, care a schimbat codul și testele. Regula aleasă de mine, unitatea întreagă, a avut deci nevoie de o excepție. 

## 2026-12-14 · Meniuri și pagini pe roluri (D-035)
Unealta: Claude Code (/plan).
Ce am cerut: meniurile și paginile pentru fiecare rol; am furnizat eu logo-ul.
Ce am primit: recomandările ca vizitatorii să poată răsfoi fără cont și ca paginile neconstruite să afișeze „în pregătire”, apoi implementarea. Capturile de ecran au arătat că meniul de pe telefon nu avea margini, o greșeală care exista și în mock.
Ce am făcut cu ea: am acceptat recomandările, nu au fost ideile mele. Marginile au fost corectate. 

## 2026-12-14 · Înregistrarea și parola (D-036)
Unealta: Claude Code (/plan, /build).
Ce am cerut: paginile de înregistrare și autentificare.
Ce am primit: recomandarea ca parola să aibă doar minimum 8 caractere, cât cere și Laravel implicit.
Ce am făcut cu ea: am refuzat recomandarea și am cerut o regulă mai strictă: 8 caractere, literă mică, literă mare, cifră și simbol. Am ales o regulă mai strictă pentru întărirea securității. Am cerut și logo-ul pe ambele pagini. Rolul unui cont nou este mereu client, chiar dacă cineva trimite alt rol în cerere.

## 2026-12-14 · Unde stă poza de referință (D-037)
Unealta: Claude Code (/plan, /build).
Ce am cerut: planul 6, din care face parte și poza de referință.
Ce am primit: propunerea ca poza să stea în browser până la trimiterea comenzii, în loc să fie încărcată mai devreme pe server.
Ce am făcut cu ea: am aprobat-o odată cu planul 6, fără modificări. Nu am discutat atunci și urmările: review-ul de a doua zi a arătat că pozele rămâneau în browser după logout și că un buton se bloca atunci când spațiul browserului era plin. 

## 2026-12-15 · Review pe catalog (PR #26)
Unealta: Claude Code (aceiași trei agenți de review: performanță, securitate, SEO).
Ce am cerut: același tip de review ca la modelul de date.
Ce am primit: o eroare 500 la un număr de produs foarte mare, estimări care puteau apărea lângă opțiunile greșite, un buton blocat când spațiul browserului era plin și, la securitate, coșul și pozele care rămâneau după logout.
Ce am făcut cu ea: am aprobat corecturile și golirea coșului, cu tot cu poze, la logout. Altfel, cine folosea același browser după aceea le-ar fi putut vedea. Am repetat review-ul pentru că la PR #21 găsise probleme reale, iar două dintre cele de acum veneau din decizia privind poza, pe care o aprobasem fără modificări.

## 2026-12-16 · Stocarea pozelor în producție (D-039)
Unealta: Claude Code (/plan).
Ce am cerut: planul 7, stocarea pozelor încărcate.
Ce am primit: constatarea că în producție pozele nu aveau un loc permanent, deci fiecare deploy le-ar fi șters, și propunerea unui volum pe VM.
Ce am făcut cu ea: înainte să aprob, am întrebat dacă am nevoie de un serviciu de stocare a pozelor și de Cloudflare. După răspuns am aprobat volumul pe VM. 

## 2026-12-16 · Mock-ul paginii „Produse”
Unealta: Claude Code (prompt liber).
Ce am cerut: mock-ul înainte de restul implementării.
Ce am primit: un mock deja corectat. Claude găsise și reparase cinci probleme înainte să mi-l arate, printre care un buton „Salvează” la care se ajungea doar derulând până jos.
Ce am făcut cu ea: l-am aprobat fără modificări. Problemele nu le-am găsit eu; contribuția mea a fost să cer mock-ul întâi, ca să văd pagina înainte să fie construită. 
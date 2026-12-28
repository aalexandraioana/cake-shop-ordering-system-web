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

## 2026-12-16 · Verificarea adresei (plan 8, D-040, PR #28)
Unealta: Claude Code (/plan, /build, apoi review pe PR).
Ce am cerut: planul 8, verificarea adresei de livrare.
Ce am primit: o căutare a adresei prin OpenStreetMap, apoi corecturile găsite la review.
Ce am făcut cu ea: am acceptat verificarea, dar am limitat-o la stradă și localitate. Nu se verifică numărul casei din motive de securitate. 

## 2026-12-16 · Plasarea comenzii, partea de server (plan 9a, D-037, PR #29)
Unealta: Claude Code (/plan, /build, apoi review pe PR).
Ce am cerut: planul 9, plasarea unei comenzi.
Ce am primit: partea de server: pozele de referință sunt micșorate și păstrate private. După review au urmat corecturile.
Ce am făcut cu ea: am aprobat-o. Planul a fost împărțit în partea de server (9a) și partea de ecran. Împărțirea am cerut-o eu, deoarece planurile aveau dimensiunea L și nu voi trimite spre /build decât planuri de dimensiuni mici sau medii.
 
## 2026-12-20 · Stările finalizării comenzii
Unealta: Claude Code (prompt liber).
Ce am cerut: o listă a stărilor prin care trece finalizarea comenzii, cu capturi de ecran.
Ce am primit: 17 stări, plus editarea unui tort deja pus în comandă.
Ce am făcut cu ea: le-am aprobat pe toate, fără modificări. Am deschis mock-ul, stările mi s-au părut bine gândite și detaliate.
 
## 2026-12-20 · Împărțirea planului 9b
Unealta: Claude Code (/plan).
Ce am cerut: împărțirea planului 9b în două, apoi și a lui 9c în două.
Ce am primit: planurile 9b, 9c și 9d și o alegere despre pagina `/comanda`. În 9b sunt 19 teste noi: 17 au picat la început, iar 2 au trecut de la început, pentru că verifică doar că pagina obișnuită a tortului funcționează în continuare.
Ce am făcut cu ea: am cerut eu împărțirile. La `/comanda` am acceptat recomandarea lui Claude: pagina rămâne „în pregătire” până la 9d.
 
## 2026-12-20 · Textul din calendar pentru zilele pline (D-041)
Unealta: Claude Code (/plan).
Ce am cerut: nimic separat; a venit odată cu planul 9b.
Ce am primit: propunerea ca un interval de livrare plin să afișeze „fără livrare”, nu „închis”, pentru că ridicarea din magazin poate fi încă posibilă.
Ce am făcut cu ea: am aprobat-o așa cum a fost propusă, fiind de acord cu logica acesteia.
 
## 2026-12-20 · Prețul pe cutie (plan 9c)
Unealta: Claude Code (/plan).
Ce am cerut: planul 9c.
Ce am primit: semnalarea că mock-ul aprobat de mine afișa un preț pe cutie, pe care serverul nu îl trimite.
Ce am făcut cu ea: am ales să se afișeze prețul pe 100 g și greutatea cutiei. Mock-ul pe care îl aprobasem contrazicea regula stabilită chiar de mine la D-032, că și cutiile se vând la 100 g, iar eu nu observasem.
 
## 2026-12-20 · CI roșu pe PR #30
Unealta: Claude Code (prompt liber).
Ce am cerut: doar trimiterea codului și deschiderea PR-ului.
Ce am primit: o alertă nouă de securitate pentru pachetul guzzle. Claude a actualizat pachetul fără să mă întrebe.
Ce am făcut cu ea: încă nimic, PR-ul este deschis. Actualizarea a fost o modificare pe care nu am cerut-o, deși la 10 decembrie stabilisem ca implementarea să nu înceapă fără acordul meu. 

## 2026-12-21 · Trimiterea comenzii (plan 9d, PR #32)
Unealta: Claude Code (/plan).
Ce am cerut: planul 9d, trimiterea comenzii, și unirea PR-ului.
Ce am primit: implementarea și o întrebare înainte de a modifica un test existent, care se aștepta încă la vechea pagină „în pregătire”.
Ce am făcut cu ea: am spus să se facă merge chiar dacă meniul din producție era încă gol. Am fost de acord cu schimbarea testului, pentru că pagina „în pregătire” urma oricum să dispară la 9d. Mi-a fost util că unealta a întrebat, în loc să schimbe singură un test care pica.
 
## 2026-12-21 · Panoul de producție (plan 13, PR #33)
Unealta: Claude Code (/plan).
Ce am cerut: planul 13, panoul de producție pentru proprietar.
Ce am primit: propunerea panoului și butonul „Anulează”.
Ce am făcut cu ea: înainte să continui, m-am oprit și am întrebat ce era planul 10, pentru că nu îmi aminteam. Apoi am hotărât eu ce vede proprietarul la fiecare ridicare: numărul comenzii, numele, emailul, telefonul și produsele. Am aprobat și butonul „Anulează”. 
 
## 2026-12-21 · „Comenzile mele”: regulile (plan 11)
Unealta: Claude Code (/plan).
Ce am cerut: regulile pentru pagina în care clientul își vede și își modifică comenzile.
Ce am primit: patru recomandări: termenul până la care se poate modifica o comandă, momentul în care data se verifică din nou, păstrarea prețurilor de la plasarea comenzii și lipsa unei opțiuni de anulare a unei modificări (undo).
Ce am făcut cu ea: le-am acceptat pe toate patru, fără modificări. Cel mai mult m-am gândit la momentul în care data se verifică din nou. 
 
## 2026-12-21 · Review înainte de merge (PR #34)
Unealta: Claude Code (cei trei agenți de review: performanță, securitate, SEO & GEO).
Ce am cerut: am spus da la merge, dar am cerut întâi cele trei review-uri.
Ce am primit: două probleme reale în codul scris de Claude: o comandă anulată putea apărea mai târziu drept „Comanda e confirmată”, iar mesajul „Comanda nu s-a anulat” putea fi fals dacă răspunsul serverului se pierdea pe drum. În total, șapte corecturi propuse.
Ce am făcut cu ea: am aprobat toate cele șapte corecturi și abia apoi merge-ul. Fără review, ambele erori ar fi ajuns în producție și i-ar fi spus clientului ceva fals despre comanda lui.
 
## 2026-12-21 · Unit, dar nu și publicat
Unealta: Claude Code (prompt liber) și GitHub Actions.
Ce am cerut: după merge-ul PR #34, am întrebat dacă aplicația e deja live.
Ce am primit: explicația că testul de pe GitHub picase pentru că un port era deja ocupat pe mașina lor, deci deploy-ul fusese sărit. Claude a rulat din nou jobul eșuat, iar aplicația a ajuns live.
Ce am făcut cu ea: am verificat în loc să presupun că un merge înseamnă automat o versiune publicată. Eroarea nu venea din codul nostru, ci din mașina GitHub, deci rularea din nou era soluția potrivită.

## 2026-12-21 · Meniul din MENU.md și parola proprietarului
Unealta: Claude Code (prompt liber).
Ce am cerut: am adăugat `MENU.md` cu catalogul cofetăriei, ca produsele să intre pe site.
Ce am primit: primele 10 produse adăugate întâi pe site-ul local, apoi pe cel live. Ca să intre pe site-ul live drept proprietară, unealta avea nevoie de o parolă.
Ce am făcut cu ea: am ales ca parola să stea în `.env`, nu în conversație sau în cod. Am întrebat unde se află fișierul pe server și am setat-o eu. Unealta o citește din `.env` și nu o afișează niciodată.

## 2026-12-21 · Celelalte 8 produse și limitele de capacitate (Q-017)
Unealta: Claude Code (prompt liber).
Ce am cerut: lămurirea produselor rămase din `MENU.md`.
Ce am primit: întrebări despre fiecare produs și o propunere de limite de capacitate.
Ce am făcut cu ea: am răspuns la fiecare întrebare. Mini pavlova, choux, amandinele, cannoli și cake pops se vând la bucată, nu la cutie. Platoul de eclere se vinde la 100 g. Platoul asortat intră la Prăjituri. Sărățelele au categoria lor, cu prețul corectat la 16 lei/100 g. Cannoli devin patru produse, câte unul pentru fiecare umplutură. Nu există comandă minimă. Unealta înțelesese greșit limitele, așa că le-am explicat eu: maximum 20 de torturi, 50 de cutii de platouri și 50 de cutii de sărățele, fiecare categorie cu limita ei comună, plus 300 de bucăți în total. Limitele vin de la proprietar și nu era destul de clar ce deducții făcuse unealta, așa că am preferat să rectific încă o dată.

## 2026-12-21 · Împărțirea planului 20
Unealta: Claude Code (prompt liber).
Ce am cerut: planul 20, pentru limitele comune și produsele noi.
Ce am primit: planul împărțit în 20a (limitele comune și sărățelele) și 20b (produsele la bucată).
Ce am făcut cu ea: am aprobat împărțirea, după ce am confirmat trei lucruri: secțiunea se numește „La bucată”, gramajul unei bucăți apare în descriere, iar la produsele la bucată clientul poate lăsa doar o notă.

## 2026-12-21 · Planul 20a (PR #38, PR #39)
Unealta: Claude Code (prompt liber) și GitHub Actions.
Ce am cerut: implementarea planului 20a.
Ce am primit: la PR #38 (MENU.md), un test a picat pentru că un port era ocupat pe mașina GitHub, aceeași cauză ca la PR #34. La a doua rulare a trecut. După merge-ul lui 20a, unealta a adăugat sărățelele pe site-ul live.
Ce am făcut cu ea: am recunoscut eroarea de la PR #34. Nu venea din codul nostru, deci rularea din nou era suficientă.

## 2026-12-21 · Mock-ul pentru produsele la bucată (20b)
Unealta: Claude Code (prompt liber).
Ce am cerut: mock-ul pentru 20b înainte de implementare.
Ce am primit: mock-ul, cu câteva variante de ales.
Ce am făcut cu ea: am aprobat patru alegeri: numărul de bucăți se poate scrie direct sau modifica cu butoane; pagina produsului arată un „Total” exact, fără „≈”; maximum 300 de bucăți pe un rând de comandă; introducerea paginii „Produse” spune „cu prețurile”. Am vrut un total exact aici pentru că prețurile acestor produse sunt pe bucată.

## 2026-12-22 · Implementarea planului 20b
Unealta: Claude Code (prompt liber).
Ce am cerut: implementarea planului 20b după mock-ul aprobat.
Ce am primit: codul și un raport despre felul în care a fost scris:
- Testele de server au fost salvate înainte să fie văzute picând, pentru că mediul de test era oprit. Unealta a verificat după aceea că picau din motivul corect și mi-a spus.
- În 10 teste existente au fost extinse verificările, pentru câmpurile noi aprobate. Unealta mi le-a listat.
- Comparând capturile de ecran cu mock-ul, unealta a găsit „Estimat” acolo unde mock-ul spunea „Total” și a corectat.
- În aceeași zi a apărut o alertă de securitate pentru league/commonmark, care ar fi făcut CI-ul roșu. Unealta a actualizat doar acel pachet.
Ce am făcut cu ea: Am citit cele 10 teste schimbate și am fost de acord cu ordinea inversă la testele de server. La league/commonmark, m-a deranjat că s-a actualizat fără să fiu întrebată.

## 2026-12-22 · Review înainte de merge (PR #40)
Unealta: Claude Code (cei trei agenți de review: performanță, securitate, SEO & GEO).
Ce am cerut: după deschiderea PR-ului, review înainte de merge.
Ce am primit: doi dintre cei trei agenți au găsit, independent, aceeași eroare: dacă apăsai Enter la finalizarea comenzii, se trimitea numărul vechi de bucăți. Au mai găsit: focusul tastaturii se pierdea după + sau −; o notă „0” trecea pe un rând cu bucăți sau cu cutii; o listă goală trimisă drept preț dădea eroare de server (500), nu eroare de validare. A rămas și o întrebare deschisă pentru mine: o comandă doar cu bucăți să arate un total exact?
Ce am făcut cu ea: am aprobat corecturile. Au fost scrise întâi testele, apoi codul, iar merge-ul s-a făcut cu CI verde. La întrebarea deschisă am fost de acord, iar ea a devenit Q-028. După merge, unealta a adăugat cele 8 produse la bucată pe site-ul live, iar eu am acceptat numele alese pentru cele patru cannoli. Faptul că doi agenți au găsit independent aceeași eroare mi-a demonstrat că problema era reală. 

## 2026-12-22 · Total exact pentru o comandă alcătuită doar din produse vândute la bucată (plan 20c, PR #41)
Unealta: Claude Code (prompt liber) și GitHub Actions.
Ce am cerut: planul 20c, care rezolvă Q-028: o comandă care conține doar produse vândute la bucată arată un total exact.
Ce am primit: implementarea și o cerere de aprobare pentru restrângerea unei linii dintr-un test din `Pieces.test.tsx`, care nu se mai potrivea cu noua regulă.
Ce am făcut cu ea: am aprobat schimbarea testului. 

 
## 2026-12-22 · Emailurile către clienți (plan 10, PR #43)
Unealta: Claude Code (prompt liber, apoi cei trei agenți de review).
Ce am cerut: planul 10, email-urile trimise clienților.
Ce am primit: planul și întrebarea de la ce adresă se trimit emailurile.
Ce am făcut cu ea: înainte să aleg, am întrebat ce fel de adresă trebuie. Am ales o adresă nouă, doar pentru proiect. Am hotărât ca modificarea și anularea unei comenzi să trimită și ele email, nu doar plasarea. După deschiderea PR-ului am cerut review-ul celor trei agenți. 

## 2026-12-22 · Adresele unor străini (Q-029)
Unealta: Claude Code (review de securitate).
Ce am cerut: review-ul pe PR #43.
Ce am primit: problema că oricine își putea face cont cu adresa altcuiva și astfel cofetăria i-ar fi trimis email-uri unui străin. Ca soluții, o limită zilnică de email-uri pentru comenzi sau confirmarea adresei.
Ce am făcut cu ea: am ales confirmarea adresei. Limita zilnică ar fi redus doar numărul email-urilor, dar străinul le-ar fi primit în continuare. 

## 2026-12-22 · Confirmarea emailului (plan 10b, PR #44)
Unealta: Claude Code (prompt liber).
Ce am cerut: planul 10b, confirmarea adresei de email.
Ce am primit: trei întrebări și semnalarea unui conflict între plan și mock.
Ce am făcut cu ea: am răspuns la cele trei întrebări: conturile existente se consideră confirmate; un client neconfirmat nu poate plasa, modifica sau anula o comandă; link-ul de confirmare e valabil 24 de ore. La conflict, am hotărât ca un client neconfirmat să vadă totuși prețurile și zilele disponibile. 

## 2026-12-22 · Corecturile din review la PR #44
Unealta: Claude Code (cei trei agenți de review).
Ce am cerut: review-ul pe PR #44.
Ce am primit: corecturile propuse și o rectificare: limita de email-uri de confirmare funcționa altfel decât fusese descrisă la început. Peste limită, email-ul nu este păstrat pentru a doua zi, ci nu se mai trimite.
Ce am făcut cu ea: am aprobat toate corecturile și am stabilit eu limita la 100 de email-uri de confirmare pe zi pentru tot magazinul. Un cont neconfirmat în 24 de ore își pierde adresa, care poate fi folosită de un cont nou. Numele dat la înregistrare a fost scos din email, ca cineva să nu poată trimite text ales de el la o adresă străină. 

## 2026-12-22 · Planificatorul de rute (plan 15, PR #45)
Unealta: Claude Code (prompt liber).
Ce am cerut: planul 15, calculul rutei de livrare.
Ce am primit: întrebări despre factorul de drum, despre ce se optimizează și despre coordonatele magazinului.
Ce am făcut cu ea: nu am înțeles întrebarea despre factorul de drum și am cerut-o din nou. După exemplu, am ales ×1,3. Am fost de acord să se optimizeze timpul până la ultimul tort livrat și am acceptat că o zi poate apărea liberă în calendar, dar să fie refuzată la trimiterea comenzii. Coordonatele magazinului am ales să fie căutate pe OpenStreetMap, nu date de mine. 

## 2026-12-22 · Corecturile din review la PR #45
Unealta: Claude Code (cei trei agenți de review) și GitHub Actions.
Ce am cerut: review-ul pe PR #45.
Ce am primit: corecturile, printre care un text nou pentru ziua de livrare refuzată. Riscul de blocare a zilelor a fost notat ca Q-030.
Ce am făcut cu ea: am aprobat noul text. Riscul nu l-am rezolvat acum, ci l-am lăsat notat ca întrebare deschisă. După merge, CI-ul a picat de două ori din cauza mașinii GitHub și a trecut la rulările următoare. 

## 2026-12-22 · Cum lucrăm: planurile în chat
Unealta: Claude Code.
Ce am cerut: ca planurile să fie scrise direct în chat, nu în panoul lateral.
Ce am primit: planurile, de atunci, în chat.
Ce am făcut cu ea: am schimbat felul în care primesc planurile, nu conținutul lor. Am luat această decizie pentru a putea citi mai facil planurile înainte de a le aproba.

## 2026-12-22 · Aplicația curierului (plan 16)
Unealta: Claude Code (prompt liber).
Ce am cerut: planul 16, aplicația folosită de curier.
Ce am primit: variante pentru emailul „pe drum”, pentru butonul „Navighează” și pentru hărți, plus stările noi de email.
Ce am făcut cu ea: am ales un interval de 30 de minute în email-ul „pe drum”, link-ul Google Maps pentru „Navighează” și, deocamdată, fără undo (notat ca Q-031). Înainte să permit imaginile de hartă de la OpenStreetMap, am întrebat dacă unealta e de acord. Am aprobat stările de email „pe drum” și „nelivrată”. 

## 2026-12-23 · Aplicația curierului, partea de server (plan 16, PR #46)
Unealta: Claude Code (`/plan`, `/build` și cei trei agenți de review).
Ce am cerut: partea de server a planului 16 și review-ul ei.
Ce am primit: propunerea ca review-urile să ruleze în timp ce se construiește ecranul. Agenții nu au găsit nimic exploatabil, dar au propus corecturi. Unealta a pus separat, într-o listă „Poate aștepta”, două riscuri: lipsa unei limite de cereri pentru acțiunile curierului și un email care se poate pierde dacă serverul cade.
Ce am făcut cu ea: am aprobat ca review-urile să ruleze în paralel cu ecranul și am aprobat cinci corecturi:
- emailul „pe drum” dă intervalul orar al livrărilor când strada nu are un punct pe hartă;
- emailul „nelivrată” spune că ridicarea se poate face „după ce se întoarce curierul”;
- intervalul nu începe înainte de ora de început a livrărilor (12:00, duminica 10:00);
- destinatarul unui cadou e numit;
- ruta se încarcă o singură dată la o apăsare.

Am reconfirmat C-009, D-007, D-013, D-017 și D-022, iar ștergerea pozelor am mutat-o în planul 14. La cele două riscuri nu am hotărât separat: am răspuns „da” la tot mesajul, deci am acceptat amânarea propusă de unealtă. Acțiunile curierului nu au încă o limită de cereri. După merge, versiunea a ajuns live și toate verificările live au trecut. 

## 2026-12-23 · Aplicația curierului, ecranul (plan 16, PR #47)
Unealta: Claude Code (`/plan`, apoi `/build`).
Ce am cerut: ecranul aplicației curierului.
Ce am primit: ecranul, cu 9 stări care nu erau în mock. Câmpul „Detalii” apare doar la „Altă problemă”, altfel decât în mock. Un test existent a fost schimbat, dar cu aceleași verificări.
Ce am făcut cu ea: am aprobat cele 9 stări noi. Ecranul nu a fost încă încercat pe un telefon real, deși e făcut pentru curieri, care îl folosesc pe telefon. 

## 2026-12-23 · Planificarea planului 14
Unealta: Claude Code (`/plan`).
Ce am cerut: planul 14, comenzile gata de ridicare și cele neridicate.
Ce am primit: regulile propuse, mock-urile și o listă de decizii anterioare de confirmat.
Ce am făcut cu ea: am fost de acord ca o comandă să devină „gata de ridicare” automat la ora 10:00, cu email. Pentru comenzile neridicate am spus întâi 2 zile, apoi m-am răzgândit: încă o singură zi, după care comanda devine „Neridicată”. Ziua comenzii nu se mută; ziua în plus este întotdeauna următoarea zi în care magazinul e deschis. De exemplu, o comandă de duminică poate fi ridicată până marți, pentru că lunea e închis. Se sar și zilele închise marcate de proprietară, iar o sărbătoare legală contează doar dacă ea o marchează ca închisă. Am aprobat mock-urile și am confirmat D-023, PATTERN-008, D-026 și D-028. Unealta a propus ca închiderile lungi să rămână pentru planul 12. 
 
## 2026-12-23 · Implementarea planului 14
Unealta: Claude Code (`/build`).
Ce am cerut: implementarea planului 14 aprobat.
Ce am primit: codul. Un fixture de test a fost schimbat, pentru că noua mea regulă inversa ce presupunea el. Ștergerea pozelor a fost testată pe o copie de unică folosință a configurației de producție. D-013, D-017, D-020 și D-025 au fost actualizate.
Ce am făcut cu ea: am aprobat actualizarea celor patru decizii.
 
## 2026-12-27 · Ultimele schimbări înainte de merge (PR #48)
Unealta: Claude Code (prompt liber).
Ce am cerut: pregătirea planului 14 pentru merge.
Ce am primit: încă trei commituri înainte de merge:
- o corectură: o ridicare ratată toată ziua de procesul automat poate fi totuși făcută;
- actualizarea pachetului nesbot/carbon pentru două alerte de securitate;
- confirmarea C-007 și C-008 după review-ul PR #48.
Ce am făcut cu ea: PR #48 a fost unit pe 27 decembrie. 
 
## 2026-12-27 · Calendarul proprietarei (plan 12, PR #49)
Unealta: Claude Code (`/plan`, apoi implementare și cei trei agenți de review).
Ce am cerut: planul 12, calendarul în care proprietara își marchează zilele.
Ce am primit: un contract nou, C-010 (API-ul calendarului), un mock redesenat și review-ul celor trei agenți pe PR.
Ce am făcut cu ea: am aprobat mock-ul redesenat, un calendar pe un an înainte, intervale de până la 62 de zile și limitele de preaviz. 
 
## 2026-12-27 · Propunerile de reprogramare (plan 17, în lucru)
Unealta: Claude Code (`/plan`).
Ce am cerut: planul 17, propunerile de reprogramare, pe ramura `feat/reschedule-proposals`.
Ce am primit: planul și întrebarea deschisă Q-023: ce se întâmplă cu comenzile când într-o zi nu se fac livrări.
Ce am făcut cu ea: la Q-023 am răspuns „ridicare”. Proprietara marchează ziua ca fără livrări. Livrările de azi și de mâine devin ridicări în aceeași zi, cu email, iar cele de mai târziu primesc o propunere de reprogramare. Dacă livrează altcineva, în aplicație nu se schimbă nimic. Am aprobat planul pe 27 decembrie. C-007 și C-010 așteaptă încă confirmarea mea. 




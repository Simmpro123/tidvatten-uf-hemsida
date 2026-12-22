# Tidvatten UF – hemsida

Hemsidan för Tidvatten UF (UF-företag, Ekonomiprogrammet åk 3). En enda statisk sida: `index.html` + bilder i `assets/`.

- GitHub-repo: https://github.com/Simmpro123/tidvatten-uf-hemsida (konto Simmpro123), publiceras med GitHub Pages från `main` (roten).
- **Huvudsida: https://tidvattenuf.se** (köpt hos STRATO 2026-10-14) = GitHub Pages med egen domän (filen `CNAME`). Sedan 2026-10-16 sköts DNS av **Cloudflare** (gratisplan, användarens konto; namnservrar `dakota.ns.cloudflare.com` + `dara.ns.cloudflare.com` inlagda hos STRATO). I Cloudflare: A `@` → 185.199.108.153 och CNAME `www` → tidvattenuf.se, båda **Proxied** (orange moln); SSL/TLS-läge **Full**, Always Use HTTPS på. Hänglåset kommer från Cloudflare, eftersom GitHubs eget certifikat fastnade – slå därför **inte** på "Enforce HTTPS" i GitHub Pages. Trustpilot-verifieringen ligger som meta-tagg i `<head>`.
- Gamla adressen https://tidvatten.netlify.app – Netlify-sajt `tidvatten`, id `3caa8058-9d69-4f20-9bf8-15653a281116`. Gratisplanen har 300 krediter/mån och varje produktionsdeploy kostar 15 (max ~20/mån) – i oktober 2026 tog de slut. Deploya inte dit vid varje ändring längre.
- Netlify CLI: kör med `$env:PATH = "C:\Program Files\nodejs;$env:APPDATA\npm;$env:PATH"` först. Inloggad på användarens konto.
- Git: `C:\Program Files\Git\cmd\git.exe` · GitHub CLI: `C:\Program Files\GitHub CLI\gh.exe` (finns inte i PATH).

## 3D-boken (överst till höger)
- Omslagen är riktiga foton av den tryckta boken: `assets/book-front.jpg` och `assets/book-back.jpg` (800×1046, perspektivkorrigerade från mobilfoton så att de är platta, proportion 1 : 1.3077 = samma som `--h`; nuvarande foton "Nya bilder (framsida/baksida).jpg" i Downloads\UF bilder, 2026-10-15). Förminskade versioner: `book-front-340/510.jpg` i köpkortet (`.book-card-art`) och `book-back-500/750.jpg` under Om boken (`.page-card`).
- Boken är klammerhäftad, därför är ryggen tunn (`--d` = 3,5 % av bredden) och `.face.spine` är bara en färgtoning i omslagets blå.
- Bokfakta i köpkortet (`.book-details`): författare, illustratör, utgåva, ISBN 978-91-535-1773-3, språk, vikt 134 g, förlag – i den ordning Nathalie skrev dem.

## Sidor och köpflöde (ny design sedan 2026-12-19)
- `index.html` – startsidan, mobilen först: hero med 3D-bok, Titta i boken, Nathalies berättelse, Köp boken (bokkort med Trustpilot + formulär), För verksamheter (Stadsbiblioteket, biblioteket i Vivalla och i Haga i Örebro lånar ut boken), Om oss, Vanliga frågor, Kontakt. 3D-böckerna är `.book-stage` med `data-rest-y`; förstoring i `#bookModal` med zoom (− +, mushjul, nyp). Köpknapp i sidhuvudet + `.buybar` som följer med i mobilen. Inget jultema i nya designen (julrean finns kvar).
- Formuläret sparar beställningen i sessionStorage och skickar kunden till `kassa.html` (sammanfattning, antal, Ändra, val av Swish/kort). `tack.html` visar kvitto: kort via `?session_id=` (hämtas från kassatjänsten), Swish via `?betalt=swish` + sessionStorage.
- `assets/butik.js` – gemensamt för alla sidor: `ORDINARY_PRICE`, `SHIPPING`, `JULREA`, EmailJS-id:n, Swish-nummer/QR, reservlänkar till Stripe (`STRIPE_LINKS`), `SHOP_API`, testläget.

- Startsidan (kortad 2026-12-22): `Titta i boken` = bläddringsbar 3D-bok `#flip` (8 `.leaf`, näst sista uppslaget = köpuppslag med `#flipBuy`; texten under boken ligger i `READ`; öppen bok ska ligga plant, annars blir texten suddig; `Läs stort` på stående mobil visar en sida i taget (`.solo`); sidorna ska visa bokens ORIGINALTEXT från fotona (användaren vill inte ha omsatt text), och bilderna får inte målas om: bara upprätning, ljus/kontrast för hela sidan och lätt skärpa; boken öppnar sig själv en gång; `assets/sida-1l..6r.jpg`, `-stor.jpg` laddas i Läs stort = foton av den tryckta boken, uppritade och färgjusterade; tomma `.pg` är vita sidor, dedikationen "Trevlig läsning" ska inte visas). Baksidan är sista bladet. Nathalies berättelse i `#nathalie`. Trustpilot är bara en länk. Håll sidan kort: säg varje sak en gång.

## Betalning
- Swish: nummer i `SWISH_NUMBER`. Beställningsmejlen (EmailJS: `template_0svvp2p` till företaget, `template_98bke5h` till kunden) skickas från kassan när kunden trycker "Betala med Swish". Swish-betalningen kontrolleras manuellt i appen.
- Kort: kassan anropar Cloudflare Worker `tidvatten-kassa` (koden i `worker/`, https://tidvatten-kassa.tidvattenuf.workers.dev/api/...), som skapar en Stripe Checkout Session (pris efter datum + frakt, namn/adress i metadata). Stripe-webhooken `we_1Uo17U6QRMIxLUuSOivxK40g` (checkout.session.completed) gör att workern skickar båda mejlen via EmailJS REST först när betalningen gått igenom. Svarar workern inte används reservlänkarna och mejlen skickas från sidan som förut.
- Workern ligger i Cloudflare-kontot för tidvattenuf.info@gmail.com (zonen tidvattenuf.se ligger i ett annat Cloudflare-konto, därav workers.dev). Publicera med `wrangler deploy` i `worker/` (wrangler i %APPDATA%\npm, inloggad). Hemligheter läggs in med `wrangler secret put` och finns aldrig i koden: `STRIPE_SECRET_KEY` (begränsad rk_live, bara Checkout Sessions: Write), `STRIPE_WEBHOOK_SECRET`, `EMAILJS_PRIVATE_KEY` (EmailJS API Settings = Hybrid). PowerShell-pipe lägger till BOM i hemligheter (workern rensar det).
- Stripe **live**-konto `acct_1UDMsN6QRMIxLUuS` ("Tidvatten"). Bokpris `price_1UQiqj6QRMIxLUuSD4jMdLGz` (179 kr), julpris `price_1UgJqV6QRMIxLUuSMImpNoJh` (149 kr), frakt `price_1UOaRb6QRMIxLUuS5R8lnc3P` (49 kr). Reservlänkar (1–4 böcker inkl. frakt): 228/407/586/765 kr och julrea 198/347/496/645 kr, alla med redirect till `https://tidvattenuf.se/tack.html`.
- I köpkortet (`.reviews-box`) finns Trustpilots widget **Review Collector** – den enda som ingår i gratisplanen (businessunit `6ad1dc7ac306c18a13303e62`). Widgets som visar stjärnor/recensioner (Mini, Carousel m.fl.) kräver betald Trustpilot-plan.
- Mejlmallarna i `emails/` är kopior av mallarna i EmailJS – ändras en fil här måste den också klistras in i EmailJS (Edit Content → Code Editor → Apply Changes → Save). Kundmejlet har en Trustpilot-knapp.
- Ändras priset: uppdatera både `assets/butik.js` och `PRICES` i `worker/src/index.js` (deploya workern), och skapa nya reservlänkar med samma redirect (Stripe CLI: `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Stripe.StripeCli_Microsoft.Winget.Source_8wekyb3d8bbwe\stripe.exe`, inloggad, `--live`, kör från PowerShell).
- `client_reference_id` får bara vara A–Z/0–9, därför görs å/ä/ö om i referensen.

## Köpvillkor, ångerfunktion och integritet
- `villkor.html`, `integritet.html` och `angra.html` delar `assets/info.css`. Länkarna (Ångra ditt köp, Köpvillkor, Integritet) ska finnas i sidfoten på **alla** sidor. Säljarens uppgifter (Simon Jonhed, Timmerbacken 1, 703 79 Örebro, 079-340 62 48) finns även i `emails/kund.html` och `emails/foretag.html` – ändra på alla ställen.
- Ångerfunktionen (krav enligt 2 kap. 10 a § distansavtalslagen): `angra.html` → `POST /api/withdraw` i workern → ångerdelen av mallen `emails/foretag.html` (parametern `a`) mejlas till kunden (mottagningsbevis med datum och klockslag) och till oss. Samma EmailJS-mall som beställningsmejlet till oss, för gratisplanen har bara två mallar. Fungerar lika för Swish och kort. Kräv aldrig skäl och ta inte bort klockslaget.
- Säljaren betalar returfrakten. Hela beloppet inkl. 49 kr frakt återbetalas inom 14 dagar. Återbetalningen görs för hand i Swish/Stripe.
- Ny tjänst eller nytt externt skript på sidan → uppdatera mottagarlistan i `integritet.html`.

## Arbetsflöde
Efter varje ändring av sidan:
1. Commit med ett kort meddelande på svenska och `git push` till `origin main`. Det publicerar sidan på tidvattenuf.se automatiskt (GitHub Pages, ca 1 min). Verifiera att live-`index.html` matchar lokalt.
2. Netlify (gamla adressen) uppdateras inte längre vid varje ändring. Planen när krediterna fylls på i november: en sista deploy med `_redirects` (`/* https://tidvattenuf.se/:splat 301!`) så att gamla länkar skickas till nya domänen. Deploy-kommando: kopiera **bara** `index.html` + `assets/` (+ ev. `_redirects`) till en tom mapp och kör `netlify deploy --prod --dir <mappen> --site 3caa8058-9d69-4f20-9bf8-15653a281116`.

Julrea 2026 (`JULREA` i `assets/butik.js` + `PRICES.julrea` i workern): priset styrs av dagens datum i svensk tid. Före 1/12 visar bannern (`#promoBar`) att julrean kommer; 1–24/12 är priset 149 kr; efter 24/12 tas bannern bort och vanliga priset gäller – sidan och workern byter automatiskt. Förhandsgranska lokalt med `?testdatum=2026-12-05` (fungerar bara på localhost). Efter jul: avaktivera de fyra julrea-länkarna i Stripe och rensa bort koden (`.promo-bar`, `.sale-*`, `body.has-promo`, `JULREA`, julpriset i workern). Lokala grenen `jul-prototyp` har även kundmejlets "leveranstid 2–4 dagar" – väntar på användarens OK innan den läggs i EmailJS.

Snäckan i loggan (`assets/logo-mark.png`) är hämtad från tidvatten.netlify.app – byt inte ut den.

Lägg aldrig in hemliga nycklar (t.ex. Stripe `sk_...`) i koden – repot är offentligt. Publika nycklar (Stripe `pk_...`, EmailJS public key) är okej.

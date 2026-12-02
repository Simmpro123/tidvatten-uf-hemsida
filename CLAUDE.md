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

## Betalning
- Swish: nummer i `SWISH_NUMBER`. Beställningsmejl via EmailJS (mallar i användarens EmailJS-konto).
- Kort: Stripe **live**-konto `acct_1UDMsN6QRMIxLUuS` ("Tidvatten"). Fyra betalningslänkar i `STRIPE_LINKS` (1–4 böcker, frakt-produkt 49 kr ingår). Bokpris `price_1UQiqj6QRMIxLUuSD4jMdLGz` (179 kr, sedan 2026-10-15), fraktpris `price_1UOaRb6QRMIxLUuS5R8lnc3P` (49 kr). Länkarna tar 228/407/586/765 kr. 179 kr är produktens standardpris; det gamla 159 kr-priset är arkiverat och de gamla länkarna (208–685 kr) avaktiverade (2026-10-15, på användarens begäran – kortköp på gamla tidvatten.netlify.app fungerar därför inte längre).
- Efter kortbetalning skickar alla fyra länkarna kunden till `https://tidvattenuf.se/tack.html` (after_completion redirect) – tack-sidan har en Trustpilot-knapp (`https://se.trustpilot.com/evaluate/tidvattenuf.se`). Nya länkar måste få samma redirect.
- I köpkortet (`.reviews-box`) finns Trustpilots widget **Review Collector** – den enda som ingår i gratisplanen (businessunit `6ad1dc7ac306c18a13303e62`). Widgets som visar stjärnor/recensioner (Mini, Carousel m.fl.) kräver betald Trustpilot-plan.
- Mejlmallarna i `emails/` är kopior av mallarna i EmailJS – ändras en fil här måste den också klistras in i EmailJS (Edit Content → Code Editor → Apply Changes → Save). Kundmejlet har en Trustpilot-knapp.
- Ändras priset måste nya Stripe-länkar skapas (Stripe CLI: `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Stripe.StripeCli_Microsoft.Winget.Source_8wekyb3d8bbwe\stripe.exe`, inloggad, använd `--live`) och `BOOK_PRICE`/`SHIPPING` uppdateras.
- `client_reference_id` får bara vara A–Z/0–9, därför görs å/ä/ö om i referensen.

## Arbetsflöde
Efter varje ändring av sidan:
1. Commit med ett kort meddelande på svenska och `git push` till `origin main`. Det publicerar sidan på tidvattenuf.se automatiskt (GitHub Pages, ca 1 min). Verifiera att live-`index.html` matchar lokalt.
2. Netlify (gamla adressen) uppdateras inte längre vid varje ändring. Planen när krediterna fylls på i november: en sista deploy med `_redirects` (`/* https://tidvattenuf.se/:splat 301!`) så att gamla länkar skickas till nya domänen. Deploy-kommando: kopiera **bara** `index.html` + `assets/` (+ ev. `_redirects`) till en tom mapp och kör `netlify deploy --prod --dir <mappen> --site 3caa8058-9d69-4f20-9bf8-15653a281116`.

Julrea 2026 (objektet `JULREA` i första skriptet): priset styrs av dagens datum i svensk tid. Före 1/12 visar bannern (`#promoBar`) att julrean kommer; 1–24/12 är priset 149 kr och `STRIPE_LINKS` = julrea-länkarna (pris `price_1UgJqV6QRMIxLUuSMImpNoJh`, plink `…hb7IdDAL/…NsAkvHfb/…mgFC9y6B/…TlvfZdO2`, 198/347/496/645 kr, redirect till tack.html); efter 24/12 tas bannern bort och vanliga priset gäller. Förhandsgranska lokalt med `?testdatum=2026-12-05` (fungerar bara på localhost). Efter jul: avaktivera de fyra julrea-länkarna i Stripe och rensa bort koden (CSS `.promo-bar`/`.sale-*`, `body.has-promo`, `JULREA`). Lokala grenen `jul-prototyp` har även kundmejlets "leveranstid 2–4 dagar" – väntar på användarens OK innan den läggs i EmailJS.

Jultema 2026 (sedan 2026-12-01): snöfall (canvas `#julSnow`, eget skript längst ner), tomteluva `assets/jul-luva.svg` ovanpå Lio på omslaget (3D-boken + köpkortet, `.jul-hat`/`.jul-lio`), stjärnor efter `.eyebrow`, julklappstext `.jul-gift` i köpdelen och `.jul-greeting` i sidfoten. Allt är märkt "JUL 2026" i CSS/HTML/JS – ta bort efter jul tillsammans med julrean.

Tillfälligt slutsåld (sedan 2026-12-02, nya böcker väntas ca en vecka senare): `const SOLD_OUT = true` i första skriptet (block märkt "SLUTSÅLD") stänger av formuläret, byter köpknappar/sticker/banner till "Tillfälligt slutsåld" och visar `#soldOutBox` med mejladressen. När böckerna är tillbaka: ta bort SLUTSÅLD-blocken i CSS/HTML/JS (eller `git revert` på slutsåld-commiten) – julrean fortsätter då som vanligt.

Snäckan i loggan (`assets/logo-mark.png`) är hämtad från tidvatten.netlify.app – byt inte ut den.

Lägg aldrig in hemliga nycklar (t.ex. Stripe `sk_...`) i koden – repot är offentligt. Publika nycklar (Stripe `pk_...`, EmailJS public key) är okej.

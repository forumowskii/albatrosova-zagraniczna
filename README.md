# Albatrosova — Zagraniczny Transport Publiczny

Międzynarodowy monitoring transportu publicznego w czasie rzeczywistym:
Praga, Ostrawa, Rzym, Mediolan, Wiedeń i Barcelona (etap 1: pociągi
Renfe Rodalies/FGC z GPS, autobusy AMB z pozycją szacowaną; TMB bez
publicznego GPS nie jest pokazywane).

## Uruchomienie lokalne

**Wymagania:** Node.js

1. Zainstaluj zależności:
   `npm install`
2. Uruchom aplikację:
   `npm run dev`

Serwer nasłuchuje na porcie ze zmiennej środowiskowej `PORT`
(domyślnie 3000). Zmienne środowiskowe: patrz `.env.example`
(`GOLEMIO_API_KEY` dla Pragi, `ADMIN_PASSWORD`, opcjonalnie
`TMB_APP_ID`/`TMB_APP_KEY` na przyszłość; Barcelona działa bez kluczy).

## Build produkcyjny

`npm run build`, a następnie `npm start`.

## Hosting: GitHub Pages (frontend) + serwer API

Każdy push na `main` buduje frontend i publikuje go na GitHub Pages
(workflow `.github/workflows/pages.yml`). GitHub Pages serwuje tylko
pliki statyczne — serwer Express (`server.ts`) musi działać osobno
(np. Render/Railway/VPS) z ustawionymi zmiennymi z `.env.example`.

Adres serwera API dla frontendu, w kolejności:
1. parametr w URL: `?api=https://twoj-serwer.example` (zapisuje się
   w przeglądarce; `?api=` czyści),
2. zmienna repozytorium `VITE_API_BASE` (Settings → Secrets and
   variables → Actions → Variables), używana przy budowaniu.

Bez adresu API strona na Pages pokazuje interfejs i mapę z komunikatem
o braku serwera; dane na żywo (pojazdy, przystanki, odjazdy) wymagają
działającego serwera. Serwer ma włączone CORS dla wywołań z Pages.

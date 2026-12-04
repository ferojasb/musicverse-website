# 🎵 MusicVerse - Your Vinyl Music Universe

MusicVerse is a modern e-commerce web application prototype designed for **vinyl collectors and music lovers**. It provides rich album metadata (such as analog vs. digital recordings, remastering status, catalog numbers, etc.), which is often missing from traditional online music stores. It also includes a built-in AI chatbot to enhance user interaction and support.

## 🚀 Features

- 🎶 Detailed album information via the **Discogs API**
- 💬 AI-powered chatbot assistant built with **Chatbase**
- 🎨 Stylish and responsive front-end UI
- 🧠 Collector-friendly categories like *Analog*, *Digital Remasters*, *Bundles*
- 💡 Featured and categorized albums loaded dynamically
- 📦 Backend integration with OpenAI API (optional for local testing)

## 🛠 Tech Stack

- **HTML, CSS, JavaScript**
- **Discogs API** (album data)
- **OpenAI / Chatbase** (AI chatbot)
- **Node.js / Express** (backend)
- **GitHub Pages** (for deployment)

## 📁 File Structure

```plaintext
MusicVerse/
├── index.html
├── albums.html
├── product-detail.html
├── offers.html
├── css/
│   ├── styles.css
│   ├── chatbot.css
│   └── mobile.css        # Mobile layout (added Dec 2026)
├── js/
│   ├── album-renderer.js
│   ├── discogs-api.js
│   ├── albums.js
│   ├── chatbot.js
│   └── mobile-nav.js     # Mobile menu toggle (added Dec 2026)
├── server/
│   ├── index.js          # (Optional backend for OpenAI/Express)
│   └── package.json
├── shared-styles.html
├── header.html
└── .env (excluded)
```

## Update (Dec 2026): mobile layout

The original site was built desktop-first, and on phones the fixed sidebar pushed the content off-screen. I added a small, separate mobile layer that leaves the desktop design untouched:

- Below 768 px, the sidebar becomes a sticky top bar with a ☰ menu toggle (`css/mobile.css`, `js/mobile-nav.js`).
- The hero section and images were adjusted so no page scrolls sideways at 375 px.
- Featured albums on the home page become a swipeable carousel (CSS scroll-snap, with position dots).
- Catalog pages (Vinyls & Albums, New Releases, Offers) switch to a compact 2-column grid showing cover, title, artist, year, recording type and price; full details stay on the album page.

## Update (Dec 2026): music data now from the iTunes Search API

Last.fm changed its API so that every method the site used now needs a paid Pro key, and all album covers had fallen back to placeholders. The Discogs integration needed a private token in client-side code. Both are replaced by `js/music-api.js`, which uses the free [iTunes Search API](https://performance-partners.apple.com/search-api): no key, works directly from a static site, and has high-resolution artwork.

- **Home / Vinyls & Albums / Offers:** curated album lists, looked up live on iTunes (cover, year, label, genre, track count).
- **New Releases:** latest full album from a list of popular artists, sorted by release date, so it stays up to date on its own.
- **Search:** iTunes album search.
- **Recording type** (analog / digital) is now a heuristic based on release year (before or after 1982), since iTunes has no recording notes.

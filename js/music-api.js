// MusicVerse music data layer (Dec 2026)
// Replaces Last.fm (its API now requires a paid Pro key) and Discogs (needed a private token).
// Uses the free iTunes Search API: no key, CORS-enabled, works from a static site.
// Results are returned in the same shape the pages already use (Last.fm-style `image` array),
// and each album carries its details so cards need no extra API calls.

const ITUNES = 'https://itunes.apple.com';
const COUNTRY = 'ie';
const PLACEHOLDER = 'https://placehold.co/600x600/5E548E/FFFFFF?text=No+Cover';

// --- small session cache (iTunes allows ~20 requests/minute) ---
function cacheGet(key) {
    try { const v = sessionStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function cacheSet(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
}

async function itunes(path, params) {
    const url = `${ITUNES}/${path}?${new URLSearchParams({ country: COUNTRY, ...params })}`;
    const cached = cacheGet(url);
    if (cached) return cached;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`iTunes API error: ${response.status}`);
    const data = await response.json();
    cacheSet(url, data);
    return data;
}

// iTunes artwork URLs end in /100x100bb.jpg; the same image exists in larger sizes.
function bigArtwork(url, size = 600) {
    return url ? url.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`) : PLACEHOLDER;
}

// "℗ 2009 Calderstone Productions Limited (a division of ...)" -> "Calderstone Productions Limited"
function labelFromCopyright(copyright) {
    if (!copyright) return 'Unknown Label';
    let s = copyright
        .replace(/[℗©]\s*\d{4}/g, '')
        .replace(/^[\s℗©]+/, '')
        .replace(/^\s*(This Compilation|Originally released \d{4}|The copyright in this sound recording is owned by|Under exclusive licen[cs]e to|Marketed by)\s*/i, '')
        .replace(/^[\s℗©,]*(\d{4}\s+)?/, '');
    s = s.split(/,|\.(?:\s|$)|\s\(|\/|\s+a division|\s+a unit|\s+marketed|\s+under exclusive/i)[0].trim();
    return s || 'Unknown Label';
}

// "Abbey Road (Remastered)" -> "abbey road"
function baseName(name) {
    return (name || '').toLowerCase().replace(/\s*[\(\[].*?[\)\]]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Heuristic: commercial digital recording became common from the early 1980s.
function recordingTypeFromYear(year) {
    const y = parseInt(year, 10);
    if (!y) return { type: 'unknown', label: 'Recording Type Unknown ❔' };
    return y < 1982
        ? { type: 'analog', label: 'Analog Era Recording 🎛️' }
        : { type: 'digital', label: 'Digital Era Recording 💻' };
}

function isSingleOrEP(name) {
    return /\s-\s(Single|EP)$/i.test(name || '');
}

// Convert one iTunes album result into the shape the pages expect.
function cleanTitle(name) {
    return (name || '').replace(/\s*[\(\[][^\)\]]*(Remaster|Edition|Mix|Anniversary|Version)[^\)\]]*[\)\]]\s*$/i, '').trim();
}

function toAlbum(r) {
    const year = (r.releaseDate || '').slice(0, 4);
    const cover = bigArtwork(r.artworkUrl100);
    return {
        name: cleanTitle(r.collectionName),
        artist: { name: r.artistName },
        image: [{ size: 'extralarge', '#text': cover }],
        collectionId: r.collectionId,
        details: {
            title: cleanTitle(r.collectionName),
            artist: r.artistName,
            year: year || 'Unknown Year',
            releaseDate: r.releaseDate,
            format: 'Vinyl LP',
            label: labelFromCopyright(r.copyright),
            catalog_number: `${r.trackCount || '?'} tracks · ${r.primaryGenreName || 'Music'}`,
            country: '', // iTunes only reports the store's country, not the album's
            genre: r.primaryGenreName || 'Unknown Genre',
            trackCount: r.trackCount,
            cover_image: cover,
            recordingType: recordingTypeFromYear(year)
        }
    };
}

// Pick the right album: same title, same artist, and the original rather than live/deluxe editions.
const EDITION_RE = /(live|deluxe|remix|\bmix\b|anniversary|super|expanded|edition|unplugged|bonus|demos?\b|karaoke|tribute)/i;
function bestMatch(results, albumName, artist) {
    const albums = results.filter(r => r.collectionType === 'Album' && !isSingleOrEP(r.collectionName));
    const target = baseName(albumName);
    const sameArtist = albums.filter(r => !artist || r.artistName.toLowerCase().includes(artist.toLowerCase()));
    const sameTitle = sameArtist.filter(r => baseName(r.collectionName) === target);
    const pool = sameTitle.length ? sameTitle : sameArtist.filter(r => baseName(r.collectionName).startsWith(target));
    if (!pool.length) return null;
    return pool.find(r => !EDITION_RE.test(r.collectionName)) || pool[0];
}

/** Search albums by free text. Returns album objects (with details). */
export async function searchAlbums(query, limit = 6) {
    const data = await itunes('search', { term: query, entity: 'album', limit: 25 });
    const seen = new Set();
    return data.results
        .filter(r => !isSingleOrEP(r.collectionName))
        .filter(r => { const k = baseName(r.collectionName) + '|' + r.artistName.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, limit)
        .map(toAlbum);
}

/** Find one specific album by name + artist. Returns an album object or null. */
export async function findAlbum(albumName, artistName) {
    const data = await itunes('search', { term: `${albumName} ${artistName}`, entity: 'album', limit: 25 });
    const r = bestMatch(data.results, albumName, artistName);
    return r ? toAlbum(r) : null;
}

/** Cover URL for an album (or null). */
export async function getAlbumCover(albumName, artistName) {
    try {
        const album = await findAlbum(albumName, artistName);
        return album ? album.image[0]['#text'] : null;
    } catch (e) {
        console.error('Error fetching cover from iTunes:', e);
        return null;
    }
}

/** Look up a curated list of {name, artist} albums. Missing ones are skipped. */
export async function getAlbumList(list) {
    const albums = [];
    for (const item of list) {
        try {
            const album = await findAlbum(item.name, item.artist);
            if (album) albums.push({ ...album, ...item.extra });
        } catch (e) {
            console.warn('Album not found:', item.name, e);
        }
    }
    return albums;
}

/** Latest full album from each artist, newest first. */
export async function getLatestAlbums(artists) {
    const albums = [];
    for (const artist of artists) {
        try {
            const data = await itunes('search', { term: artist, entity: 'album', attribute: 'artistTerm', limit: 50 });
            const latest = data.results
                .filter(r => r.artistName.toLowerCase() === artist.toLowerCase())
                .filter(r => r.collectionType === 'Album' && !isSingleOrEP(r.collectionName) && !/\blive\b/i.test(r.collectionName) && (r.trackCount || 0) >= 6)
                .sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''))[0];
            if (latest) albums.push({ ...toAlbum(latest), isNewRelease: true });
        } catch (e) {
            console.warn('No releases for', artist, e);
        }
    }
    return albums.sort((a, b) => (b.details.releaseDate || '').localeCompare(a.details.releaseDate || ''));
}

/**
 * Details for an album card. Accepts an album object (uses its attached details, no API call)
 * or a free-text query (searches iTunes). Same return shape as the old Discogs helper.
 */
export async function getAlbumDetails(albumOrQuery) {
    if (albumOrQuery && typeof albumOrQuery === 'object' && albumOrQuery.details) return albumOrQuery.details;
    try {
        const results = await searchAlbums(String(albumOrQuery), 1);
        return results[0]?.details || null;
    } catch (e) {
        console.error('Error fetching album details:', e);
        return null;
    }
}

/** Track list for an album (by iTunes collectionId). */
export async function getTracks(collectionId) {
    const data = await itunes('lookup', { id: collectionId, entity: 'song' });
    return data.results.filter(r => r.wrapperType === 'track');
}

export { PLACEHOLDER };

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

// "℗ 1969 Apple Corps Ltd." -> "Apple Corps Ltd."
function labelFromCopyright(copyright) {
    if (!copyright) return 'Unknown Label';
    return copyright.replace(/^[℗©\s]*(\d{4}\s*)?/, '').replace(/^(This Compilation|Under exclusive license to)\s*/i, '').trim() || 'Unknown Label';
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
function toAlbum(r) {
    const year = (r.releaseDate || '').slice(0, 4);
    const cover = bigArtwork(r.artworkUrl100);
    return {
        name: r.collectionName,
        artist: { name: r.artistName },
        image: [{ size: 'extralarge', '#text': cover }],
        collectionId: r.collectionId,
        details: {
            title: r.collectionName,
            artist: r.artistName,
            year: year || 'Unknown Year',
            releaseDate: r.releaseDate,
            format: 'Vinyl LP',
            label: labelFromCopyright(r.copyright),
            catalog_number: `${r.trackCount || '?'} tracks · ${r.primaryGenreName || 'Music'}`,
            country: r.country === 'IRL' ? 'IE' : (r.country || ''),
            genre: r.primaryGenreName || 'Unknown Genre',
            trackCount: r.trackCount,
            cover_image: cover,
            recordingType: recordingTypeFromYear(year)
        }
    };
}

// Prefer the original album over deluxe/remix editions when picking the best match.
function bestMatch(results, artist) {
    const albums = results.filter(r => r.collectionType === 'Album' && !isSingleOrEP(r.collectionName));
    const byArtist = artist ? albums.filter(r => r.artistName.toLowerCase().includes(artist.toLowerCase())) : albums;
    const pool = byArtist.length ? byArtist : albums;
    const plain = pool.find(r => !/(deluxe|remix|mix\)|anniversary|super)/i.test(r.collectionName));
    return plain || pool[0] || null;
}

/** Search albums by free text. Returns album objects (with details). */
export async function searchAlbums(query, limit = 6) {
    const data = await itunes('search', { term: query, entity: 'album', limit: 25 });
    const seen = new Set();
    return data.results
        .filter(r => !isSingleOrEP(r.collectionName))
        .filter(r => { const k = (r.collectionName + r.artistName).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, limit)
        .map(toAlbum);
}

/** Find one specific album by name + artist. Returns an album object or null. */
export async function findAlbum(albumName, artistName) {
    const data = await itunes('search', { term: `${albumName} ${artistName}`, entity: 'album', limit: 15 });
    const r = bestMatch(data.results, artistName);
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
                .filter(r => r.collectionType === 'Album' && !isSingleOrEP(r.collectionName) && (r.trackCount || 0) >= 6)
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

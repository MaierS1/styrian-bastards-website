// Only the existing public, tagged Cloudinary listing is queried. Do not list private assets.
const CLOUD_NAME = "dmixb4gsg";
const GALLERY_TAG = "stb-galerie";

for (const part of ['navbar','footer']) {
    fetch('/' + part + '.html').then(response => response.text()).then(html => {
        document.getElementById(part).innerHTML = html;
    }).catch(() => {});
}

function encodePublicId(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    const parts = value.split('/');
    if (parts.some(part => !part || part === '.' || part === '..')) return null;
    return parts.map(encodeURIComponent).join('/');
}

function closeLightbox() {
    document.getElementById('lightbox').classList.remove('active');
    document.getElementById('lightboxImage').removeAttribute('src');
}

async function loadGallery() {
    const status = document.getElementById('galleryStatus');
    const grid = document.getElementById('galleryGrid');
    try {
        const response = await fetch(`https://res.cloudinary.com/${CLOUD_NAME}/image/list/${GALLERY_TAG}.json`, {cache:'no-store',signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw Error('Public photo list unavailable');
        const data = await response.json();
        if (!Array.isArray(data.resources)) throw Error('Invalid photo list');
        grid.replaceChildren();
        const resources = [...data.resources].sort((a,b) => (b.created_at || '').localeCompare(a.created_at || ''));
        for (const item of resources) {
            const publicId = encodePublicId(item.public_id);
            if (!publicId) continue;
            const title = String(item.context?.custom?.caption || item.context?.caption || 'Styrian Bastards');
            const subtitle = String(item.context?.custom?.alt || 'Galerie');
            const card = document.createElement('button');
            card.type = 'button'; card.className = 'gallery-item';
            const image = document.createElement('img');
            image.src = `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/f_auto,q_auto,w_900,c_fill/${publicId}`;
            image.alt = title; image.loading = 'lazy'; image.decoding = 'async';
            image.addEventListener('error', () => {
                card.remove();
                if (!grid.childElementCount) { status.hidden = false; status.textContent = 'Derzeit sind keine Bilder in der bisherigen Galerie verfügbar.'; }
            });
            const overlay = document.createElement('div'); overlay.className = 'gallery-overlay';
            const heading = document.createElement('h3'); heading.textContent = title;
            const sub = document.createElement('span'); sub.textContent = subtitle;
            overlay.append(heading,sub); card.append(image,overlay);
            card.addEventListener('click', () => {
                document.getElementById('lightboxImage').src = `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/f_auto,q_auto/${publicId}`;
                document.getElementById('lightboxImage').alt = title;
                document.getElementById('lightbox').classList.add('active');
                document.getElementById('lightboxClose').focus();
            });
            grid.append(card);
        }
        status.hidden = !!grid.childElementCount;
        if (!grid.childElementCount) status.textContent = 'Derzeit sind keine Bilder in der bisherigen Galerie verfügbar.';
    } catch {
        status.textContent = 'Die bisherige Bildergalerie ist derzeit nicht verfügbar. Öffentlich freigegebene Fotogalerien findest du im Picdrop-Bereich oben.';
    }
}
document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
document.getElementById('lightbox').addEventListener('click', event => { if (event.target.id === 'lightbox') closeLightbox(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeLightbox(); });
void loadGallery();

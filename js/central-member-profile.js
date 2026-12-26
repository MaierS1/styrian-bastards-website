(() => {
    'use strict';
    const link = document.getElementById('central-profile-link');
    const status = document.getElementById('central-profile-status');
    const archive = document.getElementById('central-profile-archive');
    const assistant = document.getElementById('central-assistant-link');
    if (!link || !status || !archive || !assistant) return;
    if (location.protocol !== 'https:' || location.port !== '') {
        status.textContent = 'Dieser Mitgliederzugang ist nur über die freigegebene HTTPS-Homepage verfügbar.';
        return;
    }
    const host = location.hostname;
    const isProduction = ['styrian-bastards.at', 'www.styrian-bastards.at'].includes(host);
    const isStaging = ['central-profile-v2.styrian-bastards-website.pages.dev', 'member-portal-refresh.styrian-bastards-website.pages.dev'].includes(host);
    if (!isProduction && !isStaging) {
        status.textContent = 'Dieser Vorschau-Host ist nicht für die Mitgliederanmeldung freigegeben.';
        return;
    }
    // Fixed destinations only; never forward a URL parameter, token, identity or credentials.
    link.href = isProduction ? 'https://v2.app.styrian-bastards.at/mein-profil' :
        'https://styrian-bastards-manager-v2-mcqv-git-f-c6a6a0-maiers1s-projects.vercel.app/mein-profil';
    assistant.href = isProduction ? 'https://v2.app.styrian-bastards.at/virtual-bastard' :
        'https://styrian-bastards-manager-v2-mcqv-git-f-c6a6a0-maiers1s-projects.vercel.app/virtual-bastard';
    link.hidden = false;
    assistant.hidden = false;
    status.textContent = isProduction ?
        'Wenn du bereits in V2 angemeldet bist, öffnet sich direkt dein Profil.' :
        'Staging-Vorschau: Es wird ausschließlich das V2-Testsystem geöffnet.';
    archive.hidden = !isProduction;
})();

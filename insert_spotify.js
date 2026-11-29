const fs = require('fs');

let html = fs.readFileSync('index.html', 'utf8');

const spotifyWidget = `<div style="padding: 16px 20px; border-radius: var(--containerRadius); background: var(--containerColor); border: var(--containerBorder); display: flex; align-items: center; gap: 14px; margin-bottom: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.4); backdrop-filter: blur(10px);">
  <div style="position: relative; width: 44px; height: 44px; border-radius: 8px; background: #121212; display: flex; align-items: center; justify-content: center; border: 1px solid rgba(255,255,255,0.1); flex-shrink: 0;">
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="#1DB954"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.6 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.3 1.02zm1.44-3.3c-.301.42-.841.6-1.26.3-3.239-1.98-8.159-2.58-11.939-1.44-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14 4.2-1.26 9.6-0.6 13.38 1.68.42.24.54.84.36 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.3c-.6.18-1.2-.18-1.38-.78-.18-.6.18-1.2.78-1.38 4.2-1.26 11.4-0.96 15.66 1.56.54.3.72 1.02.42 1.56-.3.54-1.02.72-1.56.42z"/></svg>
  </div>
  <div style="flex: 1; min-width: 0;">
    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #1DB954; font-weight: 700; display: flex; align-items: center; gap: 6px; margin-bottom: 2px;">
      <span style="width: 6px; height: 6px; background: #1DB954; border-radius: 50%; display: inline-block; box-shadow: 0 0 8px #1DB954;"></span>
      Listening on Spotify
    </div>
    <div style="font-size: 14px; color: var(--textColor); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">SMOKEDOPE2016 - Eastbay</div>
    <div style="font-size: 12px; color: var(--textColorDarker); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">BALACLAVA (Deluxe)</div>
  </div>
  <a href="https://open.spotify.com" target="_blank" rel="noopener noreferrer" style="padding: 8px 12px; background: rgba(29, 185, 84, 0.15); border: 1px solid rgba(29, 185, 84, 0.3); border-radius: 8px; color: #1DB954; font-size: 12px; font-weight: 600; text-decoration: none; display: flex; align-items: center; gap: 4px;">
    Open
  </a>
</div>
<div class="GUNS__8a-508a5a8b-48f1ae79-21397f4c" data-reveal-part="audio-lyrics"`;

// Check if already inserted
if (html.includes('Listening on Spotify')) {
  console.log('Spotify widget already present.');
} else {
  const target = '<div class="GUNS__8a-508a5a8b-48f1ae79-21397f4c" data-reveal-part="audio-lyrics"';
  if (html.includes(target)) {
    html = html.replace(target, spotifyWidget);
    fs.writeFileSync('index.html', html, 'utf8');
    console.log('Successfully inserted Spotify widget above audio-lyrics.');
  } else {
    console.error('Target audio-lyrics element not found!');
  }
}

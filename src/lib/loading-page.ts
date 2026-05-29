export function renderLoadingPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Selah</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="refresh" content="3" />
    <style>
      body { font: 14px/1.5 system-ui, -apple-system, sans-serif; background: #FAF8F4; color: #6b6256; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .wrap { text-align: center; display: flex; flex-direction: column; gap: 1rem; align-items: center; }
      .dots { display: flex; gap: 6px; }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: #b8a98a; opacity: 0.6; animation: pulse 1.4s ease-in-out infinite; }
      .dot:nth-child(2) { animation-delay: 0.2s; }
      .dot:nth-child(3) { animation-delay: 0.4s; }
      @keyframes pulse { 0%, 100% { opacity: 0.3; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1); } }
      p { margin: 0; font-size: 13px; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>
      <p>Just a moment</p>
    </div>
  </body>
</html>`;
}

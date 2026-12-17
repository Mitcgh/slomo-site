# slomo.tech

The SloMo Zone website: Touch To Slow for sports video, with a live demo.

A static site with no build step. `index.html` is the page; the video, poster, logo, icons and share picture sit beside it.

Hosted with GitHub Pages from the `main` branch. `CNAME` tells GitHub the site lives at slomo.tech.

The clip is played by `tts-engine.js`, which decodes the video itself (WebCodecs) and paints frames to a canvas, so touch answers on the next screen refresh. Browsers that cannot do this, and any clip the engine fails on, fall back to the browser's own video player.

Where in a clip the touches happened is added up by `tts-moments.js`, shared by the home page, replay pages (`r/`) and Zone pages (`zone/`): for each quarter of a second, how long the clip was slowed there and how many times someone ran back to it. It goes to the server with the usage note each page already sends, and the server adds it to the clip's totals. Its tests run with `node --test tests/*.test.js`.

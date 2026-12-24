// Shared by the content script and the popup (kept in chrome.storage.sync).
// eslint-disable-next-line no-unused-vars
const DEEPSKY_DEFAULTS = {
  enabled: true,
  sound: true,   // sea, hull and lamps, only while diving
  vol: 60,       // 0-100, master
  music: 55,     // 0-100, the music under it
  px: 240,       // render height in pixels
  fps: 30,       // frame cap behind the feed (diving runs uncapped)
  glass: 70,     // opacity of the panel behind the feed, 0-100
  blur: 6,       // blur behind the feed, px
  posts: true,   // posts from people you follow swim up as glowing animals
  handle: '',    // whose follows; blank = the account signed in to bsky.app
};

// Settings that change the sea page itself (the rest only restyle Bluesky).
// eslint-disable-next-line no-unused-vars
const DEEPSKY_RELOAD = ['enabled', 'px', 'fps', 'posts', 'handle'];

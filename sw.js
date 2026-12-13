const CACHE = 'sixb-run-v63';

const CORE = [
  './index.html',
  './manifest-6b.webmanifest',
  './assets/icons/icon-xmas-192.png',
  './assets/icons/icon-xmas-512.png',
  './css/style.css',
  './js/config.js',
  './js/audio.js',
  './js/game.js',
  './js/3d.js',
  './assets/models/runner.glb',
  './assets/models/school_hall.glb',
  './assets/models/school_props.glb',
  'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/utils/BufferGeometryUtils.js',
  './js/vc.js',
  './assets/audio/infaz-jumpscare.mp3',
  './assets/img/duran.png',
  './assets/img/kosan.png',
  './assets/img/poci.png',
  './assets/img/seyit.png',
  './assets/img/sinif.jpg',
  './assets/img/yakalanmis.png',
  './assets/img/sigma_jane.webp',
  './assets/img/ali_surucu.jpg',
  './assets/img/yavuz.png',
  './assets/img/emir.png',
  './assets/img/niyazi.png',
  './assets/img/yeni_mustafa_resmi.png',
  './assets/img/ahmet_deniz.png',
  './assets/img/ahmet_bugra.png',
  './assets/img/buglem.png',
  './assets/img/elif_irem.png',
  './assets/img/ezra_zeren.png',
  './assets/img/muhammed_ali.png',
  './assets/img/kutay.png',
  './assets/img/cemre.png',
  './assets/img/merve.png',
  './assets/img/kid67.png',
  './assets/img/jumpscare.jpg',
  './assets/img/fnaf-1-map-reference.jpg',
  './assets/audio/nefes_kahkaha.mp3',
  './assets/audio/rockstarbradar.mp3',
];

function put(req, res) {
  if (!res || !res.ok || res.status !== 200 || res.headers.get('content-range')) return;
  caches.open(CACHE).then(c => c.put(req, res)).catch(() => {});
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(u => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isThree = url.origin === 'https://cdn.jsdelivr.net' && url.pathname.startsWith('/npm/three@0.187.0/');
  if (url.origin !== self.location.origin && !isThree) return;
  if (req.headers.has('range')) return;

  if (isThree) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      put(req, res.clone());
      return res;
    })());
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(r => { put(req, r.clone()); return r; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith((async () => {
    // js/css: önce ağdan al (güncel kod hemen gelsin), ağ yoksa önbellek
    if (/\.(?:js|css)$/.test(url.pathname)) {
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        put(req, r.clone());
        return r;
      } catch (err) {
        const old = await caches.match(req);
        return old || Response.error();
      }
    }
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      put(req, r.clone());
      return r;
    } catch (err) {
      return Response.error();
    }
  })());
});


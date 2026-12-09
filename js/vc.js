/* =====================================================================
   6/B RUN · Düello bağlantısı: görüntülü konuşma (WebRTC)
   Eşleştirme mesajları Supabase Realtime "broadcast" üzerinden gider.
   Görüntü ve ses sunucuya kaydedilmez; iki cihaz arasında akar.
   Bağlantı iki taraf da odaya girince kurulur; kamera ve mikrofon
   bundan bağımsız, istenildiği zaman ayrı ayrı açılıp kapatılır.
   ===================================================================== */
(function () {
'use strict';
const ICE = window.RTC_ICE || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

window.DuelLink = function (opt) {          // { offerer, oppName, onReady(ts) }
  const sid = rnd();
  let ws = null, topic = '', joined = false, ref = 0, dead = false, allowed = true, errMsg = '', errTimer = 0;
  let camTrack = null, micTrack = null, busy = { cam: false, mic: false };
  let oppCam = false, oppMic = false;
  let pc = null, readyAt = 0, readyUntil = 0, queue = Promise.resolve();
  const sendStream = new MediaStream();

  const box = document.createElement('div');
  box.id = 'vc'; box.className = 'lobby';
  box.innerHTML =
    '<div class="vtile"><video class="vr" autoplay playsinline></video><span class="vwait"></span><small class="vname"></small></div>' +
    '<div class="vtile me"><video class="vl" autoplay playsinline muted></video><small>SEN · VC3</small></div>' +
    '<div class="vbtns"><button type="button" class="vcam">📷 KAPALI</button>' +
    '<button type="button" class="vmic">🎤 KAPALI</button></div>';
  document.getElementById('wrap').appendChild(box);
  const q = s => box.querySelector(s);
  const vr = q('.vr'), vl = q('.vl'), note = q('.vwait'), camBtn = q('.vcam'), micBtn = q('.vmic'), nameEl = q('.vname');

  function status() {
    const conn = !!pc && pc.connectionState === 'connected';
    let t = '';
    if (errMsg) t = errMsg;
    else if (!pc) t = 'RAKİP BEKLENİYOR…';
    else if (pc.connectionState === 'disconnected') t = 'BAĞLANTI KOPTU, YENİDEN DENENİYOR…';
    else if (!conn) t = 'BAĞLANIYOR…';
    else if (!oppCam) t = 'RAKİBİN KAMERASI KAPALI';
    note.textContent = t;
    vr.style.visibility = conn && oppCam ? 'visible' : 'hidden';
    nameEl.textContent = opt.oppName + (conn && !oppMic ? ' 🔇' : '');
    camBtn.hidden = micBtn.hidden = !allowed;
    camBtn.textContent = camTrack ? '📷 AÇIK' : '📷 KAPALI';
    micBtn.textContent = micTrack ? '🎤 AÇIK' : '🎤 KAPALI';
  }
  function setErr(msg) {
    errMsg = msg; status();
    clearTimeout(errTimer);
    errTimer = setTimeout(() => { errMsg = ''; status(); }, 5000);
  }

  /* ---------- sinyal kanalı ---------- */
  function push(event, payload, t) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: String(++ref), join_ref: '1' }));
  }
  const send = data => { if (joined) push('broadcast', { type: 'broadcast', event: 'sig', payload: data }); };
  const sendSt = () => send({ t: 'st', cam: !!camTrack, mic: !!micTrack });
  function connect() {
    if (dead || !topic) return;
    const c = window.SB_CONFIG;
    ws = new WebSocket(c.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(c.key) + '&vsn=1.0.0');
    ws.onopen = () => push('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } });
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.topic !== topic) return;
      if (m.event === 'phx_reply' && m.payload.status === 'ok') joined = true;
      else if (m.event === 'broadcast' && m.payload.event === 'sig') {
        queue = queue.then(() => handle(m.payload.payload)).catch(() => {});
      }
    };
    ws.onclose = () => { joined = false; if (!dead) setTimeout(connect, 1500); };
  }

  /* ---------- WebRTC ---------- */
  function applyTracks(p) {
    if (!p) return;
    if (p.sa) p.sa.replaceTrack(micTrack).catch(() => {});
    if (p.sv) p.sv.replaceTrack(camTrack).catch(() => {});
  }
  function dropPeer() {
    if (pc) { pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null; pc.close(); pc = null; }
    vr.srcObject = null;
    status();
  }
  function newPeer(cid, peerSid, makeOffer) {
    dropPeer();
    const p = new RTCPeerConnection({ iceServers: ICE, iceCandidatePoolSize: 2 });
    p.cid = cid; p.peerSid = peerSid; p.born = Date.now(); p.q = [];
    p.remote = new MediaStream();
    vr.srcObject = p.remote;
    if (makeOffer) {
      // ses ve görüntü hatları baştan açılır; kamera/mikrofon sonradan track değiştirilerek takılır
      p.sa = p.addTransceiver('audio', { direction: 'sendrecv', streams: [sendStream] }).sender;
      p.sv = p.addTransceiver('video', { direction: 'sendrecv', streams: [sendStream] }).sender;
      applyTracks(p);
    }
    p.onicecandidate = e => { if (e.candidate) send({ t: 'ice', cid, c: e.candidate.toJSON() }); };
    p.ontrack = e => {
      if (!p.remote.getTracks().includes(e.track)) p.remote.addTrack(e.track);
      vr.muted = false; vr.volume = 1;
      playRemote();
    };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'failed' || p.connectionState === 'closed') { dropPeer(); return; }
      if (p.connectionState === 'connected') { playRemote(); sendSt(); }
      if (p.connectionState === 'disconnected') setTimeout(() => { if (pc === p && p.connectionState !== 'connected') dropPeer(); }, 6000);
      status();
    };
    pc = p;
    status();
    return p;
  }
  // tarayıcı sesli oynatmayı engellerse bir sonraki dokunuşta tekrar dene
  function playRemote() {
    const pr = vr.play();
    if (pr && pr.catch) pr.catch(() => {
      document.addEventListener('pointerdown', () => { vr.play().catch(() => {}); }, { once: true });
    });
  }
  async function flush(p) {
    for (const c of p.q.splice(0)) { try { await p.addIceCandidate(c); } catch (e) {} }
  }
  async function handle(m) {
    if (dead || !m) return;
    if (m.t === 'ready') { opt.onReady(m.at); return; }
    if (m.t === 'st') { oppCam = !!m.cam; oppMic = !!m.mic; status(); return; }
    if (m.t === 'bye') { oppCam = oppMic = false; dropPeer(); return; }
    if (m.t === 'hi' && opt.offerer) {
      const stale = pc && Date.now() - pc.born > 8000 && m.cid !== pc.cid;
      if (!pc || pc.peerSid !== m.sid || stale) {
        const p = newPeer(rnd(), m.sid, true);
        await p.setLocalDescription(await p.createOffer());
        send({ t: 'offer', cid: p.cid, sid, to: m.sid, sdp: p.localDescription.sdp });
      }
    } else if (m.t === 'offer' && !opt.offerer && m.to === sid) {
      const p = newPeer(m.cid, m.sid, false);
      await p.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      p.getTransceivers().forEach(tr => {
        try { tr.direction = 'sendrecv'; } catch (e) {}
        const k = tr.receiver && tr.receiver.track && tr.receiver.track.kind;
        if (k === 'audio') p.sa = tr.sender; else if (k === 'video') p.sv = tr.sender;
      });
      applyTracks(p);
      await p.setLocalDescription(await p.createAnswer());
      send({ t: 'answer', cid: p.cid, sdp: p.localDescription.sdp });
      await flush(p);
    } else if (pc && m.cid === pc.cid && m.t === 'answer' && pc.signalingState === 'have-local-offer') {
      await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      await flush(pc);
    } else if (pc && m.cid === pc.cid && m.t === 'ice') {
      pc.q.push(m.c);
      if (pc.remoteDescription) await flush(pc);
    }
  }

  /* ---------- kamera / mikrofon: birbirinden bağımsız aç-kapat ---------- */
  function stopTrack(kind) {
    if (kind === 'cam') { if (camTrack) camTrack.stop(); camTrack = null; vl.srcObject = null; }
    else { if (micTrack) micTrack.stop(); micTrack = null; }
    applyTracks(pc);
    sendSt();
    status();
  }
  async function toggle(kind) {
    if (kind === 'cam' ? camTrack : micTrack) { stopTrack(kind); return; }
    if (busy[kind]) return;
    busy[kind] = true;
    errMsg = ''; status();
    const what = kind === 'cam' ? 'KAMERA' : 'MİKROFON';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NoApi' };
      const c = kind === 'cam'
        ? { video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } } }
        : { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
      const s = await navigator.mediaDevices.getUserMedia(c);
      const tr = s.getTracks()[0];
      if (dead || !tr) { s.getTracks().forEach(t => t.stop()); return; }
      tr.onended = () => { if ((kind === 'cam' ? camTrack : micTrack) === tr) stopTrack(kind); };  // cihaz çıkarıldı / izin geri alındı
      if (kind === 'cam') {
        camTrack = tr;
        vl.srcObject = new MediaStream([tr]);
        vl.play().catch(() => {});
      } else micTrack = tr;
      applyTracks(pc);
      sendSt();
      status();
    } catch (e) {
      const n = e && e.name;
      setErr(n === 'NotAllowedError' || n === 'SecurityError' ? what + ' İZNİ VERİLMEDİ · TARAYICI AYARLARINDAN AÇ'
           : n === 'NotFoundError' || n === 'OverconstrainedError' ? what + ' BULUNAMADI'
           : n === 'NotReadableError' || n === 'AbortError' ? what + ' BAŞKA UYGULAMADA AÇIK'
           : n === 'NoApi' ? 'BU TARAYICI DESTEKLEMİYOR (HTTPS GEREKİR)'
           : what + ' AÇILAMADI');
    } finally { busy[kind] = false; }
  }
  camBtn.onclick = () => toggle('cam');
  micBtn.onclick = () => toggle('mic');

  let beats = 0;
  const timer = setInterval(() => {
    beats++;
    if (readyAt && Date.now() < readyUntil) send({ t: 'ready', at: readyAt });
    if (!pc || pc.connectionState !== 'connected') send({ t: 'hi', sid, cid: pc ? pc.cid : null });
    sendSt();
    if (beats % 20 === 0) push('heartbeat', {}, 'phoenix');
  }, 1200);

  const api = {
    setRoom(room) { if (!topic && !dead) { topic = 'realtime:' + room; connect(); } },
    setAllowed(v) { allowed = !!v; status(); },
    setReady(at) { readyAt = at; readyUntil = Date.now() + 120000; send({ t: 'ready', at }); },
    layout(name) { if (box.className !== name) box.className = name; },
    destroy() {
      if (dead) return;
      if (camTrack) camTrack.stop();
      if (micTrack) micTrack.stop();
      camTrack = micTrack = null;
      send({ t: 'bye' });
      dropPeer();
      dead = true;
      clearInterval(timer);
      clearTimeout(errTimer);
      if (ws) ws.close();
      box.remove();
    }
  };
  addEventListener('pagehide', api.destroy);
  status();
  return api;
};
})();

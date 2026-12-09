/* =====================================================================
   6/B RUN · Düello bağlantısı: görüntülü konuşma (WebRTC)
   Eşleştirme mesajları Supabase Realtime "broadcast" üzerinden gider.
   Görüntü ve ses sunucuya kaydedilmez; iki cihaz arasında akar.
   ===================================================================== */
(function () {
'use strict';
const ICE = window.RTC_ICE || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

window.DuelLink = function (opt) {          // { offerer, oppName, onReady(ts) }
  const sid = rnd();
  let ws = null, topic = '', joined = false, ref = 0, dead = false, allowed = true, errMsg = '';
  let local = null, pc = null, camBusy = false, readyAt = 0, readyUntil = 0, queue = Promise.resolve();

  const box = document.createElement('div');
  box.id = 'vc'; box.className = 'lobby';
  box.innerHTML =
    '<div class="vtile"><video class="vr" autoplay playsinline></video><span class="vwait"></span><small class="vname"></small></div>' +
    '<div class="vtile me"><video class="vl" autoplay playsinline muted></video><small>SEN</small></div>' +
    '<div class="vbtns"><button type="button" class="vcam">📷 KAMERAYI AÇ</button>' +
    '<button type="button" class="vmic" hidden>🎤 AÇIK</button></div>';
  document.getElementById('wrap').appendChild(box);
  const q = s => box.querySelector(s);
  const vr = q('.vr'), vl = q('.vl'), note = q('.vwait'), camBtn = q('.vcam'), micBtn = q('.vmic');
  q('.vname').textContent = opt.oppName;

  function status() {
    let t = '';
    if (errMsg && !local) t = errMsg;
    else if (!local) t = 'KAMERAN KAPALI';
    else if (!pc) t = 'RAKİBİN KAMERASI BEKLENİYOR…';
    else if (pc.connectionState === 'disconnected') t = 'BAĞLANTI KOPTU, YENİDEN DENENİYOR…';
    else if (pc.connectionState !== 'connected') t = 'BAĞLANIYOR…';
    note.textContent = t;
    camBtn.hidden = !allowed;
    camBtn.textContent = local ? '✕ KAMERAYI KAPAT' : '📷 KAMERAYI AÇ';
    micBtn.hidden = !local;
  }

  /* ---------- sinyal kanalı ---------- */
  function push(event, payload, t) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: String(++ref), join_ref: '1' }));
  }
  const send = data => { if (joined) push('broadcast', { type: 'broadcast', event: 'sig', payload: data }); };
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
  function dropPeer() {
    if (pc) { pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null; pc.close(); pc = null; }
    vr.srcObject = null;
    status();
  }
  function newPeer(cid, peerSid) {
    dropPeer();
    const p = new RTCPeerConnection({ iceServers: ICE, iceCandidatePoolSize: 2 });
    p.cid = cid; p.peerSid = peerSid; p.born = Date.now(); p.q = [];
    local.getTracks().forEach(t => p.addTrack(t, local));
    p.onicecandidate = e => { if (e.candidate) send({ t: 'ice', cid, c: e.candidate.toJSON() }); };
    p.ontrack = e => {
      if (vr.srcObject !== e.streams[0]) vr.srcObject = e.streams[0];
      vr.muted = false; vr.volume = 1;
      playRemote();
    };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'failed' || p.connectionState === 'closed') { dropPeer(); return; }
      if (p.connectionState === 'connected') playRemote();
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
      const again = () => { vr.play().catch(() => {}); };
      document.addEventListener('pointerdown', again, { once: true });
    });
  }
  async function flush(p) {
    for (const c of p.q.splice(0)) { try { await p.addIceCandidate(c); } catch (e) {} }
  }
  async function handle(m) {
    if (dead || !m) return;
    if (m.t === 'ready') { opt.onReady(m.at); return; }
    if (m.t === 'bye') { dropPeer(); return; }
    if (!local) return;                       // kamerasını açmayanla bağlantı kurulmaz
    if (m.t === 'cam' && opt.offerer) {
      const stale = pc && Date.now() - pc.born > 8000 && m.cid !== pc.cid;
      if (!pc || pc.peerSid !== m.sid || stale) {
        const p = newPeer(rnd(), m.sid);
        await p.setLocalDescription(await p.createOffer());
        send({ t: 'offer', cid: p.cid, sid, to: m.sid, sdp: p.localDescription.sdp });
      }
    } else if (m.t === 'offer' && !opt.offerer && m.to === sid) {
      const p = newPeer(m.cid, m.sid);
      await p.setRemoteDescription({ type: 'offer', sdp: m.sdp });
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

  function camOff() {
    if (!local) return;
    local.getTracks().forEach(t => t.stop());
    local = null; vl.srcObject = null;
    send({ t: 'bye' });
    dropPeer();
  }
  camBtn.onclick = async () => {
    if (local) { camOff(); return; }
    if (camBusy) return;
    camBusy = true;
    errMsg = '';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NoApi' };
      const vid = { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } };
      const aud = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      let s = null, lastErr = null;
      // önce kamera+mikrofon, olmazsa sadece mikrofon, sonra sadece kamera
      for (const c of [{ video: vid, audio: aud }, { audio: aud }, { video: vid }]) {
        try { s = await navigator.mediaDevices.getUserMedia(c); break; } catch (e) { lastErr = e; if (e && e.name === 'NotAllowedError') break; }
      }
      if (!s) throw lastErr || { name: 'NotFoundError' };
      if (dead) { s.getTracks().forEach(t => t.stop()); return; }
      local = s; vl.srcObject = s; vl.play().catch(() => {});
      const a = s.getAudioTracks()[0];
      micBtn.textContent = a ? '🎤 AÇIK' : '🎤 YOK';
      micBtn.disabled = !a;
      status();
    } catch (e) {
      const n = e && e.name;
      errMsg = n === 'NotAllowedError' || n === 'SecurityError' ? 'İZİN VERİLMEDİ · TARAYICI AYARLARINDAN KAMERA/MİKROFONU AÇ'
             : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'KAMERA/MİKROFON BULUNAMADI'
             : n === 'NotReadableError' || n === 'AbortError' ? 'KAMERA/MİKROFON BAŞKA UYGULAMADA AÇIK'
             : n === 'NoApi' ? 'BU TARAYICI KAMERAYI DESTEKLEMİYOR (HTTPS GEREKİR)'
             : 'KAMERA/MİKROFON AÇILAMADI';
      status();
    } finally { camBusy = false; }
  };
  micBtn.onclick = () => {
    const a = local && local.getAudioTracks()[0];
    if (!a) return;
    a.enabled = !a.enabled;
    micBtn.textContent = a.enabled ? '🎤 AÇIK' : '🔇 KAPALI';
  };

  let beats = 0;
  const timer = setInterval(() => {
    beats++;
    if (readyAt && Date.now() < readyUntil) send({ t: 'ready', at: readyAt });
    if (local && (!pc || pc.connectionState !== 'connected')) send({ t: 'cam', sid, cid: pc ? pc.cid : null });
    if (beats % 20 === 0) push('heartbeat', {}, 'phoenix');
  }, 1200);

  const api = {
    setRoom(room) { if (!topic && !dead) { topic = 'realtime:' + room; connect(); } },
    setAllowed(v) { allowed = !!v; status(); },
    setReady(at) { readyAt = at; readyUntil = Date.now() + 120000; send({ t: 'ready', at }); },
    layout(name) { if (box.className !== name) box.className = name; },
    destroy() {
      if (dead) return;
      camOff();
      dead = true;
      clearInterval(timer);
      if (ws) ws.close();
      box.remove();
    }
  };
  addEventListener('pagehide', api.destroy);
  status();
  return api;
};
})();

/* Supabase projesi: vxymodscropiahngvmwt */
window.SB_CONFIG = {
  url: 'https://vxymodscropiahngvmwt.supabase.co',
  key: 'sb_publishable_olu0Yx4hpPE7bD77MrzEpw_9RaFX4AD'
};

/* WebRTC sunucuları. STUN tek başına mobil veri / okul-ev ağlarında yetmez;
   farklı ağlardaki herkesin bağlanabilmesi için TURN (yansıtıcı) gerekir.
   Aşağıdaki herkese açık Open Relay sunucusu deneme içindir. Kalıcı çözüm için
   metered.ca veya Cloudflare Calls'tan ücretsiz kendi TURN anahtarını al ve
   username/credential alanlarını değiştir. */
window.RTC_ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:openrelay.metered.ca:80'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'],
    username: 'openrelayproject', credential: 'openrelayproject' }
];

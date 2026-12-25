/* RESF-UPD-V1: autorização explícita no banner, sem dependência da captação comercial. */
(function(w,d){
  'use strict';
  if (typeof w.RESFCreateUPD !== 'function' || w.location.hostname !== 'www.morevibraresidencial.com.br' || w.location.protocol !== 'https:') return;
  function allowed(){try{return !!(w.MVConsent && w.MVConsent.allowed('analytics') && w.MVConsent.allowed('marketing') && w.MVConsent.allowed('upd') && w.MVConsent.signals().ad_user_data === 'granted');}catch(_){return false;}}
  var u=w.RESFCreateUPD({window:w,project:'mv',hasConsent:allowed});
  u.purgeExpired();
  function revoke(){if(!allowed())u.clear();}
  d.addEventListener('mv:consent-changed',revoke);
  w.addEventListener('pageshow',function(e){if(e.persisted)u.clear();});
  w.MVUPD=Object.freeze({allowed:allowed,stage:u.stage,consume:u.consume,read:u.read,clear:u.clear});
})(window,document);

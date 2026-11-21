/* VEYRO: recuperação quando o iPhone guardou uma versão antiga do app que não existe mais.
   Remove o service worker e o cache de arquivos (os dados do app ficam intactos) e recarrega. */
(function () {
  function msg(t) {
    try { document.body.innerHTML = '<div style="font-family:-apple-system,sans-serif;color:#F5F7FA;background:#0B0D10;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:32px"><div><div style="font-size:42px;color:#C6FF3D;font-weight:800">V</div><p>' + t + '</p></div></div>' } catch (e) {}
  }
  var key = 'veyro-recover-at'
  var last = Number(sessionStorage.getItem(key) || 0)
  if (Date.now() - last < 30000) { msg('Não consegui atualizar o VEYRO. Feche o app e abra de novo.'); return }
  sessionStorage.setItem(key, String(Date.now()))
  msg('Atualizando o VEYRO…')
  var p1 = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister() })) }) : Promise.resolve()
  p1.catch(function () {}).then(function () {
    return window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k) })) }) : null
  }).catch(function () {}).then(function () {
    location.replace(location.pathname + '?v=' + Date.now() + location.hash)
  })
})()

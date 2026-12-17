// 초대 페이지. 초대 코드는 주소의 # 뒤에 있어서 이 페이지를 주는 서버로는 전달되지 않는다.
// 앱을 받는 곳은 지금 내부 테스트 링크다. 스토어에 공개하면 join.html과 src/sync/index.js의 주소를 함께 바꾼다.
(function () {
  var APP = 'com.moduseries.comfortabletrip'
  var INSTALL = 'https://play.google.com/apps/internaltest/4701220103711267468'
  var raw = decodeURIComponent(location.hash.slice(1)).toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!/^[A-HJ-NP-Z2-9]{16}$/.test(raw)) {
    document.getElementById('ready').hidden = true
    document.getElementById('broken').hidden = false
    return
  }
  var pretty = raw.match(/.{4}/g).join('-')
  document.getElementById('code').textContent = pretty
  var open = document.getElementById('open')
  // 안드로이드 크롬·카카오톡 안의 브라우저는 intent 주소여야 앱이 열린다. 앱이 없으면 설치하는 곳으로 간다
  open.href = /Android/i.test(navigator.userAgent)
    ? 'intent://join?code=' + raw + '#Intent;scheme=' + APP + ';package=' + APP + ';S.browser_fallback_url=' + encodeURIComponent(INSTALL) + ';end'
    : APP + '://join?code=' + raw
  document.getElementById('web').href = './#/join/' + raw
  var copy = document.getElementById('copy')
  copy.addEventListener('click', function () {
    var done = function () { copy.textContent = '복사했어요' }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pretty).then(done, function () {})
  })
})()

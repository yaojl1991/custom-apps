// mail/oauthReturn.js
// Gmail 浏览器授权后“回到应用”的纯逻辑（不依赖 Electron，可单测）：
//   * 自定义协议 mailclient://oauth-done：授权成功页上的「返回邮件客户端」
//     按钮走这个协议，系统会把已在运行的客户端窗口带到前台；
//     没注册成功时点按钮什么也不会发生，页面上的 fallback 文案会告诉
//     用户手动关页面（主进程换好令牌后也会主动把窗口带到前台）。
//   * loopback 回调页会轮询 /oauth-status：令牌换好（done）才尝试关标签页
//     并跳协议；换令牌失败（error）则在页面上显示失败原因。
// 注意：window.close() 只有脚本打开的窗口才能关——系统浏览器里由
// shell.openExternal 打开的标签页一般关不掉，调用失败是正常的、静默的，
// 所以它只是“尽力而为”，真正把用户带回应用靠的是主进程 showWindow +
// 协议按钮，不依赖关标签页成功。
'use strict';

const PROTOCOL = 'mailclient';
const RETURN_URL = 'mailclient://oauth-done';

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 是不是点「返回邮件客户端」触发的协议地址（第二实例 argv / macOS open-url 里来的）。
function isOAuthReturnUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    return u.protocol === PROTOCOL + ':' && (u.hostname === 'oauth-done' || u.pathname === '/oauth-done' || url === RETURN_URL);
  } catch (_) { return false; }
}

// 回调页：轮询 /oauth-status，按换令牌结果更新标题。
// error 页：静态，显示失败原因 + 返回按钮，不轮询。
function oauthPage({ title, message, mode }) {
  const t = escapeHtml(title || (mode === 'error' ? '授权失败' : '正在完成授权'));
  const m = escapeHtml(message || '');
  const btn = `<p style="margin-top:28px"><a href="${RETURN_URL}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-size:18px;padding:12px 28px;border-radius:999px">返回邮件客户端</a></p>`;
  const fallback = '<p>如果页面没有自动跳回，可以点上面按钮，或直接关闭这个页面，回到邮件客户端继续。</p>';
  const poll = mode === 'pending' ? `<script>
    var done = false;
    function backToApp() {
      if (done) return; done = true;
      try { window.location.href = '${RETURN_URL}'; } catch (e) {}
      setTimeout(function () { try { window.close(); } catch (e) {} }, 400);
    }
    function showResult(title, message) {
      document.title = title;
      document.getElementById('resultTitle').textContent = title;
      document.getElementById('st').textContent = message;
    }
    function tick() {
      fetch('/oauth-status').then(function (r) { return r.json(); }).then(function (j) {
        if (j.status === 'done') {
          showResult('授权成功', '令牌已拿到，正在返回邮件客户端…');
          backToApp();
        } else if (j.status === 'error') {
          showResult('授权失败', j.message || '换取令牌失败，请重新授权。');
        } else { setTimeout(tick, 600); }
      }).catch(function () { setTimeout(tick, 1000); });
    }
    setTimeout(tick, 600);
  </script>` : '';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + t + '</title></head>' +
    '<body style="font-family:sans-serif;padding:40px;max-width:640px">' +
    '<h2 id="resultTitle">' + t + '</h2><p id="st">' + m + '</p>' + btn + fallback + poll + '</body></html>';
}

module.exports = { PROTOCOL, RETURN_URL, isOAuthReturnUrl, oauthPage };

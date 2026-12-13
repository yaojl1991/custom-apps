pub fn is_timeout_error(msg: &str) -> bool {
    let lower = msg.to_lowercase();
    lower.contains("etimedout")
        || lower.contains("econnrefused")
        || lower.contains("enotfound")
        || lower.contains("ehostunreach")
        || lower.contains("timed out")
        || lower.contains("timeout")
        || lower.contains("connection refused")
        || lower.contains("connect") && lower.contains("failed")
}

pub fn friendly_account_error(msg: &str, proxy_label: &str) -> String {
    let lower = msg.to_lowercase();
    let proxy = if proxy_label.is_empty() {
        String::new()
    } else {
        format!("（当前网络：{proxy_label}）")
    };
    if lower.contains("certificate") || lower.contains("invalidpeer") || lower.contains("unknownissuer") {
        return format!(
            "{msg}（证书验证失败：如网络经过代理/中转、中间设备换了证书，可在账号设置里开启「证书验证失败时仍连接」后重试；其他账号不受影响）{proxy}"
        );
    }
    if is_timeout_error(msg) {
        return format!(
            "{msg}（连不上服务器：如网络走中转/代理，请确认本地代理（Clash/V2Ray）在运行，或检查网络；应用启动时会自动探测本机常用代理端口{proxy}）"
        );
    }
    if lower.contains("unsafe login") {
        return format!(
            "{msg}（网易邮箱安全拦截：需先上报客户端 IMAP ID 或在网页版邮箱确认开启「客户端授权密码」）"
        );
    }
    if lower.contains("authenticationfailed")
        || lower.contains("invalid credentials")
        || lower.contains("invalid login")
        || lower.contains("authentication failed")
    {
        return format!(
            "{msg}（登录被拒：请确认网页版邮箱已开启 IMAP 且授权码/密码正确；Gmail 请确认开启 IMAP 或在账号设置里「重新授权」）"
        );
    }
    msg.to_string()
}

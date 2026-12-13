use serde::Serialize;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;

const COMMON_PROXY_PORTS: &[u16] = &[7890, 7891, 7892, 7893, 10809, 10808, 1080, 1081, 10810, 8080, 8118, 2080];
const PROBE_TARGET_HOST: &str = "oauth2.googleapis.com";
const PROBE_TARGET_PORT: u16 = 443;
const PROBE_TIMEOUT: Duration = Duration::from_millis(500);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyConfig {
    #[serde(rename = "type")]
    pub kind: String, // "http" | "socks5"
    pub host: String,
    pub port: u16,
}

impl ProxyConfig {
    pub fn label(&self) -> String {
        let k = if self.kind == "socks5" { "SOCKS5" } else { "HTTP" };
        format!("{k} {}:{}", self.host, self.port)
    }

    pub fn as_url(&self) -> String {
        if self.kind == "socks5" {
            format!("socks5://{}:{}", self.host, self.port)
        } else {
            format!("http://{}:{}", self.host, self.port)
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ProxyState {
    pub status: String, // "detecting" | "ready"
    pub proxy: Option<ProxyConfig>,
    pub source: String,
    pub text: String,
}

impl ProxyState {
    pub fn detecting() -> Self {
        Self {
            status: "detecting".into(),
            proxy: None,
            source: "正在探测本地代理…".into(),
            text: "正在探测本地代理…".into(),
        }
    }

    pub fn ready(proxy: Option<ProxyConfig>, source: String) -> Self {
        let text = if proxy.is_some() {
            format!("已自动使用{source}")
        } else {
            "直连（未检测到本地代理）".into()
        };
        Self {
            status: "ready".into(),
            proxy,
            source,
            text,
        }
    }
}

#[cfg(windows)]
fn read_windows_system_proxy() -> Option<ProxyConfig> {
    use std::ptr;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };

    let subkey: Vec<u16> = "Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\0"
        .encode_utf16()
        .collect();
    let mut hkey: HKEY = ptr::null_mut();
    let status = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut hkey) };
    if status != 0 {
        return None;
    }

    let mut enabled: u32 = 0;
    let mut enabled_len: u32 = 4;
    let enable_name: Vec<u16> = "ProxyEnable\0".encode_utf16().collect();
    let res_en = unsafe {
        RegQueryValueExW(
            hkey,
            enable_name.as_ptr(),
            ptr::null_mut(),
            ptr::null_mut(),
            &mut enabled as *mut u32 as *mut u8,
            &mut enabled_len,
        )
    };
    if res_en != 0 || enabled == 0 {
        unsafe { RegCloseKey(hkey) };
        return None;
    }

    let server_name: Vec<u16> = "ProxyServer\0".encode_utf16().collect();
    let mut buf = vec![0u16; 512];
    let mut buf_bytes: u32 = (buf.len() * 2) as u32;
    let res_srv = unsafe {
        RegQueryValueExW(
            hkey,
            server_name.as_ptr(),
            ptr::null_mut(),
            ptr::null_mut(),
            buf.as_mut_ptr() as *mut u8,
            &mut buf_bytes,
        )
    };
    unsafe { RegCloseKey(hkey) };
    if res_srv != 0 || buf_bytes == 0 {
        return None;
    }
    let len_u16 = (buf_bytes as usize / 2).min(buf.len());
    let raw = String::from_utf16_lossy(&buf[..len_u16])
        .trim_end_matches('\0')
        .trim()
        .to_string();
    parse_windows_proxy_string(&raw)
}

#[cfg(not(windows))]
fn read_windows_system_proxy() -> Option<ProxyConfig> {
    None
}

fn parse_windows_proxy_string(raw: &str) -> Option<ProxyConfig> {
    if raw.is_empty() {
        return None;
    }
    for part in raw.split(';') {
        let s = part.trim();
        if s.is_empty() {
            continue;
        }
        let (kind, addr) = if let Some((k, v)) = s.split_once('=') {
            let kl = k.trim().to_lowercase();
            let kind = if kl.starts_with("socks") { "socks5" } else { "http" };
            (kind, v.trim())
        } else {
            ("http", s)
        };
        let addr = addr
            .trim_start_matches("http://")
            .trim_start_matches("https://")
            .trim_start_matches("socks5://")
            .trim_start_matches("socks://");
        if let Some((host, port_s)) = addr.rsplit_once(':') {
            if let Ok(port) = port_s.parse::<u16>() {
                return Some(ProxyConfig {
                    kind: kind.to_string(),
                    host: host.to_string(),
                    port,
                });
            }
        }
    }
    None
}

async fn connect_http_tunnel(proxy: &ProxyConfig, target_host: &str, target_port: u16, dur: Duration) -> Result<TcpStream, String> {
    let mut stream = timeout(dur, TcpStream::connect((proxy.host.as_str(), proxy.port)))
        .await
        .map_err(|_| "代理连接超时".to_string())?
        .map_err(|e| format!("代理连接失败: {e}"))?;

    let req = format!(
        "CONNECT {target_host}:{target_port} HTTP/1.1\r\nHost: {target_host}:{target_port}\r\n\r\n"
    );
    timeout(dur, stream.write_all(req.as_bytes()))
        .await
        .map_err(|_| "代理握手超时".to_string())?
        .map_err(|e| format!("代理写入失败: {e}"))?;

    let mut header = Vec::with_capacity(256);
    let mut byte = [0u8; 1];
    loop {
        let n = timeout(dur, stream.read(&mut byte))
            .await
            .map_err(|_| "代理响应超时".to_string())?
            .map_err(|e| format!("代理读取失败: {e}"))?;
        if n == 0 {
            return Err("代理连接被关闭".to_string());
        }
        header.push(byte[0]);
        if header.ends_with(b"\r\n\r\n") {
            break;
        }
        if header.len() > 8192 {
            return Err("代理响应头过长".to_string());
        }
    }
    let first_line = String::from_utf8_lossy(&header)
        .lines()
        .next()
        .unwrap_or("")
        .to_string();
    if first_line.contains(" 200 ") || first_line.ends_with(" 200") {
        Ok(stream)
    } else {
        Err(format!("HTTP 代理拒绝连接: {first_line}"))
    }
}

async fn connect_socks5_tunnel(proxy: &ProxyConfig, target_host: &str, target_port: u16, dur: Duration) -> Result<TcpStream, String> {
    let mut stream = timeout(dur, TcpStream::connect((proxy.host.as_str(), proxy.port)))
        .await
        .map_err(|_| "SOCKS5 连接超时".to_string())?
        .map_err(|e| format!("SOCKS5 连接失败: {e}"))?;

    timeout(dur, stream.write_all(&[0x05, 0x01, 0x00]))
        .await
        .map_err(|_| "SOCKS5 握手超时".to_string())?
        .map_err(|e| format!("SOCKS5 写入失败: {e}"))?;

    let mut method_resp = [0u8; 2];
    timeout(dur, stream.read_exact(&mut method_resp))
        .await
        .map_err(|_| "SOCKS5 握手超时".to_string())?
        .map_err(|e| format!("SOCKS5 读取失败: {e}"))?;
    if method_resp != [0x05, 0x00] {
        return Err("SOCKS5 不支持无认证模式".to_string());
    }

    let host_bytes = target_host.as_bytes();
    if host_bytes.len() > 255 {
        return Err("目标域名过长".to_string());
    }
    let mut req = Vec::with_capacity(7 + host_bytes.len());
    req.extend_from_slice(&[0x05, 0x01, 0x00, 0x03, host_bytes.len() as u8]);
    req.extend_from_slice(host_bytes);
    req.extend_from_slice(&target_port.to_be_bytes());

    timeout(dur, stream.write_all(&req))
        .await
        .map_err(|_| "SOCKS5 请求超时".to_string())?
        .map_err(|e| format!("SOCKS5 请求失败: {e}"))?;

    let mut head = [0u8; 4];
    timeout(dur, stream.read_exact(&mut head))
        .await
        .map_err(|_| "SOCKS5 响应超时".to_string())?
        .map_err(|e| format!("SOCKS5 读取失败: {e}"))?;
    if head[0] != 0x05 || head[1] != 0x00 {
        return Err(format!("SOCKS5 CONNECT 失败: code={}", head[1]));
    }
    match head[3] {
        0x01 => {
            let mut b = [0u8; 6];
            let _ = timeout(dur, stream.read_exact(&mut b)).await;
        }
        0x03 => {
            let mut len = [0u8; 1];
            if timeout(dur, stream.read_exact(&mut len)).await.is_ok() {
                let mut rest = vec![0u8; len[0] as usize + 2];
                let _ = timeout(dur, stream.read_exact(&mut rest)).await;
            }
        }
        0x04 => {
            let mut b = [0u8; 18];
            let _ = timeout(dur, stream.read_exact(&mut b)).await;
        }
        _ => {}
    }
    Ok(stream)
}

async fn probe_port(port: u16) -> Option<ProxyConfig> {
    let http_cfg = ProxyConfig {
        kind: "http".into(),
        host: "127.0.0.1".into(),
        port,
    };
    if connect_http_tunnel(&http_cfg, PROBE_TARGET_HOST, PROBE_TARGET_PORT, PROBE_TIMEOUT)
        .await
        .is_ok()
    {
        return Some(http_cfg);
    }
    let socks_cfg = ProxyConfig {
        kind: "socks5".into(),
        host: "127.0.0.1".into(),
        port,
    };
    if connect_socks5_tunnel(&socks_cfg, PROBE_TARGET_HOST, PROBE_TARGET_PORT, PROBE_TIMEOUT)
        .await
        .is_ok()
    {
        return Some(socks_cfg);
    }
    None
}

pub async fn detect_proxy() -> ProxyState {
    if let Some(sys) = read_windows_system_proxy() {
        let ok = if sys.kind == "socks5" {
            connect_socks5_tunnel(&sys, PROBE_TARGET_HOST, PROBE_TARGET_PORT, Duration::from_millis(800))
                .await
                .is_ok()
        } else {
            connect_http_tunnel(&sys, PROBE_TARGET_HOST, PROBE_TARGET_PORT, Duration::from_millis(800))
                .await
                .is_ok()
        };
        if ok {
            let label = sys.label();
            return ProxyState::ready(Some(sys), format!("系统代理 {label}"));
        }
    }

    let mut handles = Vec::with_capacity(COMMON_PROXY_PORTS.len());
    for &port in COMMON_PROXY_PORTS {
        handles.push(tokio::spawn(async move { probe_port(port).await }));
    }
    for h in handles {
        if let Ok(Some(found)) = h.await {
            let label = found.label();
            return ProxyState::ready(Some(found), format!("本地代理 {label}（自动探测）"));
        }
    }
    ProxyState::ready(None, String::new())
}

pub async fn connect_tcp_or_proxy(
    host: &str,
    port: u16,
    proxy: Option<&ProxyConfig>,
    dur: Duration,
) -> Result<TcpStream, String> {
    if let Some(p) = proxy {
        if p.kind == "socks5" {
            return connect_socks5_tunnel(p, host, port, dur).await;
        }
        return connect_http_tunnel(p, host, port, dur).await;
    }
    timeout(dur, TcpStream::connect((host, port)))
        .await
        .map_err(|_| format!("connect ETIMEDOUT {host}:{port}"))?
        .map_err(|e| format!("连接 {host}:{port} 失败: {e}"))
}

pub struct LocalForwarder {
    pub port: u16,
    shutdown_tx: Option<tokio::sync::oneshot::Sender<()>>,
}

impl Drop for LocalForwarder {
    fn drop(&mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
}

pub async fn start_local_forwarder(
    target_host: String,
    target_port: u16,
    proxy: ProxyConfig,
) -> Result<LocalForwarder, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("启动本地转发失败: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("获取转发端口失败: {e}"))?
        .port();
    let (tx, mut rx) = tokio::sync::oneshot::channel::<()>();

    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = &mut rx => break,
                accepted = listener.accept() => {
                    let Ok((mut client_stream, _)) = accepted else { break };
                    let h = target_host.clone();
                    let p = proxy.clone();
                    tokio::spawn(async move {
                        if let Ok(mut remote) = connect_tcp_or_proxy(&h, target_port, Some(&p), Duration::from_secs(15)).await {
                            let _ = tokio::io::copy_bidirectional(&mut client_stream, &mut remote).await;
                        }
                    });
                }
            }
        }
    });

    Ok(LocalForwarder {
        port,
        shutdown_tx: Some(tx),
    })
}

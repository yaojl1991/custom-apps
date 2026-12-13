use std::sync::OnceLock;
use tauri::image::Image;
use tauri::{AppHandle, Manager};

const ICON_PNG: &[u8] = include_bytes!("../icons/icon.png");
const BADGE_SIZE: u32 = 128;

struct BaseIcon {
    rgba: Vec<u8>,
}

fn base_icon() -> Option<&'static BaseIcon> {
    static CACHE: OnceLock<Option<BaseIcon>> = OnceLock::new();
    CACHE
        .get_or_init(|| {
            let img = Image::from_bytes(ICON_PNG).ok()?;
            let src = img.rgba();
            let sw = img.width();
            let sh = img.height();
            if sw == 0 || sh == 0 {
                return None;
            }
            // 双线性缩放到 128x128 作为合成底图，保证任务栏与托盘清晰度与合成速度
            let mut dst = vec![0u8; (BADGE_SIZE * BADGE_SIZE * 4) as usize];
            for y in 0..BADGE_SIZE {
                let sy = (y as f32 + 0.5) * (sh as f32 / BADGE_SIZE as f32) - 0.5;
                let y0 = (sy.floor() as i32).clamp(0, sh as i32 - 1) as u32;
                let y1 = (y0 + 1).min(sh - 1);
                let fy = (sy - y0 as f32).clamp(0.0, 1.0);
                for x in 0..BADGE_SIZE {
                    let sx = (x as f32 + 0.5) * (sw as f32 / BADGE_SIZE as f32) - 0.5;
                    let x0 = (sx.floor() as i32).clamp(0, sw as i32 - 1) as u32;
                    let x1 = (x0 + 1).min(sw - 1);
                    let fx = (sx - x0 as f32).clamp(0.0, 1.0);
                    let i00 = ((y0 * sw + x0) * 4) as usize;
                    let i10 = ((y0 * sw + x1) * 4) as usize;
                    let i01 = ((y1 * sw + x0) * 4) as usize;
                    let i11 = ((y1 * sw + x1) * 4) as usize;
                    let di = ((y * BADGE_SIZE + x) * 4) as usize;
                    for c in 0..4 {
                        let v0 = src[i00 + c] as f32 * (1.0 - fx) + src[i10 + c] as f32 * fx;
                        let v1 = src[i01 + c] as f32 * (1.0 - fx) + src[i11 + c] as f32 * fx;
                        dst[di + c] = (v0 * (1.0 - fy) + v1 * fy).round().clamp(0.0, 255.0) as u8;
                    }
                }
            }
            Some(BaseIcon { rgba: dst })
        })
        .as_ref()
}

/// 5x7 像素字模（每行 5 bit）
fn glyph(ch: char) -> [u8; 7] {
    match ch {
        '0' => [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
        '1' => [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
        '2' => [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
        '3' => [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
        '4' => [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
        '5' => [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
        '6' => [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
        '7' => [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
        '8' => [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
        '9' => [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
        '+' => [0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000],
        _ => [0; 7],
    }
}

fn blend_pixel(buf: &mut [u8], x: i32, y: i32, r: u8, g: u8, b: u8, alpha: f32) {
    if x < 0 || y < 0 || x >= BADGE_SIZE as i32 || y >= BADGE_SIZE as i32 || alpha <= 0.0 {
        return;
    }
    let idx = ((y as u32 * BADGE_SIZE + x as u32) * 4) as usize;
    let a = alpha.clamp(0.0, 1.0);
    let dst_a = buf[idx + 3] as f32 / 255.0;
    let out_a = a + dst_a * (1.0 - a);
    if out_a <= 0.0001 {
        return;
    }
    buf[idx] = ((r as f32 * a + buf[idx] as f32 * dst_a * (1.0 - a)) / out_a).round() as u8;
    buf[idx + 1] = ((g as f32 * a + buf[idx + 1] as f32 * dst_a * (1.0 - a)) / out_a).round() as u8;
    buf[idx + 2] = ((b as f32 * a + buf[idx + 2] as f32 * dst_a * (1.0 - a)) / out_a).round() as u8;
    buf[idx + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
}

/// 生成带右上角未读数字角标的图标（unread == 0 时返回原图）
pub fn build_badged_icon(unread: usize) -> Option<Image<'static>> {
    let base = base_icon()?;
    let mut buf = base.rgba.clone();
    if unread == 0 {
        return Some(Image::new_owned(buf, BADGE_SIZE, BADGE_SIZE));
    }

    let text = if unread > 99 {
        "99+".to_string()
    } else {
        unread.to_string()
    };
    let chars: Vec<char> = text.chars().collect();

    // 右上角圆角胶囊参数（1 位数字为正圆，多位数字横向拉宽）
    let r: f32 = 28.0;
    let border: f32 = 3.5;
    let extra_w: f32 = match chars.len() {
        1 => 0.0,
        2 => 18.0,
        _ => 34.0,
    };
    let cy: f32 = 32.0;
    let cx_right: f32 = BADGE_SIZE as f32 - r - border - 1.0;
    let cx_left: f32 = cx_right - extra_w;

    // 抗锯齿绘制白色外描边 + 鲜红底色
    let min_x = (cx_left - r - border - 2.0).floor() as i32;
    let max_x = (cx_right + r + border + 2.0).ceil() as i32;
    let min_y = (cy - r - border - 2.0).floor() as i32;
    let max_y = (cy + r + border + 2.0).ceil() as i32;
    for y in min_y..=max_y {
        for x in min_x..=max_x {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let clamped_x = px.clamp(cx_left, cx_right);
            let dist = ((px - clamped_x).powi(2) + (py - cy).powi(2)).sqrt();
            if dist <= r + border + 1.0 {
                let outer_a = (r + border + 0.5 - dist).clamp(0.0, 1.0);
                if outer_a > 0.0 {
                    blend_pixel(&mut buf, x, y, 255, 255, 255, outer_a);
                }
                let inner_a = (r + 0.5 - dist).clamp(0.0, 1.0);
                if inner_a > 0.0 {
                    blend_pixel(&mut buf, x, y, 218, 28, 28, inner_a);
                }
            }
        }
    }

    // 居中绘制白色粗体数字
    let scale: i32 = if chars.len() >= 3 { 4 } else { 5 };
    let gap: i32 = if chars.len() >= 3 { 3 } else { 4 };
    let char_w = 5 * scale;
    let total_w = chars.len() as i32 * char_w + (chars.len() as i32 - 1) * gap;
    let total_h = 7 * scale;
    let center_x = ((cx_left + cx_right) / 2.0).round() as i32;
    let start_x = center_x - total_w / 2;
    let start_y = cy.round() as i32 - total_h / 2;

    for (ci, &ch) in chars.iter().enumerate() {
        let g = glyph(ch);
        let gx0 = start_x + ci as i32 * (char_w + gap);
        for (row, &bits) in g.iter().enumerate() {
            for col in 0..5 {
                if (bits >> (4 - col)) & 1 == 1 {
                    let px0 = gx0 + col * scale;
                    let py0 = start_y + row as i32 * scale;
                    for dy in 0..scale {
                        for dx in 0..scale {
                            blend_pixel(&mut buf, px0 + dx, py0 + dy, 255, 255, 255, 1.0);
                        }
                    }
                }
            }
        }
    }

    Some(Image::new_owned(buf, BADGE_SIZE, BADGE_SIZE))
}

/// 生成托盘专用图标：有未读时在右下角绘制醒目的鲜红色圆点，未读为 0 返回原图
pub fn build_tray_icon(unread: usize) -> Option<Image<'static>> {
    let base = base_icon()?;
    let mut buf = base.rgba.clone();
    if unread == 0 {
        return Some(Image::new_owned(buf, BADGE_SIZE, BADGE_SIZE));
    }

    let r: f32 = 26.0;
    let border: f32 = 3.5;
    let cx: f32 = BADGE_SIZE as f32 - r - border - 2.0;
    let cy: f32 = BADGE_SIZE as f32 - r - border - 2.0;

    let min_x = (cx - r - border - 2.0).floor() as i32;
    let max_x = (cx + r + border + 2.0).ceil() as i32;
    let min_y = (cy - r - border - 2.0).floor() as i32;
    let max_y = (cy + r + border + 2.0).ceil() as i32;
    for y in min_y..=max_y {
        for x in min_x..=max_x {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let dist = ((px - cx).powi(2) + (py - cy).powi(2)).sqrt();
            if dist <= r + border + 1.0 {
                let outer_a = (r + border + 0.5 - dist).clamp(0.0, 1.0);
                if outer_a > 0.0 {
                    blend_pixel(&mut buf, x, y, 255, 255, 255, outer_a);
                }
                let inner_a = (r + 0.5 - dist).clamp(0.0, 1.0);
                if inner_a > 0.0 {
                    blend_pixel(&mut buf, x, y, 238, 22, 44, inner_a);
                }
            }
        }
    }

    Some(Image::new_owned(buf, BADGE_SIZE, BADGE_SIZE))
}

/// 同步更新任务栏窗口图标（右上角数字角标）、系统托盘图标（右下角红点）与悬停提示
pub fn apply_unread_badge(app: &AppHandle, unread: usize, en: bool) {
    if let Some(icon) = build_badged_icon(unread) {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.set_icon(icon);
        }
    }
    if let Some(tray_icon) = build_tray_icon(unread) {
        if let Some(tray) = app.tray_by_id("main-tray") {
            let _ = tray.set_icon(Some(tray_icon));
            let tip = if unread > 0 {
                if en {
                    format!("PostBox - {unread} unread")
                } else {
                    format!("轻邮 - {unread} 封未读邮件")
                }
            } else {
                if en { "PostBox" } else { "轻邮" }.to_string()
            };
            let _ = tray.set_tooltip(Some(&tip));
        }
    }
}

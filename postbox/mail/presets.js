// mail/presets.js
// 各邮箱服务商的预置服务器配置。
// 注意：这里只放公开的服务器地址和端口，绝不放任何账号、密码、授权码。
// 用户在界面里添加账号时，先选服务商，服务器地址/端口会自动填好，
// 只需要再填邮箱地址和密码（QQ/网易是“授权码”，Gmail 建议用 OAuth2 或应用专用密码）。
'use strict';

const PRESETS = {
  gmail: {
    id: 'gmail',
    name: 'Gmail',
    imap: { host: 'imap.gmail.com', port: 993, tls: true },
    smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
    // Gmail 在 IMAP 里文件夹的真实名字（不同语言账号可能不同，程序会先自动探测）
    folders: { INBOX: 'INBOX', Sent: '[Gmail]/Sent Mail', Drafts: '[Gmail]/Drafts', Trash: '[Gmail]/Trash' },
    authHint: '在浏览器同意授权后，客户端会自动添加账号并收信。',
    authTypes: ['oauth2', 'password'],
  },
  qq: {
    id: 'qq',
    name: 'QQ 邮箱',
    imap: { host: 'imap.qq.com', port: 993, tls: true },
    smtp: { host: 'smtp.qq.com', port: 465, secure: true },
    folders: { INBOX: 'INBOX', Sent: 'Sent Messages', Drafts: 'Drafts', Trash: 'Deleted Messages' },
    authHint: 'QQ 邮箱要先在网页版“设置 → 账户 → POP3/IMAP/SMTP/Exchange/CardDAV 服务”里开启 IMAP，' +
      '然后用短信验证生成“授权码”，密码栏填授权码（不是 QQ 登录密码）。',
    authTypes: ['password'],
  },
  '163': {
    id: '163',
    name: '网易 163 邮箱',
    imap: { host: 'imap.163.com', port: 993, tls: true },
    smtp: { host: 'smtp.163.com', port: 465, secure: true },
    folders: { INBOX: 'INBOX', Sent: 'Sent Messages', Drafts: 'Drafts', Trash: 'Deleted Messages' },
    authHint: '网易 163 要先在网页版“设置 → POP3/SMTP/IMAP”里开启 IMAP，' +
      '然后生成“客户端授权密码”，密码栏填授权密码（不是邮箱登录密码）。',
    authTypes: ['password'],
  },
  '126': {
    id: '126',
    name: '网易 126 邮箱',
    imap: { host: 'imap.126.com', port: 993, tls: true },
    smtp: { host: 'smtp.126.com', port: 465, secure: true },
    folders: { INBOX: 'INBOX', Sent: 'Sent Messages', Drafts: 'Drafts', Trash: 'Deleted Messages' },
    authHint: '网易 126 同 163：在网页版设置里开启 IMAP，生成“客户端授权密码”，密码栏填授权密码。',
    authTypes: ['password'],
  },
  custom: {
    id: 'custom',
    name: '自定义（其他 IMAP 邮箱）',
    imap: { host: '', port: 993, tls: true },
    smtp: { host: '', port: 465, secure: true },
    folders: { INBOX: 'INBOX', Sent: 'Sent Messages', Drafts: 'Drafts', Trash: 'Deleted Messages' },
    authHint: '自定义邮箱请按服务商文档填写 IMAP/SMTP 地址和端口。',
    authTypes: ['password', 'oauth2'],
  },
};

function getPreset(id) {
  return PRESETS[id] || PRESETS.custom;
}

module.exports = { PRESETS, getPreset };

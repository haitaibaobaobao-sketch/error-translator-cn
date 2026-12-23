// 报错中文翻译 - VS Code 扩展
// 作者：小猫Lolita日记
// 选中报错信息（或取编辑器里的报错诊断），发给大模型，用中文大白话讲清楚：哪错了、为什么、怎么办。

const vscode = require('vscode');

const SYSTEM_PROMPT = `你是一个帮中国用户看懂报错的助手。用户会给你一段报错信息（编译器报错、终端报错、浏览器报错等）。
请用中文大白话回答，按这个格式，别啰嗦：

**一句话：** 哪里错了

**报错在说啥：**
把关键的那几句翻译成人话

**怎么解决：**
1. 具体步骤
2. ...

要求：
- 说人话，别堆术语；必须提到术语时顺手解释一句
- 给具体的改法或命令，别只说"检查一下环境"
- 如果信息不够判断，就说明还需要看什么（比如完整报错的前几行）
- 不要输出多余的开场白`;

function getCfg() {
  const c = vscode.workspace.getConfiguration('errorTranslator');
  return {
    apiKey: (c.get('apiKey') || '').trim(),
    baseUrl: (c.get('baseUrl') || '').trim() || 'https://api.deepseek.com',
    model: (c.get('model') || '').trim() || 'deepseek-chat'
  };
}

async function callLLM(text, cfg) {
  const url = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const body = JSON.stringify({
    model: cfg.model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: text }
    ],
    temperature: 0.2,
    stream: false
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
      body,
      signal: ctrl.signal
    });
    const data = await res.text();
    let j = null;
    try { j = JSON.parse(data); } catch (e) {}
    if (!res.ok) {
      const msg = j && j.error ? (j.error.message || JSON.stringify(j.error)) : data.slice(0, 200);
      throw new Error('接口返回 ' + res.status + '：' + msg);
    }
    const out = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!out) throw new Error('接口没有返回内容：' + data.slice(0, 200));
    return out.trim();
  } finally {
    clearTimeout(timer);
  }
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function mdToHtml(md) {
  let h = esc(md);
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  h = h.replace(/^#{1,4}\s*(.+)$/gm, '<h3>$1</h3>');
  h = h.replace(/\n/g, '<br>');
  return '<div class="md">' + h + '</div>';
}

function page(bodyHtml, rawText) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px 24px; line-height: 1.7; }
  h1 { font-size: 20px; margin: 0 0 10px; }
  h3 { font-size: 16px; margin: 12px 0 4px; }
  .card { border: 1px solid var(--vscode-panel-border, #8884); border-radius: 8px; padding: 10px 14px; margin-bottom: 12px; }
  .label { font-size: 12px; opacity: .65; margin-bottom: 4px; }
  pre { white-space: pre-wrap; word-break: break-all; margin: 0; font-family: var(--vscode-editor-font-family, monospace); }
  .err { color: #f85149; }
  .loading { opacity: .8; }
  b { display: inline; }
</style>
</head>
<body>
  <h1>报错中文翻译</h1>
  <div class="card"><div class="label">报错原文</div><pre>${esc(rawText)}</pre></div>
  <div class="card"><div class="label">中文解释</div>${bodyHtml}</div>
</body>
</html>`;
}

let panel = null;

function ensurePanel() {
  if (!panel) {
    panel = vscode.window.createWebviewPanel(
      'errorTranslatorPanel', '报错中文翻译', vscode.ViewColumn.Beside,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    panel.onDidDispose(() => { panel = null; });
  }
  return panel;
}

function collectErrorText(editor) {
  if (!editor) return '';
  const sel = editor.selection;
  if (sel && !sel.isEmpty) return editor.document.getText(sel).trim();
  const diags = vscode.languages.getDiagnostics(editor.document.uri)
    .filter((d) => d.severity === vscode.DiagnosticSeverity.Error || d.severity === vscode.DiagnosticSeverity.Warning);
  if (!diags.length) return '';
  return diags.slice(0, 10).map((d) => {
    const code = d.source ? '[' + d.source + (d.code ? ' ' + (typeof d.code === 'object' ? d.code.value : d.code) : '') + '] ' : '';
    return '第 ' + (d.range.start.line + 1) + ' 行：' + code + d.message;
  }).join('\n');
}

async function translate() {
  const editor = vscode.window.activeTextEditor;
  const text = collectErrorText(editor);
  if (!text) {
    vscode.window.showWarningMessage('没找到报错。先用鼠标选中要翻译的报错文字，或者在编辑器里有红波浪线报错时再运行。');
    return;
  }

  const cfg = getCfg();
  if (!cfg.apiKey) {
    const pick = await vscode.window.showWarningMessage(
      '还没填 API Key。需要先在设置里填 errorTranslator.apiKey。',
      '去填 API Key', '怎么弄 Key'
    );
    if (pick === '去填 API Key') {
      vscode.commands.executeCommand('workbench.action.openSettings', 'errorTranslator.apiKey');
    } else if (pick === '怎么弄 Key') {
      vscode.env.openExternal(vscode.Uri.parse('https://platform.deepseek.com/'));
    }
    return;
  }

  const p = ensurePanel();
  p.reveal(vscode.ViewColumn.Beside);
  p.webview.html = page('<div class="loading">正在翻译…</div>', text);

  try {
    const out = await callLLM(text, cfg);
    p.webview.html = page(mdToHtml(out), text);
  } catch (e) {
    const msg = e && e.name === 'AbortError' ? '请求超时，检查一下网络' : (e && e.message ? e.message : String(e));
    p.webview.html = page('<div class="err">翻译失败：' + esc(msg) + '</div>', text);
  }
}

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('errorTranslator.translate', translate));
}

module.exports = { activate, _mdToHtml: mdToHtml, _page: page };

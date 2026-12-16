# -*- coding: utf-8 -*-
"""通过 GitHub Contents API 把 deploy-stage 的文件推到新仓库。"""
import os, base64, json, subprocess, sys, urllib.request, urllib.error, time, urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
REPO = 'laowang-ai-xbb/anthropic-fde-agent-field-guide'

def gh_token():
    out = subprocess.run(
        ['git', 'credential', 'fill'],
        input='protocol=https\nhost=github.com\n\n', capture_output=True,
        text=True, check=True, timeout=15
    ).stdout
    for line in out.splitlines():
        if line.startswith('password='):
            return line.split('=', 1)[1]
    raise RuntimeError('no github token via credential fill')

TOKEN = gh_token()

def api(path, method='GET', payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request('https://api.github.com' + path, data=data, method=method,
        headers={'Authorization': 'token ' + TOKEN,
                 'Accept': 'application/vnd.github+json',
                 'Content-Type': 'application/json',
                 'User-Agent': 'workbuddy-deploy'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')

def put(path, local, msg):
    with open(local, 'rb') as f:
        content = base64.b64encode(f.read()).decode()
    enc = urllib.parse.quote(path)
    # 更新已有文件时必须先带上 sha
    payload = {'message': msg, 'content': content, 'branch': 'main'}
    st, cur = api('/repos/%s/contents/%s?ref=main' % (REPO, enc))
    if st == 200 and isinstance(cur, dict) and cur.get('sha'):
        payload['sha'] = cur['sha']
    code, resp = api('/repos/%s/contents/%s' % (REPO, enc), 'PUT', payload)
    ok = code in (200, 201)
    print(('OK  ' if ok else 'FAIL'), code, path, (resp.get('commit', {}).get('sha', '')[:8] if isinstance(resp, dict) else str(resp)[:80]))
    return ok

FILES = [
    ('index.html', 'index.html', 'feat: 单文件完整教程作为 Pages 根入口'),
    ('README.md', 'README.md', 'docs: Anthropic FDE 口径 README（SEO/AIO）'),
    ('LICENSE', 'LICENSE', 'chore: MIT License'),
    ('llms.txt', 'llms.txt', 'docs: llms.txt 站点索引'),
    ('Anthropic大企业AI落地指南.html', 'Anthropic大企业AI落地指南.html', 'feat: 完整版教程备份'),
    ('Anthropic大企业AI落地指南-小红书小工具.zip', 'Anthropic大企业AI落地指南-小红书小工具.zip', 'feat: 小红书小工具版'),
    ('Anthropic官方-icon与封面.zip', 'Anthropic官方-icon与封面.zip', 'asset: icon 与封面'),
    ('design/图标-Anthropic官方-A标记.png', 'design/图标-Anthropic官方-A标记.png', 'asset: icon A'),
    ('design/图标-Anthropic官方-A标记描边版.png', 'design/图标-Anthropic官方-A标记描边版.png', 'asset: icon B'),
    ('design/封面-Anthropic官方-A-暖白杂志.png', 'design/封面-Anthropic官方-A-暖白杂志.png', 'asset: 封面 A'),
    ('design/封面-Anthropic官方-B-落地阶梯.png', 'design/封面-Anthropic官方-B-落地阶梯.png', 'asset: 封面 B'),
    ('anthropic-minitool/index.html', 'anthropic-minitool/index.html', 'feat: 小工具解包 index'),
    ('anthropic-minitool/app.js', 'anthropic-minitool/app.js', 'feat: 小工具解包脚本'),
    ('anthropic-minitool/avatar.png', 'anthropic-minitool/avatar.png', 'asset: 小工具头像'),
    ('deploy-stage/upload.py', 'upload.py', 'chore: 上传器路径与失败退出修复'),
]

if __name__ == '__main__':
    fail = 0
    for repo_path, local_name, msg in FILES:
        # 发布页元数据和入口在 deploy-stage；教程与 zip 在工作区根目录。
        local = os.path.join(ROOT, local_name)
        if not os.path.exists(local):
            local = os.path.join(os.path.dirname(ROOT), local_name)
        if not os.path.exists(local):
            print('MISSING', local); fail += 1; continue
        if not put(repo_path, local, msg):
            fail += 1
        time.sleep(0.3)
    print('failed:', fail)
    sys.exit(1 if fail else 0)

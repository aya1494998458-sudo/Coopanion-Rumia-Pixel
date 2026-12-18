// The coordinator owns every turn; peers cannot recursively start conversations.
import { randomUUID } from 'node:crypto';

const contentModes = { ask: 'question', tell: 'message', discuss: 'discussion' };
const normalizedName = name => name.normalize('NFKC').toLowerCase().replace(/[\s·・]/g, '');

export class SocialEngine {
  constructor({ settings, send, audioBusy = () => false, now = Date.now }) {
    Object.assign(this, { settings, send, audioBusy, now });
    this.peers = new Map();
    this.session = null;
    this.question = null;
    this.motion = null;
    this.lastHuman = 0;
    this.lastSession = now();
    this.lastTouch = -Infinity;
    this.autoPair = 0;
    this.notice = '等待两个桌宠连接';
  }
  ready() {
    return this.settings.peers.map(p => this.peers.get(p.id)).filter(p => p?.online && p.state?.visible && this.now() - p.updated < 5000);
  }
  update(id, state) {
    const p = this.peers.get(id) ?? { id };
    Object.assign(p, { online: true, updated: this.now(), state });
    this.peers.set(id, p);
    if (this.notice === '等待两个桌宠连接' && this.ready().length >= 2) this.notice = '可以选择两位桌宠开始互动';
  }
  disconnect(id) {
    const p = this.peers.get(id);
    if (p) p.online = false;
    if ([this.question?.source, this.question?.target, ...(this.session?.pair ?? []), ...(this.motion?.pair ?? [])].includes(id)) {
      this.stop('同伴已离线，互动结束');
    }
  }
  blocked(p, ignoreTyping = false) {
    const s = p.state;
    return !s || s.busy || s.paused || s.pressing || (!ignoreTyping && s.typing) || s.talking || s.listening || s.asking || this.audioBusy(p.id);
  }
  stop(reason = '互动已停止') {
    if (this.question) this.answerQuestion({ error: reason });
    this.session = null;
    this.motion = null;
    this.lastSession = this.now();
    this.notice = reason;
    for (const p of this.peers.values()) this.send(p.id, { t: 'cancel' });
  }
  human(id) {
    this.lastHuman = this.now();
    this.stop('先回应你，双人互动已暂停');
  }
  touch(id, kind) {
    if (this.question) return;
    if (!this.settings.enabled || !this.settings.reactToTouch || !['pet', 'poke', 'drop', 'throw'].includes(kind)) return;
    if (this.now() - this.lastTouch < 30000) return;
    const ready = this.ready();
    const source = ready.find(p => p.id === id);
    if (!source) return;
    const target = ready.filter(p => p.id !== id && p.state.modelReady !== false && !this.blocked(p) && this.sameDisplay([source, p]))
      .sort((a, b) => Math.abs(a.state.x - source.state.x) - Math.abs(b.state.x - source.state.x))[0];
    if (!target) return;
    this.stop('同伴注意到了你的动作');
    this.lastTouch = this.now();
    this.lastHuman = this.now();
    const gesture = { pet: '被用户摸了摸', poke: '被用户戳了一下', drop: '被用户放下', throw: '被用户抛了一下' }[kind];
    this.begin([target, source], `${this.name(id)}刚刚${gesture}。你看见了，用自己的性格回应一句，可以关心、调侃或轻微吃醋。`, 1, true);
    this.meet(false, [source, target]);
  }
  name(id) { return this.peers.get(id)?.state?.name || this.settings.peers.find(p => p.id === id)?.name || id; }
  begin(pair, topic, turns, touch = false) {
    this.session = { id: randomUUID(), pair: pair.map(p => p.id), topic, left: turns, next: 0, request: null, deadline: this.now() + 120000, touch };
    this.lastSession = this.now();
    this.notice = touch ? '同伴正在回应触摸' : '准备轮流聊天';
  }
  command(action, topic = '', selected) {
    if (action === 'stop') { this.stop(); return; }
    if (!this.settings.enabled) throw Error('请先开启双人互动');
    const ready = this.ready();
    const pair = selected ? ready.filter(p => selected.includes(p.id)) : ready.slice(0, 2);
    if (pair.length !== 2) throw Error('需要选择两位在线且可见的桌宠');
    if (pair.some(p => this.blocked(p))) throw Error('桌宠正在回应、播放语音或被操作，请稍后再试');
    if (!this.sameDisplay(pair)) throw Error('请先把两个桌宠拖到同一块屏幕');
    if (['chat', 'greet'].includes(action) && pair.some(p => p.state.modelReady === false)) throw Error('请先在所选桌宠的设置里配置聊天模型');
    this.stop('开始新互动');
    if (action === 'chat' || action === 'greet') {
      this.begin(pair, topic.slice(0, 300) || (action === 'greet' ? '向桌面上的同伴打招呼，聊聊现在想做什么。' : '和桌面上的同伴轻松聊几句，话题由你自然开启。'), this.settings.maxTurns);
      this.meet(false, pair);
    } else if (action === 'meet' || action === 'snuggle') {
      this.meet(action === 'snuggle', pair);
    } else if (action === 'chase') {
      this.motion = { kind: 'chase', pair: pair.map(p => p.id), until: this.now() + 14000, next: 0, leg: 0 };
      this.notice = '一起追逐（14 秒）';
    } else throw Error('未知互动');
  }
  sameDisplay(pair) {
    const [a, b] = pair.map(p => p.state.screen);
    // The overlay may extend over the taskbar. Electron can also round its
    // viewport one pixel differently from the work area on scaled displays.
    return a && b && Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2 && Math.abs(a.w - b.w) <= 2;
  }
  meet(close, pair) {
    if (pair.length !== 2 || !this.sameDisplay(pair)) return;
    const [a, b] = [...pair].sort((a, b) => a.state.x - b.state.x);
    const width = a.state.screen.w;
    const gap = Math.max(40, (a.state.width + b.state.width) * (close ? .36 : .6));
    const center = Math.max(gap + 35, Math.min(width - gap - 35, (a.state.x + b.state.x) / 2));
    this.send(a.id, { t: 'motion', x: center - gap / 2, y: b.state.y, facing: 1, hold: close ? 14 : 9, run: false, close });
    this.send(b.id, { t: 'motion', x: center + gap / 2, y: a.state.y, facing: -1, hold: close ? 14 : 9, run: false, close });
    this.notice = close ? '靠在一起，播放亲近表情' : '走近并面向彼此';
  }
  complete(id, msg) {
    const q = this.question;
    if (q?.sent && q.id === msg.id && q.target === id) {
      const answer = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1000) : '';
      this.answerQuestion(!msg.failed && answer ? { answer, peer: this.name(id) } : { error: typeof msg.error === 'string' ? msg.error.slice(0, 160) : '同伴没有给出回答' });
      return;
    }
    const s = this.session, r = s?.request;
    if (!r || r.id !== msg.id || r.peer !== id || r.done) return;
    r.done = true;
    r.text = String(msg.text || '').slice(0, 600);
    r.failed = !!msg.failed;
    r.notBefore = this.now() + 2000;
  }
  ask(source, { id, question, kind = 'ask', recipient }) {
    if (typeof id !== 'string' || id.length > 64) return;
    const fail = error => this.send(source, { t: 'answer-result', id, error });
    if (!this.settings.enabled) return fail('双人互动已关闭');
    if (this.question) return fail('已有一条同伴消息正在处理');
    if (!Object.hasOwn(contentModes, kind)) return fail('不支持这种交流方式');
    if (typeof question !== 'string' || !question.trim() || question.length > 800) return fail('请提供 1 到 800 字的内容');
    const pair = this.ready();
    const candidates = this.settings.peers.filter(p => p.id !== source);
    const name = typeof recipient === 'string' ? normalizedName(recipient) : '';
    const matches = name ? candidates.filter(p => [p.id, p.name, this.name(p.id), ...(p.aliases ?? [])]
      .some(alias => typeof alias === 'string' && normalizedName(alias) === name))
      : candidates.filter(p => pair.some(online => online.id === p.id));
    if (!name && !matches.length) return fail('没有其他在线且可见的同伴');
    if (matches.length !== 1) return fail(matches.length ? `请指定一位同伴：${matches.map(p => this.name(p.id)).join('、')}` : '找不到指定的同伴');
    const target = pair.find(p => p.id === matches[0].id && p.state.canAnswerQuestion);
    if (!pair.some(p => p.id === source) || !target) return fail('同伴未在线、不可见，或还没有加载转问功能');
    if (target.state.paused) return fail('同伴已暂停，请先恢复运行');
    if (target.state.modelReady === false && kind !== 'tell') return fail(`请先为${this.name(target.id)}配置聊天模型`);
    this.stop('准备替你联系同伴');
    this.question = { id, source, target: target.id, text: question.trim(), mode: contentModes[kind], deadline: this.now() + 80000, sent: false };
  }
  answerQuestion(result) {
    const q = this.question;
    this.question = null;
    this.lastSession = this.now();
    this.notice = result.error || '已收到同伴回答';
    if (result.error && q.sent) this.send(q.target, { t: 'cancel-question', id: q.id });
    this.send(q.source, { t: 'answer-result', id: q.id, ...result });
  }
  cancelQuestion(source, id) {
    if (this.question?.source === source && this.question.id === id) this.answerQuestion({ error: '转问已取消' });
  }
  tickQuestion(pair) {
    const q = this.question;
    const target = pair.find(p => p.id === q.target);
    if (!target || !pair.some(p => p.id === q.source)) { this.answerQuestion({ error: '同伴已离线或隐藏' }); return; }
    if (target.state.paused) { this.answerQuestion({ error: '同伴已暂停' }); return; }
    if (this.now() >= q.deadline) { this.answerQuestion({ error: '等待同伴回答超时' }); return; }
    if (q.sent || this.blocked(target)) return;
    q.sent = true;
    this.send(q.target, { t: 'prompt', id: q.id, peer: this.name(q.source), mode: q.mode, text: q.text });
    this.notice = `${this.name(q.target)}正在回应同伴消息`;
  }
  tick() {
    if (!this.settings.enabled) { if (this.session || this.motion || this.question) this.stop('双人互动已关闭'); return; }
    const ready = this.ready();
    if (this.question) { this.tickQuestion(ready); return; }
    const active = this.session?.pair ?? this.motion?.pair;
    const pair = active ? ready.filter(p => active.includes(p.id)) : [];
    if (!active) {
      if (!this.settings.autoChat || this.now() - this.lastSession <= this.settings.intervalSeconds * 1000 || this.now() - this.lastHuman <= 60000) return;
      const idle = ready.filter(p => p.state.modelReady !== false && !this.blocked(p));
      const pairs = idle.flatMap((a, i) => idle.slice(i + 1).filter(b => this.sameDisplay([a, b])).map(b => [a.id, b.id]));
      if (pairs.length) this.command('chat', '', pairs[this.autoPair++ % pairs.length]);
      return;
    }
    if (pair.length !== 2) { if (this.session || this.motion) this.stop('等待两个桌宠都在线且可见'); return; }
    if (!this.sameDisplay(pair)) { if (this.session || this.motion) this.stop('两个桌宠不在同一块屏幕'); return; }
    const touching = this.session?.touch ? this.session.pair[1] : null;
    if (pair.some(p => (p.id !== touching && p.state.typing) || p.state.listening || p.state.pressing)) {
      if (this.session || this.motion) this.human();
      return;
    }
    if (this.motion) {
      const m = this.motion;
      if (this.now() >= m.until || pair.some(p => this.blocked(p))) {
        this.motion = null;
        for (const p of pair) this.send(p.id, { t: 'cancel' });
        this.notice = '追逐结束';
      } else if (this.now() >= m.next) {
        const width = pair[0].state.screen.w, right = m.leg++ % 2 === 0;
        for (const [i, p] of pair.entries()) this.send(p.id, { t: 'motion', x: width * (right ? .72 : .28) + (i ? -1 : 1) * Math.min(65, width * .05), run: true, hold: 5, facing: right ? 1 : -1 });
        m.next = this.now() + 4000;
      }
    }
    const s = this.session;
    if (s) {
      if (s.touch && this.now() - this.lastTouch < 3500) return;
      if (this.now() > s.deadline) { this.stop('本轮等待超时，互动已结束'); return; }
      const r = s.request;
      if (r) {
        if (!r.done || this.now() < r.notBefore || pair.some(p => this.blocked(p, p.id === touching))) return;
        if (r.failed || !r.text) { this.stop('本轮没有收到有效台词，请检查模型连接'); return; }
        s.topic = `${this.name(r.peer)}刚刚对你说：${r.text}\n请自然接话。`;
        s.left--; s.next = 1 - s.next; s.request = null;
        if (s.left <= 0) { this.session = null; this.lastSession = this.now(); this.notice = '这一轮聊完了'; return; }
      }
      if (pair.some(p => this.blocked(p, p.id === touching))) return;
      const id = s.pair[s.next], other = s.pair[1 - s.next], request = randomUUID();
      s.request = { id: request, peer: id, done: false };
      s.deadline = this.now() + 120000;
      this.send(id, { t: 'prompt', id: request, peer: this.name(other), text: s.topic });
      this.notice = `${this.name(id)}正在接话（剩余 ${s.left} 句）`;
      return;
    }
  }
  snapshot() {
    return { notice: this.notice, chatting: !!(this.session || this.question), chasing: !!this.motion, peers: this.settings.peers.map(p => ({ id: p.id, name: this.name(p.id), online: !!this.ready().find(q => q.id === p.id), busy: this.peers.has(p.id) && this.blocked(this.peers.get(p.id)), state: this.peers.get(p.id)?.state })) };
  }
}

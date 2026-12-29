import { withPage } from './browser.mjs';
import { atomic, required, saveJob } from './ledger.mjs';
import { perform } from './guard.mjs';

export function recipient({ thread, recruiter, job_key, title, company }) {
  return { thread, recruiter, job_key, title, company };
}

// Read only the active conversation. Each mutation re-checks its identity in the same DOM task.
export function panel({ platform, job, step, message, attachment }, { all, one, text, identity, propsOf = () => ({}) }) {
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s·•|()【】\[\]—–-]/g, '');
  const roots = { boss: '.chat-conversation,.chat-dialog', liepin: '.ant-im-modal,.im-ui-basic-chat-modal', zhilian: '.im-chat,.im-chat-window,.deliver-greeting-modal,.im-main-panel__chat' };
  const candidates = all(roots[platform]);
  const panels = candidates.filter(node => !candidates.some(other => other !== node && node.contains(other)));
  if (panels.length > 1) throw Error('请只保留一个聊天面板');
  const root = panels[0] || (platform === 'boss' ? document : null);
  if (!root) return null;
  const header = one('.top-info-content,.im-chat-header,.ant-im-modal-header,.chat-header,[data-chat-header]', root)
    || (platform === 'liepin' && one('.im-ui-chat-container', root));
  const record = one('.chat-record,.im-message-list,.ant-im-message-list,.im-main-panel__timeline-inner,.im-ui-message-list-wrapper,[data-chat-record]', root);
  if (!header || !record) return null;
  function consistent(...values) {
    const ids = new Set(values.filter(Boolean).map(String));
    if (ids.size > 1) throw Error('聊天页面身份信息冲突');
    return ids.values().next().value;
  }
  const sources = [root.dataset, header.dataset, record.dataset].filter(Boolean);
  const boss = record.__vue__?.$data?.boss || {};
  const session = propsOf(header).session || {};
  const headerContact = propsOf(header).contact || {};
  const contact = propsOf(record).contact || headerContact;
  const source = boss;
  const recruiter = consistent(...sources.map(data => data.recruiterId || data.bossId || data.userId),
    boss.encryptBossId, session.peerPartnerId, contact.oppositeUserId) || header.querySelector('[data-user-id]')?.dataset.userId;
  const thread = consistent(...sources.map(data => data.threadId || data.sessionId || data.conversationId),
    boss.uniqueId, session.sessionid, contact.id, contact.oppositeImId);
  const key = consistent(identity(header), ...sources.map(data => data.jobId || data.jobNumber), boss.encryptJobId, session.jobNumber);
  const rowSelector = platform === 'liepin' ? '.im-ui-message-item' : platform === 'zhilian' ? '.im-message' : '[data-message-id],.message-item,.im-message-item,.ant-im-message-item,.item-myself,.item-friend';
  const rows = all(rowSelector, record).filter(node => !node.parentElement.closest(rowSelector));
  const messages = rows.map(node => {
    const props = propsOf(node);
    const raw = props.message || props.msg || {};
    const payload = raw.payload || {};
    consistent(thread, raw.uniqueId, props.session?.sessionid, props.contact?.id);
    consistent(recruiter, props.session?.peerPartnerId, props.contact?.oppositeUserId);
    consistent(key, props.session?.jobNumber);
    const content = node.querySelector('.text-content,.im-ui-txt-content,.im-msg-text,.message-text,[data-message-text]');
    // Cards, tips and attachments are not free-text replies.
    if (!content && (raw.cardType || node.querySelector('.message-card-wrap,.im-ui-system-tip,.im-msg-130'))) return null;
    const outgoing = node.matches('.item-myself,.is-self,.self,[data-direction="out"]') || raw.isSelf === true
      || raw.fromMe === true || raw.flow === 'out' || (platform === 'liepin' && String(payload.direction ?? raw.direction) === '0');
    const incoming = node.matches('.item-friend,.is-other,[data-direction="in"]') || raw.isSelf === false
      || raw.fromMe === false || raw.flow === 'in' || (platform === 'liepin' && String(payload.direction ?? raw.direction) === '1');
    if (outgoing && incoming) throw Error('消息方向冲突');
    const direction = outgoing ? 'out' : incoming ? 'in' : 'unknown';
    const body = typeof raw.text === 'string' ? raw.text : typeof raw.body === 'string' ? raw.body : typeof raw.content === 'string' ? raw.content : typeof payload.msg === 'string' ? payload.msg : text(content || node.querySelector('.message-content') || node);
    const status = node.dataset.status || text(node.querySelector('.message-status,.read-status,.im-ui-message-read-status,.im-message__receipt'));
    const mid = node.dataset.messageId || node.dataset.mid || raw.msgId || raw.mid || payload.msgId;
    // Zhilian's list only exposes the text and timestamp. Use that same key in both views.
    const at = Number(raw.time || raw.msgTime || payload.msgTime || payload.time);
    return { platform, thread, recruiter, job_key: key, message_id: mid ? String(mid) : undefined,
      direction, body, status, at: at > 1e12 ? at : undefined };
  }).filter(m => m?.body);
  const jobTitle = text(root.querySelector?.('.chat-position-content .position-name,.im-chat-header__job-title'))
    || session.jobTitle || contact.jobTitle || (platform === 'liepin' ? undefined : contact.title)
    || source.jobTitle || source.sourceTitle;
  const company = contact.companyName || contact.company || source.brandName || source.companyName
    || text(root.querySelector?.('.im-chat-header__meta-text,.im-ui-chat-header-company,.companyName'));
  const state = { thread, recruiter, job_key: key, title: jobTitle, company, header: text(header), messages };
  if (!job) return state;
  if (!thread || !recruiter) throw Error('会话缺少稳定的会话 ID 或招聘者 ID');
  if ((key && key !== job.job_key) || (job.thread && thread !== job.thread) || (job.recruiter && recruiter !== job.recruiter)) {
    throw Error('会话、岗位或招聘者不一致');
  }
  if (job.title && jobTitle && key && normalize(job.title) !== normalize(jobTitle)) throw Error('会话职位与岗位账本不一致');
  if (job.title && !key && !normalize(state.header).includes(normalize(job.title))) {
    if (step === 'inspect' && !job.thread && !job.recruiter) return null;
    throw Error('会话标题未能核对岗位');
  }
  if (job.company && company && !normalize(company).includes(normalize(job.company)) && !normalize(job.company).includes(normalize(company))) throw Error('会话公司与岗位账本不一致');
  const headerText = normalize(text(header));
  const visiblePositionMatches = !key && job.title && job.company
    && headerText.includes(normalize(job.title)) && headerText.includes(normalize(job.company));
  if (!key && !(job.thread && job.recruiter) && !visiblePositionMatches) throw Error('请核对会话后用 bind 绑定岗位');
  if (step === 'inspect') return state;
  if (attachment) {
    if (!job.thread || !job.recruiter || key !== job.job_key || !company || !job.company
        || normalize(company) !== normalize(job.company) || !job.title) throw Error('附件接收方未核实');
    const position = one('.chat-position-content,.im-chat-header__job,[data-chat-position]', root);
    const compact = value => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
    const positionText = compact(text(position));
    const pay = positionText.match(/\d+(?:\.\d+)?(?:k|千|万|元)?[-~至–—]\d+(?:\.\d+)?(?:k|千|万|元)(?:·\d+薪)?/g);
    if (!positionText.includes(compact(job.title)) || pay?.length !== 1 || pay[0] !== compact(attachment.salary)
        || /年薪|日薪|时薪|[\/／](?:年|日|天|时|小时)/.test(positionText)) {
      throw Error('页面岗位或薪资未核实');
    }
    const historyText = text(record);
    const receipt = /您的附件简历.{0,120}已发送给|对方已同意，您的附件简历已发送|已成功发送附件简历/s;
    if (step === 'resume-receipt') {
      const receiptText = historyText.slice(historyText.lastIndexOf(message) + message.length);
      return historyText.includes(message) && receipt.test(receiptText)
        && (receiptText.includes(attachment.name) || all('[title]',record).some(node => node.title === attachment.name)
          || receiptText.includes(attachment.prefix + '...') || receiptText.includes(attachment.prefix + '…'));
    }
    // Check the rendered conversation again in the same DOM task as the final click.
    const latest = messages.at(-1);
    if (latest?.direction !== 'in' || latest.body.trim() !== message || !latest.at
        || !attachment.requestAt || Math.abs(latest.at - attachment.requestAt) > 1000
        || (attachment.requestId && latest.message_id !== attachment.requestId)
        || !historyText.trimEnd().endsWith(message)) {
      throw Error('最新消息已变化或无法核实简历请求，请人工处理');
    }
    if (receipt.test(historyText) || /附件简历请求已发送|已查看了您的附件简历|\.pdf/i.test(historyText)) {
      throw Error('请求未找到或存在附件历史');
    }
    const dialogs = all('.boss-dialog.choose-resume-dialog,[role=dialog].choose-resume-dialog');
    if (step === 'resume-open') {
      if (platform !== 'boss' || dialogs.length || all('[role=dialog],.dialog-wrap.active').length) throw Error('请核对附件选择窗口');
      const buttons = all('.toolbar-btn', root).filter(node => text(node) === '发简历');
      if (buttons.length !== 1 || buttons[0].matches('.unable,.disabled,[aria-disabled=true]')) throw Error('附件入口不可用');
      buttons[0].click();
      return true;
    }
    if (dialogs.length !== 1) return false;
    const dialog = dialogs[0];
    const items = all('li.list-item', dialog);
    const matches = items.filter(item => text(one('.resume-name', item)) === attachment.name);
    if (matches.length !== 1 || text(one('.resume-size', matches[0])).replace(/\s/g,'').toUpperCase() !== attachment.size) return false;
    if (items.filter(item => text(one('.resume-name', item)).startsWith(attachment.prefix)).length !== 1) throw Error('附件文件名重叠');
    if (step === 'resume-select') {
      if (!matches[0].matches('.selected')) matches[0].click();
      return true;
    }
    const selected = items.filter(item => item.matches('.selected'));
    const buttons = all('button.btn-confirm', dialog).filter(node => text(node) === '发送');
    if (selected.length !== 1 || selected[0] !== matches[0] || buttons.length !== 1
        || buttons[0].matches(':disabled,.disabled,[aria-disabled=true]')) return false;
    if (step === 'resume-send') buttons[0].click();
    return true;
  }
  const matching = messages.filter(m => m.direction === 'out' && m.body === message);
  if (step === 'receipt') return matching.some(m => /^(sent|delivered|read|已读|未读|已发送|送达)$/.test(m.status));
  if (matching.length) throw Error('会话已有相同消息');
  const input = one('.chat-input[contenteditable=true],textarea', root);
  if (!input) return false;
  const value = input.isContentEditable ? text(input) : input.value.trim();
  if (step === 'draft') return value;
  if (step === 'fill') {
    if (value) throw Error('输入框已有草稿');
    input.focus();
    if (input.isContentEditable) {
      if (!document.execCommand('insertText', false, message)) throw Error('输入失败');
    } else {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, message);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  }
  if (value !== message) return false;
  const buttons = all('button,.btn-send,.im-sender__send-btn,.im-ui-basic-send-btn', root).filter(b => text(b) === '发送');
  if (buttons.length !== 1 || buttons[0].matches(':disabled,.disabled,[aria-disabled=true]')) return false;
  if (step === 'send') buttons[0].click();
  return true;
}

export function previews({ platform }, { all, text, propsOf }) {
  const selectors = { boss: '.friend-content-warp,.friend-content', liepin: '.im-ui-contact-list-item,.ant-im-session-item,.ant-im-conversation-item', zhilian: '.im-session-item' };
  const nodes = all(selectors[platform]).filter(n => !n.parentElement.closest(selectors[platform]));
  return nodes.map(node => {
    const cardProps = propsOf(node);
    const reactItem = cardProps.contact ? cardProps : null;
    const { source: boss = {}, session = {}, contact = {} } = cardProps;
    const data = node.closest('[data-thread-id],[data-session-id],[data-conversation-id]')?.dataset || {};
    const thread = boss.uniqueId || session.sessionid || contact.id || data.threadId || data.sessionId || data.conversationId;
    const recruiter = boss.encryptBossId || session.peerPartnerId || contact.oppositeUserId || data.recruiterId;
    const preview = node.querySelector('.last-msg-text,.im-ui-last-message,.im-session-item__preview-text,.last-message,.message-preview,.msg-last,.im-session-last-message,[data-preview]');
    const status = (boss.lastMsgStatus === 2 ? '已读' : boss.lastMsgStatus === 1 ? '送达' : '')
      || (contact.oppositeRead ? '已读' : '')
      || text(node.querySelector('.message-status,.im-ui-message-read-status,.im-session-item__tag')).replace(/[\[\]]/g, '');
    const body = (boss.lastText || text(preview) || text(node)).replace(/^\[(已读|未读|送达)\]\s*/, '').replace(/^\[已读\]/, '');
    let direction = 'unknown';
    if (typeof boss.lastIsSelf === 'boolean') direction = boss.lastIsSelf ? 'out' : 'in';
    if (session.senderType === 2 || contact.direction === '0') direction = 'out';
    if (session.senderType === 1 || contact.direction === '1') direction = 'in';
    const mid = boss.lastMsgId || contact.latestMsgId;
    const at = Number(boss.lastTS || session.sendTime || contact.latestMsgTime);
    const unread = boss.unreadCount ?? session.unreadCount ?? contact.unReadCnt;
    const needsConfirmation = !thread || !(boss.encryptBossId || session.peerPartnerId || contact.oppositeUserId || reactItem?.contact?.oppositeUserId);
    return { platform, thread, recruiter,
      job_key: boss.encryptJobId || session.jobNumber || contact.jobNumber || data.jobId,
      company: boss.brandName || session.companyName || contact.company || reactItem?.contact?.company,
      title: session.jobTitle || contact.jobTitle || reactItem?.contact?.jobTitle || text(node.querySelector('.im-session-item__job')) || undefined,
      recruiter: boss.encryptBossId || session.peerPartnerId || contact.oppositeUserId || reactItem?.contact?.oppositeUserId,
      needs_confirmation: needsConfirmation || direction === 'unknown',
      message_id: mid ? String(mid) : undefined, at: at > 1e12 ? at : undefined,
      direction, status, body, unread: unread == null ? !!node.querySelector('.unread,.badge,.red-dot,[data-unread]') : Number(unread) > 0 };
  });
}

export async function sendMessage(db, page, job, message, kind, prefilled = false) {
  required(message, '消息');
  const args = { platform: job.platform, job: recipient(job), step: 'inspect' };
  const state = await page.wait(panel, args, '会话身份');
  const bound = atomic(db, () => saveJob(db, { platform: job.platform, job_key: job.job_key, thread: state.thread, recruiter: state.recruiter }));
  args.job = recipient(bound);
  args.message = message;
  await perform(db, job, kind, message, async () => {
    if (!prefilled && !await page.run(panel, { ...args, step: 'fill' })) throw Error('输入失败');
    await page.wait(panel, { ...args, step: 'ready' }, '核对完整消息');
    if (!await page.run(panel, { ...args, step: 'send' })) throw Error('发送按钮不可用');
    await page.wait(panel, { ...args, step: 'receipt' }, '本人消息送达回执');
  });
  return { id: job.id, kind, confirmed: true };
}

export function chatPage(platform, action, beforeRead) {
  return withPage(platform, action, url => {
    const { pathname, hostname } = new URL(url);
    if (platform === 'boss') return pathname.startsWith('/web/geek/chat');
    if (platform === 'zhilian') return pathname.startsWith('/im');
    return hostname === 'c.liepin.com' || pathname.includes('/im/');
  }, beforeRead);
}

export async function selectBoss(page, keyword, expect = '') {
  await page.wait(({ keyword }, { all, text }) => {
    const rows = all('.friend-content').filter(node => text(node).includes(keyword));
    if (rows.length > 1) throw Error('多个会话符合条件，请手动选择');
    if (!rows.length) return false;
    rows[0].click();
    return true;
  }, { keyword: required(keyword, '会话关键词') }, '匹配会话');
  await page.wait(({ keyword, expect }, { one, text }) => {
    const header = text(one('.top-info-content'));
    return header.includes(keyword) && header.includes(expect);
  }, { keyword, expect }, '核对会话标题');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panel, previews } from '../scripts/lib/chat.mjs';

function node({ className='', dataset={}, children={}, props={}, text='' }={}) {
  const value={className,dataset,innerText:text,textContent:text,__props:props,parentElement:null,
    querySelector(selector){return children[selector]||null;},
    matches(selector){return selector.split(',').some(s=>s.trim().replace(/^\./,'')===className);},
    closest(){return null;}};
  return value;
}

const fixtures = {
  boss: ['boss-search-chat.html', ['job-card-wrapper', 'friend-content-warp', 'chat-record', 'data-job-id="real-boss-1"', 'item-myself', 'item-friend', '送达']],
  liepin: ['liepin-search-chat.html', ['job-list-item', 'data-tlg-ext', 'search-job-detail-card', 'data-job-id="liepin-job-1"', 'im-ui-message-item', '已读']],
  zhilian: ['zhilian-search-chat.html', ['job-card', 'job-detail-summary__apply', 'im-session-item', 'data-session-id="zhilian-session-1"', 'data-job-number="zhilian-job-1"']],
};

test('sanitized DOM fixtures cover read-only platform identifiers and receipts', () => {
  for (const [platform, [file, selectors]] of Object.entries(fixtures)) {
    const html = readFileSync(new URL('./fixtures/' + file, import.meta.url), 'utf8');
    for (const selector of selectors) assert.ok(html.includes(selector), platform + ' fixture missing ' + selector);
  }
});

test('rendered chat adapters extract identities and message direction for all three sites', () => {
  const cases = {
    boss: {
      root: node({ className:'chat-conversation' }),
      header: node({ className:'top-info-content', dataset:{ threadId:'t-b', recruiterId:'r-b', jobId:'j-b' }, text:'示例公司 AI售前' }),
      row: node({ className:'message-item item-myself', dataset:{ mid:'m-b' } }),
      content: node({ text:'本人介绍' }), status: node({ text:'送达' }),
      preview: node({ className:'friend-content-warp', props:{source:{uniqueId:'t-b',encryptBossId:'r-b',encryptJobId:'j-b',brandName:'示例公司',lastText:'本人介绍',lastIsSelf:true,lastMsgId:7,lastTS:1}}, text:'示例公司' }),
    },
    liepin: {
      root: node({ className:'im-ui-basic-chat-modal' }),
      header: node({ className:'im-ui-chat-container', props:{contact:{oppositeImId:'t-l',oppositeUserId:'r-l',company:'示例公司',title:'招聘HR'}}, text:'示例公司 · 招聘HR AI评测工程师' }),
      row: node({ className:'im-ui-message-item', props:{message:{payload:{direction:'0',msg:'本人介绍',msgTime:1790000000000,msgId:'m-l'}}} }),
      content: node({ text:'本人介绍' }), status: node({ text:'已读' }),
      preview: node({ className:'im-ui-contact-list-item', props:{contact:{id:'t-l',oppositeUserId:'r-l',company:'示例公司',title:'AI售前',direction:'0',latestMsgId:'m-l',latestMsgTime:1790000000000}}, text:'本人介绍' }),
    },
    zhilian: {
      root: node({ className:'im-main-panel__chat' }),
      header: node({ className:'im-chat-header', dataset:{sessionId:'t-z',jobNumber:'j-z',recruiterId:'r-z'}, text:'示例公司 AI售前' }),
      row: node({ className:'im-message', props:{msg:{flow:'out',fromMe:true,content:'本人介绍',idServer:'m-z',time:1790000000000}} }),
      content: node({ text:'本人介绍' }), status: node({ text:'送达' }),
      preview: node({ className:'im-session-item', props:{session:{sessionid:'t-z',peerPartnerId:'r-z',jobNumber:'j-z',companyName:'示例公司',jobTitle:'AI售前',senderType:2,sendTime:1790000000000,unreadCount:0}}, text:'本人介绍' }),
    },
  };
  for (const [platform, fixture] of Object.entries(cases)) {
    fixture.root.querySelector = selector => selector.includes('header') ? fixture.header : selector.includes('record') ? fixture.root : null;
    fixture.root.contains = () => false;
    fixture.root.parentElement = { closest:()=>null };
    fixture.header.parentElement = { closest:()=>null };
    fixture.row.parentElement = { closest:()=>null };
    fixture.row.querySelector = selector => selector.includes('content') || selector.includes('text') ? fixture.content : selector.includes('status') ? fixture.status : null;
    fixture.content.parentElement = { closest:()=>null };
    fixture.status.parentElement = { closest:()=>null };
    fixture.preview.parentElement = { closest:()=>null };
    fixture.root.querySelectorAll = () => [];
    const all = selector => {
      if (selector.startsWith('.chat-conversation') && platform==='boss') return [fixture.root];
      if (selector.includes('.im-ui-basic-chat-modal') && platform==='liepin') return [fixture.root];
      if (selector.includes('.im-main-panel__chat') && platform==='zhilian') return [fixture.root];
      if (selector.includes('top-info-content') || selector.includes('im-chat-header') || selector.includes('im-ui-chat-container')) return [fixture.header];
      if (selector.includes('chat-record') || selector.includes('message-list-wrapper') || selector.includes('timeline-inner')) return [fixture.root];
      if (selector.includes('message-item') || selector === '.im-message') return [fixture.row];
      if (selector === '[data-message-id],.message-item,.im-message-item,.ant-im-message-item,.item-myself,.item-friend') return [fixture.row];
      if (selector === '.friend-content-warp,.friend-content' || selector === '.im-ui-contact-list-item,.ant-im-session-item,.ant-im-conversation-item' || selector === '.im-session-item') return [fixture.preview];
      return [];
    };
    const text = value => value?.innerText || value?.textContent || '';
    const propsOf = value => value.__props || {};
    const state = panel({ platform }, { all, one:(selector,root)=>all(selector,root)[0], text, identity:()=>null, propsOf: value => value===fixture.row && platform==='boss' ? { message:{isSelf:true,text:'本人介绍',mid:'m-b',status:'送达'} } : propsOf(value) });
    assert.ok(state.thread && state.recruiter, platform + ' session identity');
    assert.equal(state.messages[0].direction,'out',platform + ' direction');
    assert.equal(state.messages[0].body,'本人介绍',platform + ' body');
    assert.ok(previews({platform},{all,text,propsOf})[0].thread,platform + ' preview identity');
  }
});

test('preview falls back to the visible row recruiter ID and flags missing identity', () => {
  const data = { threadId: 'example-thread', recruiterId: 'example-recruiter' };
  const item = node({ text: '请问何时到岗？' });
  item.parentElement = { closest: () => null };
  item.closest = () => ({ dataset: data });
  const read = () => previews({ platform: 'boss' }, {
    all: () => [item], text: n => n?.innerText || '', propsOf: () => ({ source: { lastIsSelf: false } }),
  })[0];
  assert.equal(read().recruiter, data.recruiterId);
  delete data.recruiterId;
  assert.equal(read().needs_confirmation, true);
});

test('Liepin chat derives stable identity from rendered contact props', () => {
  const root = node({ className:'im-ui-basic-chat-modal' });
  const header = node({ className:'im-ui-chat-container', text:'陈先生 示例公司 · 招聘HR AI评测工程师' });
  const record = node({ className:'im-ui-message-list-wrapper' });
  const row = node({ className:'im-ui-message-item', props:{contact:{oppositeImId:'t-live',oppositeUserId:'r-live',company:'示例公司'},message:{payload:{direction:'0',msg:'本人介绍',msgTime:1790000000000,msgId:'m-live'}}} });
  const content = node({ text:'本人介绍' });
  const status = node({ text:'未读' });
  header.__props = { contact:{oppositeImId:'t-live',oppositeUserId:'r-live',company:'示例公司'} };
  record.__props = { contact:header.__props.contact };
  const all = selector => {
    if (selector.includes('.im-ui-basic-chat-modal')) return [root];
    if (selector.includes('im-ui-chat-container')) return [header];
    if (selector.includes('message-list-wrapper')) return [record];
    if (selector.includes('im-ui-message-item')) return [row];
    return [];
  };
  row.querySelector = selector => selector.includes('content') || selector.includes('text') ? content : selector.includes('status') ? status : null;
  row.parentElement = record.parentElement = content.parentElement = status.parentElement = { closest:()=>null };
  const propsOf = value => value.__props || {};
  const state = panel({ platform:'liepin' }, { all, one:(selector,root)=>all(selector,root)[0], text:value=>value?.innerText||'', identity:()=>null, propsOf });
  assert.equal(state.thread, 't-live');
  assert.equal(state.recruiter, 'r-live');
  assert.equal(state.messages[0].direction, 'out');
});

# zhilian_reject_new.mjs（已停用）

~~~~javascript
import { withPage } from './lib/browser.mjs';
import { required } from './lib/ledger.mjs';

const name = required(process.argv[2], '招聘者姓名');
try {
  await withPage('zhilian', async page => {
    await page.navigate('https://i.zhaopin.com/im');
    await page.wait((_, { all, text }) => {
      const tab = all('li,button,a,[role=tab]').filter(e => text(e).startsWith('新招呼'));
      if (tab.length !== 1) return false;
      tab[0].click();
      return true;
    }, {}, '新招呼');
    await page.wait(({ name }, { all, text }) => {
      const rows = all('.im-session-item').filter(e => text(e).includes(name));
      if (rows.length > 1) throw Error('存在同名会话');
      if (!rows.length) return false;
      rows[0].click();
      return true;
    }, { name }, '唯一会话');
    await page.wait(({ name }, { all, one, text }) => {
      const chat = one('.im-chat-window,.im-chat');
      if (!chat || !text(one('.im-chat-header', chat)).includes(name)) return false;
      const buttons = all('button', chat).filter(e => text(e) === '拒绝' && !e.disabled);
      if (buttons.length !== 1) return false;
      buttons[0].click();
      return true;
    }, { name }, '核对会话及拒绝按钮');
    console.log('已点击拒绝，请核对平台结果');
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

~~~~

/* Trello task viewer: only GET requests; credentials remain in this browser tab. */
(() => {
  'use strict';
  const $ = id => document.getElementById(`tp-${id}`);
  let credentials = null, boards = [], lists = [], cards = [];
  let sequence = 0, controller = null;
  const status = (message, error = false) => {
    $('status').textContent = message;
    $('status').classList.toggle('tp-error', error);
  };
  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function safeLink(url) {
    try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'trello.com' ? u.href : null; }
    catch { return null; }
  }
  function busy(value) {
    $('refresh').disabled = value || !credentials;
    $('connect').disabled = value;
    $('boards').disabled = value || !boards.length;
    $('disconnect').hidden = !credentials;
    $('columns').setAttribute('aria-busy', String(value));
  }
  function startRequest() {
    controller?.abort(); controller = new AbortController();
    const id = ++sequence;
    busy(true);
    return { id, signal: controller.signal };
  }
  async function request(path, signal, auth = credentials) {
    const response = await fetch(`https://api.trello.com/1/${path}`, {
      method: 'GET', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      headers: { Authorization: `OAuth oauth_consumer_key="${auth.key}", oauth_token="${auth.token}"` }
    });
    if (!response.ok) {
      if ([401,403].includes(response.status)) throw new Error('ไม่มีสิทธิ์เข้าถึง กรุณาตรวจ API Key / Token หรือเชื่อมต่อใหม่');
      if (response.status === 429) throw new Error('Trello จำกัดจำนวนคำขอ กรุณารอสักครู่แล้วกดรีเฟรช');
      throw new Error(`โหลดข้อมูล Trello ไม่สำเร็จ (${response.status})`);
    }
    return response.json();
  }
  function render() {
    const query = $('search').value.trim().toLocaleLowerCase();
    const visible = cards.filter(c => `${c.name} ${c.desc || ''} ${(c.labels || []).map(l=>l.name).join(' ')}`.toLocaleLowerCase().includes(query));
    $('columns').replaceChildren();
    $('count').textContent = `${visible.length} งาน · ${lists.length} คอลัมน์`;
    if (!lists.length) {
      $('columns').append(element('p', credentials ? 'บอร์ดนี้ยังไม่มีคอลัมน์งาน' : 'เชื่อมต่อบัญชี Trello เพื่อดูรายการงานของคุณ', 'tp-empty'));
      return;
    }
    for (const list of lists) {
      const tasks = visible.filter(c => c.idList === list.id);
      const column = element('section', undefined, 'tp-column');
      column.append(element('h3', `${list.name} (${tasks.length})`));
      for (const card of tasks) {
        const box = element('article', undefined, 'tp-card');
        const title = element('a', card.name);
        const url = safeLink(card.url);
        if (url) { title.href = url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
        box.append(title);
        if (card.desc) box.append(element('p', card.desc.slice(0, 300), 'tp-description'));
        const labels = element('div', undefined, 'tp-labels');
        for (const label of card.labels || []) if (label.name) labels.append(element('span', label.name, 'tp-label'));
        box.append(labels);
        if (card.due && !Number.isNaN(Date.parse(card.due))) {
          const late = !card.dueComplete && Date.parse(card.due) < Date.now();
          box.append(element('small', `${card.dueComplete ? 'เสร็จแล้ว · ' : late ? 'เลยกำหนด · ' : 'กำหนดส่ง · '}${new Date(card.due).toLocaleDateString('th-TH')}`, late ? 'tp-error' : ''));
        }
        column.append(box);
      }
      if (!tasks.length) column.append(element('p', query ? 'ไม่พบงานที่ตรงกับคำค้น' : 'ยังไม่มีงาน', 'tp-empty'));
      $('columns').append(column);
    }
  }
  async function loadBoard(id, signal) {
    const board = boards.find(b => b.id === $('boards').value);
    if (!board) { lists=[]; cards=[]; render(); status('ไม่พบบอร์ดที่เปิดอยู่ในบัญชีนี้'); return; }
    const [nextLists, nextCards] = await Promise.all([
      request(`boards/${encodeURIComponent(board.id)}/lists?filter=open&fields=name`, signal),
      request(`boards/${encodeURIComponent(board.id)}/cards?filter=open&fields=name,desc,idList,due,dueComplete,labels,url`, signal)
    ]);
    if (id !== sequence) return;
    if (!Array.isArray(nextLists) || !Array.isArray(nextCards)) throw new Error('รูปแบบข้อมูลจาก Trello ไม่ถูกต้อง');
    lists = nextLists; cards = nextCards;
    sessionStorage.setItem('cm_trello_board', board.id);
    render();
    status(`อัปเดต ${new Date().toLocaleTimeString('th-TH')} · ${board.name}`);
  }
  async function refresh(reloadBoards = true) {
    if (!credentials) return;
    const {id, signal} = startRequest(); status('กำลังดึงรายการงานจาก Trello…');
    try {
      if (reloadBoards) {
        const nextBoards = await request('members/me/boards?filter=open&fields=name,url', signal);
        if (id !== sequence) return;
        if (!Array.isArray(nextBoards)) throw new Error('รูปแบบบอร์ดจาก Trello ไม่ถูกต้อง');
        const selected = $('boards').value || sessionStorage.getItem('cm_trello_board');
        boards = nextBoards;
        $('boards').replaceChildren(...boards.map(b => { const o=element('option',b.name);o.value=b.id;return o; }));
        if (boards.some(b=>b.id===selected)) $('boards').value=selected;
      }
      await loadBoard(id, signal);
    } catch (error) {
      if (id === sequence) status(`${error.message.includes('Token') || error.message.includes('Trello') ? error.message : 'เชื่อมต่อ Trello ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่'} · ยังไม่ได้อัปเดตข้อมูล`, true);
    } finally { if(id === sequence) busy(false); }
  }
  function disconnect() {
    sequence++; controller?.abort(); credentials=null;boards=[];lists=[];cards=[];
    sessionStorage.removeItem('cm_trello_auth'); sessionStorage.removeItem('cm_trello_board');
    $('token').value=''; $('boards').replaceChildren(); $('connection').open=true;
    busy(false);render();status('ยกเลิกการเชื่อมต่อในแท็บนี้แล้ว');
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('form').addEventListener('submit', async event => {
      event.preventDefault();
      const candidate = { key:$('key').value.trim(), token:$('token').value.trim() };
      if (!/^[a-zA-Z0-9]+$/.test(candidate.key) || !/^[a-zA-Z0-9_-]+$/.test(candidate.token)) {status('กรุณากรอก API Key และ Token ให้ครบถ้วน',true);return;}
      const {id, signal} = startRequest();status('กำลังตรวจสอบบัญชี Trello…');
      try {
        const user = await request('members/me?fields=fullName,username', signal, candidate);
        if(id !== sequence) return;
        credentials=candidate;lists=[];cards=[];boards=[];$('boards').replaceChildren();
        sessionStorage.setItem('cm_trello_auth',JSON.stringify(credentials));
        $('connection').open=false; $('token').value='';
        status(`เชื่อมต่อแล้ว · ${user.fullName || user.username}`);
        render();await refresh();
      } catch(error) {if(id===sequence)status('เชื่อมต่อไม่ได้ กรุณาตรวจ API Key / Token และอินเทอร์เน็ต',true);}
      finally {if(id===sequence)busy(false);}
    });
    $('authorize').addEventListener('click', () => {
      const key=$('key').value.trim();
      if(!/^[a-zA-Z0-9]+$/.test(key)){status('กรอก API Key ก่อนกดรับ Token',true);return;}
      const url=new URL('https://trello.com/1/authorize');
      url.search=new URLSearchParams({key,scope:'read',expiration:'30days',response_type:'token',name:'Compare Money - Trello viewer'}).toString();
      window.open(url.href,'_blank','noopener,noreferrer');
    });
    $('refresh').addEventListener('click',()=>refresh());
    $('boards').addEventListener('change',()=>{lists=[];cards=[];render();refresh(false);});
    $('search').addEventListener('input',render);
    $('disconnect').addEventListener('click',disconnect);
    try {credentials=JSON.parse(sessionStorage.getItem('cm_trello_auth') || 'null');} catch {credentials=null;}
    if(credentials?.key && credentials?.token){$('key').value=credentials.key;$('connection').open=false;refresh();}
    else {credentials=null;busy(false);render();}
  });
})();
